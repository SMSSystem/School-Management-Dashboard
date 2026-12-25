import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteDoc,
  doc,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import {
  CLASS_A,
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { assignmentDateFields } from "../src/lib/assignmentDates";

// SC-D1 (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 5.2 and 5.3): an assignment may end at its
// class's subject end when the subject's sessions run past a custom block's end (SC7), and a subject-end doc may go
// alone only once its change no longer runs past the end. Block t1 runs 5 Oct–18 Dec 2026; Maths (s1) is taught to
// class A by teacherA, whose session of 1 Dec moved to 12 Jan 2027.

const base = `institutions/${INST}`;
const changePath = (id: string) => `${base}/sessionChanges/${id}`;
const SC = `sc_s1_${CLASS_A}_2026-12-01`;
const SE = `se_s1_${CLASS_A}_t1`;
const AID = `${base}/assignments/runPast`;
const STAMP = new Date("2026-12-02T12:00:00Z");

const assignment = {
  institutionId: INST,
  termId: "t1",
  title: "Essay",
  type: "homework",
  status: "published",
  classId: CLASS_A,
  subjectId: "s1",
  teacherId: "teacherA",
  teacherRole: "regular_teacher",
  departmentId: "dept1",
  gradingMode: "standalone",
};

/** The fields the form writes for a due date with this end. */
function dated(dueDate: string, end: string) {
  const f = assignmentDateFields(dueDate, undefined, end)!;
  return {
    ...assignment,
    dueDate,
    dueDateTimestamp: Timestamp.fromDate(f.dueDateTimestamp),
    termEndAt: Timestamp.fromDate(f.termEndAt),
    submissionsCloseAt: Timestamp.fromDate(f.submissionsCloseAt),
  };
}

function storeChange(
  newDate: string | null,
  over: Record<string, unknown> = {},
) {
  return seed(async (db) => {
    await setDoc(doc(db, changePath(SC)), {
      institutionId: INST,
      subjectId: "s1",
      classId: CLASS_A,
      termId: "t1",
      kind: "postponed",
      originalDate: "2026-12-01",
      newDate,
      reason: "School trip",
      createdBy: "teacherA",
      createdByName: "teacherA",
      createdAt: STAMP,
      updatedBy: "teacherA",
      updatedAt: STAMP,
      ...over,
    });
  });
}

function storeEnd(endDate = "2027-01-12") {
  return seed(async (db) => {
    await setDoc(doc(db, changePath(SE)), {
      institutionId: INST,
      kind: "end",
      subjectId: "s1",
      classId: CLASS_A,
      termId: "t1",
      endDate,
      changeId: SC,
      updatedBy: "teacherA",
      updatedAt: STAMP,
    });
  });
}

const seedDoc = (path: string, data: Record<string, unknown>) =>
  seed(async (db) => {
    await setDoc(doc(db, path), data, { merge: true });
  });

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, base), { name: "School", calendarMode: "custom" });
    await setDoc(doc(db, `${base}/terms/t1`), {
      institutionId: INST,
      name: "t1",
      startDate: "2026-10-05",
      endDate: "2026-12-18",
      status: "active",
    });
    await setDoc(doc(db, `${base}/classes/${CLASS_A}`), {
      institutionId: INST,
      name: "Class A",
      termId: "t1",
    });
    await setDoc(doc(db, `${base}/subjects/s1`), {
      institutionId: INST,
      name: "Maths",
      teacherIds: ["teacherA"],
    });
  });
});

describe("an assignment ends at its class's subject end (SC7)", () => {
  it("accepts a due date up to the subject end, with that end", async () => {
    // Block t1 ended on 18 Dec 2026, so this is also a new assignment in an ended block, as the form offers since
    // SMS-157 (ISSUES_AND_GAPS item 100): no rule compares the term's end with today.
    await storeChange("2027-01-12");
    await storeEnd();
    await assertSucceeds(
      setDoc(doc(as("teacherA"), AID), dated("2027-01-10", "2027-01-12")),
    );
  });

  it("refuses an end that is neither the term's nor the subject end's", async () => {
    await storeChange("2027-01-12");
    await storeEnd();
    await assertFails(
      setDoc(doc(as("teacherA"), AID), dated("2027-01-10", "2027-01-13")),
    );
  });

  it("refuses a run-past end when the class has no subject end", async () => {
    await assertFails(
      setDoc(doc(as("teacherA"), AID), dated("2027-01-10", "2027-01-12")),
    );
  });

  it("lets the teacher move their own assignment's end to the subject end", async () => {
    await seedDoc(AID, dated("2026-12-10", "2026-12-18"));
    await storeChange("2027-01-12");
    await storeEnd();
    const next = dated("2026-12-10", "2027-01-12");
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), AID), {
        termEndAt: next.termEndAt,
        submissionsCloseAt: next.submissionsCloseAt,
      }),
    );
  });
});

describe("a subject-end doc deleted alone (5.3)", () => {
  it("is refused while its change still runs past the block's end", async () => {
    await storeChange("2027-01-12");
    await storeEnd();
    await assertFails(deleteDoc(doc(as("teacherA"), changePath(SE))));
    await assertFails(deleteDoc(doc(as("admin"), changePath(SE))));
  });

  it("is allowed once its change is back inside the block, cancelled or gone", async () => {
    await storeChange("2026-12-15");
    await storeEnd();
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SE))));
    await storeChange(null, { kind: "cancelled" });
    await storeEnd();
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SE))));
    await seed(async (db) => {
      await deleteDoc(doc(db, changePath(SC)));
    });
    await storeEnd();
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SE))));
  });

  it("is allowed once the block's end reaches it (a block-date save)", async () => {
    await storeChange("2027-01-12");
    await storeEnd();
    await seedDoc(`${base}/terms/t1`, { endDate: "2027-01-15" });
    await assertSucceeds(deleteDoc(doc(as("admin"), changePath(SE))));
  });

  it("is still allowed in the clean-up of a class moved to another term (SC29)", async () => {
    await storeChange("2027-01-12");
    await storeEnd();
    await seedDoc(`${base}/classes/${CLASS_A}`, { termId: "t2" });
    await assertSucceeds(deleteDoc(doc(as("teacherA"), changePath(SE))));
  });

  it("refuses another teacher", async () => {
    await storeChange("2026-12-15");
    await storeEnd();
    await assertFails(deleteDoc(doc(as("teacherB"), changePath(SE))));
  });
});
