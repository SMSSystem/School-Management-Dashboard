import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collection,
  collectionGroup,
  getCountFromServer,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { UNGRADED_STATUSES } from "../src/lib/ungradedReminder";
import {
  INST,
  OTHER_INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  assignmentPath,
  pdf,
  seedAssignment,
  submitFiles,
} from "./submissionUploadFixtures";

// The ungraded-work reminder's counts (SUBMISSION_FILES_SPEC.md S28, section 8.1, PR E4a): one count() of an
// assignment's submissions by status. The existing submission read rules must admit the people who grade it and
// refuse everyone else; E4a changes no rules.

const countUngraded = (uid: string) =>
  getCountFromServer(
    query(
      collection(as(uid), `${assignmentPath}/submissions`),
      where("status", "in", [...UNGRADED_STATUSES]),
    ),
  );

describe("ungraded counts on an assignment (PR E4a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedAssignment();
    await submitFiles("studentA", "u1", [pdf(1_000)]);
  });

  it("lets the assignment's teacher, a senior teacher of its department and an admin count", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin"]) {
      const snap = await assertSucceeds(countUngraded(uid));
      expect(snap.data().count).toBe(1);
    }
  });

  it("refuses another teacher, another department's senior teacher, students and parents", async () => {
    for (const uid of [
      "teacherB",
      "seniorOther",
      "studentA",
      "parentA",
      "outsiderAdmin",
    ]) {
      await assertFails(countUngraded(uid));
    }
  });
});

// Home (PR E4b): an admin counts the school's ungraded submissions in a term with one collection-group count(); a
// teacher and a senior teacher list the term's assignments with equality filters only.
const schoolCount = (uid: string, institutionId = INST) =>
  getCountFromServer(
    query(
      collectionGroup(as(uid), "submissions"),
      where("institutionId", "==", institutionId),
      where("termId", "==", "term1"),
      where("status", "in", [...UNGRADED_STATUSES]),
    ),
  );

const termAssignments = (uid: string, ...filters: [string, string][]) =>
  getDocs(
    query(
      collection(as(uid), `institutions/${INST}/assignments`),
      ...filters.map(([f, v]) => where(f, "==", v)),
      where("termId", "==", "term1"),
    ),
  );

describe("ungraded counts on Home (PR E4b)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedAssignment();
    await submitFiles("studentA", "u1", [pdf(1_000)]);
  });

  it("lets the school's admin count its ungraded submissions in a term", async () => {
    const snap = await assertSucceeds(schoolCount("admin"));
    expect(snap.data().count).toBe(1);
  });

  it("refuses the school-wide count to teachers, senior teachers, spectators and another school's admin", async () => {
    for (const uid of ["teacherA", "seniorSame", "spectator"]) {
      await assertFails(schoolCount(uid));
    }
    await assertFails(schoolCount("outsiderAdmin"));
    // Their own school's count is theirs to read, and finds none of this school's work.
    expect(
      (await assertSucceeds(schoolCount("outsiderAdmin", OTHER_INST))).data()
        .count,
    ).toBe(0);
  });

  it("lets a teacher and a senior teacher list a term's assignments with the list page's filters", async () => {
    const own = await assertSucceeds(
      termAssignments("teacherA", ["teacherId", "teacherA"]),
    );
    expect(own.size).toBe(1);
    const dept = await assertSucceeds(
      termAssignments(
        "seniorSame",
        ["departmentId", "dept1"],
        ["teacherRole", "regular_teacher"],
      ),
    );
    expect(dept.size).toBe(1);
  });
});
