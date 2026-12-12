import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { deleteField, doc, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { INST, as, assertFails, assertSucceeds, resetAndSeedUsers, seedDoc, startEnv, stopEnv } from "./helpers";
import { assignmentDateFields } from "../src/lib/assignmentDates";

// SUBMISSION_FILES_SPEC.md PR B1: a term's dates (S13), and an assignment's due moment, due time, term end and closing
// time (section 4.1). Strict since PR B2: the fields are required, must match the dates they come from, and a teacher's
// change is checked against the term; an admin's term edit is not (it saves the term last). The term runs from
// 7 September to 18 December 2026; the assignment is teacherA's.

const TERM = "term1";
const termPath = `institutions/${INST}/terms/${TERM}`;
const flatTermPath = `terms/flatTerm`;
const AID = "assignDates";
const path = `institutions/${INST}/assignments/${AID}`;

const term = { institutionId: INST, name: "Christmas Term", startDate: "2026-09-07", endDate: "2026-12-18", status: "active" };

const base = {
  institutionId: INST,
  termId: TERM,
  title: "Essay",
  type: "homework",
  status: "published",
  classId: "classA",
  subjectId: "sub1",
  teacherId: "teacherA",
  teacherRole: "regular_teacher",
  departmentId: "dept1",
  dueDate: "2026-12-01",
  gradingMode: "standalone",
};

/** The date fields the form writes for a due date and time in this term. */
function dated(dueDate = "2026-12-01", dueTime?: string, termEnd = "2026-12-18", closeOn?: string) {
  const f = assignmentDateFields(dueDate, dueTime, termEnd, closeOn)!;
  return {
    ...base,
    dueDate,
    ...(dueTime && { dueTime }),
    ...(closeOn && { submissionsCloseOn: closeOn }),
    dueDateTimestamp: Timestamp.fromDate(f.dueDateTimestamp),
    termEndAt: Timestamp.fromDate(f.termEndAt),
    submissionsCloseAt: Timestamp.fromDate(f.submissionsCloseAt),
  };
}

describe("assignment dates (PR B1, strict in B2)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc(termPath, term);
  });

  it("accepts an assignment as the form writes it, with or without a due time", async () => {
    const db = as("teacherA");
    await assertSucceeds(setDoc(doc(db, path), dated()));
    await assertSucceeds(setDoc(doc(db, `${path}x`), dated("2026-12-17", "14:15")));
  });

  it("refuses a write without the date fields, as a build before B1 sent it", async () => {
    const db = as("teacherA");
    await assertFails(
      setDoc(doc(db, path), { ...base, dueDateTimestamp: Timestamp.fromDate(new Date("2026-12-01T00:00:00Z")) }),
    );
  });

  it("refuses a due moment that doesn't match the due date and time", async () => {
    const midnightUtc = Timestamp.fromDate(new Date("2026-12-01T00:00:00Z"));
    await assertFails(setDoc(doc(as("teacherA"), path), { ...dated(), dueDateTimestamp: midnightUtc }));
    await assertFails(setDoc(doc(as("teacherA"), path), { ...dated(), dueTime: "14:15" }));
  });

  it("accepts a teacher's closing date from the due day to the term's end (S23), and refuses one outside", async () => {
    const db = as("teacherA");
    await assertSucceeds(setDoc(doc(db, path), dated("2026-12-01", undefined, "2026-12-18", "2026-12-01")));
    await assertSucceeds(setDoc(doc(db, `${path}x`), dated("2026-12-01", undefined, "2026-12-18", "2026-12-18")));
    const ok = dated("2026-12-01", undefined, "2026-12-18", "2026-12-10");
    await assertFails(setDoc(doc(db, `${path}y`), { ...ok, submissionsCloseOn: "2026-11-30" }));
    await assertFails(setDoc(doc(db, `${path}y`), { ...ok, submissionsCloseOn: "2026-12-19" }));
    await assertFails(setDoc(doc(db, `${path}y`), { ...ok, submissionsCloseOn: "10/12/2026" }));
  });

  it("refuses a closing time that isn't the closing date's, or the default when it is blank (S29)", async () => {
    const db = as("teacherA");
    const set = dated("2026-12-01", undefined, "2026-12-18", "2026-12-10");
    await assertFails(setDoc(doc(db, path), { ...set, submissionsCloseAt: dated().submissionsCloseAt }));
    const blank = dated();
    await assertFails(setDoc(doc(db, path), { ...blank, submissionsCloseAt: blank.termEndAt }));
  });

  it("refuses a due time off the quarter hour", async () => {
    await assertFails(setDoc(doc(as("teacherA"), path), { ...dated(), dueTime: "14:10" }));
    await assertFails(setDoc(doc(as("teacherA"), path), { ...dated(), dueTime: 1430 }));
  });

  it("refuses a term end that isn't the term's", async () => {
    const wrong = assignmentDateFields("2026-12-01", undefined, "2026-12-19")!;
    await assertFails(
      setDoc(doc(as("teacherA"), path), {
        ...dated(),
        termEndAt: Timestamp.fromDate(wrong.termEndAt),
        submissionsCloseAt: Timestamp.fromDate(wrong.submissionsCloseAt),
      }),
    );
  });

  it("refuses dates out of order: due after closing, or closing after the term's end", async () => {
    const d = dated();
    await assertFails(setDoc(doc(as("teacherA"), path), { ...d, dueDateTimestamp: Timestamp.fromMillis(d.submissionsCloseAt.toMillis() + 1000) }));
    await assertFails(setDoc(doc(as("teacherA"), path), { ...d, submissionsCloseAt: Timestamp.fromMillis(d.termEndAt.toMillis() + 1000) }));
  });

  it("refuses one of termEndAt and submissionsCloseAt without the other", async () => {
    const noClose: Record<string, unknown> = dated();
    delete noClose.submissionsCloseAt;
    await assertFails(setDoc(doc(as("teacherA"), path), noClose));
  });

  it("lets an update to other fields through, even when stored dates no longer match the term", async () => {
    await seedDoc(path, dated("2026-12-01", undefined, "2026-12-11"));
    await assertSucceeds(updateDoc(doc(as("teacherA"), path), { title: "Essay 2" }));
  });

  it("checks the dates on a teacher's update that changes them", async () => {
    await seedDoc(path, dated());
    const db = as("teacherA");
    const later = dated("2026-12-10", "09:00");
    await assertSucceeds(updateDoc(doc(db, path), { dueDate: later.dueDate, dueTime: later.dueTime, dueDateTimestamp: later.dueDateTimestamp, submissionsCloseAt: later.submissionsCloseAt }));
    await assertFails(updateDoc(doc(db, path), { dueTime: "09:05" }));
    await assertSucceeds(updateDoc(doc(db, path), { dueTime: deleteField(), dueDateTimestamp: dated("2026-12-10").dueDateTimestamp }));
  });

  it("refuses a teacher's update whose term end isn't the term's", async () => {
    await seedDoc(path, dated());
    const moved = dated("2026-12-11", undefined, "2026-12-11");
    await assertFails(
      updateDoc(doc(as("teacherA"), path), {
        dueDate: moved.dueDate,
        dueDateTimestamp: moved.dueDateTimestamp,
        termEndAt: moved.termEndAt,
        submissionsCloseAt: moved.submissionsCloseAt,
      }),
    );
  });

  it("lets a term edit move an assignment to the new term end before the term is saved", async () => {
    await seedDoc(path, dated("2026-12-16", "14:15"));
    const moved = dated("2026-12-11", "14:15", "2026-12-11");
    await assertSucceeds(
      updateDoc(doc(as("admin"), path), {
        dueDate: moved.dueDate,
        dueDateTimestamp: moved.dueDateTimestamp,
        termEndAt: moved.termEndAt,
        submissionsCloseAt: moved.submissionsCloseAt,
      }),
    );
  });
});

