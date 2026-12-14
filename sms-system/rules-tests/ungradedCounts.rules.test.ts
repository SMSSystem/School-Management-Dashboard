import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collection,
  getCountFromServer,
  query,
  where,
} from "firebase/firestore";
import { UNGRADED_STATUSES } from "../src/lib/ungradedReminder";
import {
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