describe("term dates (S13)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(resetAndSeedUsers);

  it("accepts two real-looking dates with the end after the start, on both paths", async () => {
    const db = as("admin");
    await assertSucceeds(setDoc(doc(db, termPath), term));
    await assertSucceeds(setDoc(doc(db, flatTermPath), term));
  });

  it("refuses a missing date, a wrong format or an end that isn't after the start", async () => {
    const db = as("admin");
    await assertFails(setDoc(doc(db, termPath), { ...term, endDate: "" }));
    await assertFails(setDoc(doc(db, termPath), { ...term, startDate: "7/9/2026" }));
    await assertFails(setDoc(doc(db, termPath), { ...term, endDate: "2026-09-07" }));
    await assertFails(setDoc(doc(db, flatTermPath), { ...term, endDate: "2026-09-01" }));
  });

  it("checks an update that changes the dates", async () => {
    await seedDoc(termPath, term);
    const db = as("admin");
    await assertFails(updateDoc(doc(db, termPath), { endDate: "2026-09-01" }));
    await assertSucceeds(updateDoc(doc(db, termPath), { endDate: "2026-12-11" }));
  });

  it("lets other updates through on a term saved earlier with bad dates", async () => {
    await seedDoc(termPath, { ...term, endDate: "" });
    await assertSucceeds(updateDoc(doc(as("admin"), termPath), { holidayRebuildPending: true }));
  });
});
