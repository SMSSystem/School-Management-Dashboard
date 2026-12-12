import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { computeDeleteAt, computeStatus } from "../src/lib/submissionRetention";
import {
  CLASS_A,
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";

// A student's submission as today's build writes it (src/lib/submissions.ts), with the checks of
// SUBMISSION_FILES_SPEC.md PR A: the file fields, submittedAt within 2 minutes before the server's time (S30), a
// published assignment of the student's own class (S38), and at most 20 attempts. The assignment is teacherA's, for
// class A.

const AID = "assignSubmit";
const path = `institutions/${INST}/assignments/${AID}`;
const subPath = (uid: string) => `${path}/submissions/${uid}`;
const attemptPath = (uid: string, n: number | string) =>
  `${subPath(uid)}/attempts/${n}`;
const tombPath = (uid: string) => `${path}/submissionTombstones/${uid}`;

const due = Timestamp.fromMillis(Date.now() + 7 * 24 * 3600_000);
const assignment = {
  institutionId: INST,
  title: "Essay",
  type: "homework",
  status: "published",
  classId: CLASS_A,
  teacherId: "teacherA",
  teacherRole: "regular_teacher",
  departmentId: "dept1",
  dueDate: "2026-12-31",
  dueDateTimestamp: due,
  // Open for another fortnight (S14, PR B2).
  submissionsCloseAt: Timestamp.fromMillis(Date.now() + 14 * 24 * 3600_000),
  gradingMode: "standalone",
};

const DATA_URL = "data:application/pdf;base64,JVBERi0xLjQK";
/** A moment the rules accept: a few seconds before the server's time, as the page sets it. */
const justNow = () => Timestamp.fromMillis(Date.now() - 5_000);

function fileFields(over: Record<string, unknown> = {}) {
  return {
    fileDataUrl: DATA_URL,
    fileName: "essay.pdf",
    mimeType: "application/pdf",
    fileSize: 1234,
    ...over,
  };
}

function timeFields(submittedAt: Timestamp) {
  return {
    submittedAt,
    status: computeStatus(due, submittedAt),
    deleteAt: computeDeleteAt(due, submittedAt),
  };
}

function firstSubmission(
  uid: string,
  over: Record<string, unknown> = {},
  submittedAt = justNow(),
) {
  return {
    institutionId: INST,
    assignmentId: AID,
    studentId: uid,
    studentName: uid,
    classId: CLASS_A,
    currentAttemptNumber: 1,
    assignmentDueDate: assignment.dueDate,
    ...fileFields(),
    ...timeFields(submittedAt),
    ...over,
  };
}

function attempt(
  n: number,
  over: Record<string, unknown> = {},
  submittedAt = justNow(),
) {
  const t = timeFields(submittedAt);
  return {
    attemptNumber: n,
    assignmentDueDate: assignment.dueDate,
    submittedAt: t.submittedAt,
    deleteAt: t.deleteAt,
    ...fileFields(),
    ...over,
  };
}

/** The first-submission batch the page sends: submission, attempt 1 and the tombstone. */
function submitFirst(
  uid: string,
  sub: Record<string, unknown> = {},
  att: Record<string, unknown> = {},
  submittedAt = justNow(),
) {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.set(doc(db, subPath(uid)), firstSubmission(uid, sub, submittedAt));
  batch.set(
    doc(db, attemptPath(uid, (att.attemptNumber as number | undefined) ?? 1)),
    attempt(1, att, submittedAt),
  );
  batch.set(doc(db, tombPath(uid)), {
    studentId: uid,
    firstSubmittedAt: submittedAt,
    lastSubmittedAt: submittedAt,
    attemptCount: 1,
    wasGraded: false,
  });
  return batch.commit();
}

/** The resubmission batch: the submission updated, attempt n and the tombstone count. */
function resubmit(
  uid: string,
  n: number,
  sub: Record<string, unknown> = {},
  attemptId: number | string = n,
) {
  const submittedAt = justNow();
  const db = as(uid);
  const batch = writeBatch(db);
  batch.update(doc(db, subPath(uid)), {
    currentAttemptNumber: n,
    ...fileFields(),
    ...timeFields(submittedAt),
    ...sub,
  });
  batch.set(doc(db, attemptPath(uid, attemptId)), attempt(n, {}, submittedAt));
  batch.update(doc(db, tombPath(uid)), {
    lastSubmittedAt: submittedAt,
    attemptCount: n,
  });
  return batch.commit();
}

async function seedSubmitted(uid: string, attempts: number) {
  const t = Timestamp.fromMillis(Date.now() - 3_600_000);
  await seedDoc(
    subPath(uid),
    firstSubmission(uid, { currentAttemptNumber: attempts }, t),
  );
  await seedDoc(tombPath(uid), {
    studentId: uid,
    firstSubmittedAt: t,
    lastSubmittedAt: t,
    attemptCount: attempts,
    wasGraded: false,
  });
}

describe("submitting work (SUBMISSION_FILES_SPEC.md PR A)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc(path, assignment);
  });

  it("accepts a first submission and a resubmission as the page writes them", async () => {
    await assertSucceeds(submitFirst("studentA"));
    await assertSucceeds(resubmit("studentA", 2));
  });

  it("accepts a student whose additional class is the assignment's", async () => {
    await assertSucceeds(submitFirst("studentBplusA"));
  });

  it("refuses a submittedAt more than 2 minutes old, or in the future (S30)", async () => {
    await assertFails(
      submitFirst(
        "studentA",
        {},
        {},
        Timestamp.fromMillis(Date.now() - 3 * 60_000),
      ),
    );
    await assertFails(
      submitFirst(
        "studentA",
        {},
        {},
        Timestamp.fromMillis(Date.now() + 60_000),
      ),
    );
  });

  it("refuses a draft assignment and another class's student (S38)", async () => {
    await assertFails(submitFirst("studentB"));
    await seedDoc(path, { ...assignment, status: "draft" });
    await assertFails(submitFirst("studentA"));
  });

  it("refuses a file that is too large, empty, badly named or of another type than its data", async () => {
    for (const over of [
      { fileSize: 512001 },
      { fileSize: 0 },
      { fileSize: "1234" },
      { fileName: "" },
      { fileName: `${"a".repeat(197)}.pdf` },
      { mimeType: "image/png" },
      { mimeType: "text/html" },
    ]) {
      await assertFails(submitFirst("studentA", over, over));
    }
  });

  it("refuses a first submission that isn't attempt 1, or names another class or student", async () => {
    await assertFails(submitFirst("studentA", { currentAttemptNumber: 2 }));
    await assertFails(submitFirst("studentA", { classId: "classB" }));
    await assertFails(submitFirst("studentA", { studentId: "studentA2" }));
  });

  it("refuses an attempt whose id is not its number", async () => {
    const db = as("studentA");
    await assertFails(setDoc(doc(db, attemptPath("studentA", 2)), attempt(1)));
    await assertFails(
      setDoc(doc(db, attemptPath("studentA", "one")), attempt(1)),
    );
    await assertFails(
      setDoc(doc(db, attemptPath("studentA", 21)), attempt(21)),
    );
  });

  it("refuses an attempt out of turn: on its own, or with a number the submission doesn't have", async () => {
    const db = as("studentA");
    // No submission yet: an attempt on its own is refused.
    await assertFails(setDoc(doc(db, attemptPath("studentA", 1)), attempt(1)));
    // The submission is on attempt 3: attempts 5 and 2 are refused.
    await seedSubmitted("studentA", 3);
    await assertFails(setDoc(doc(db, attemptPath("studentA", 5)), attempt(5)));
    await assertFails(setDoc(doc(db, attemptPath("studentA", 2)), attempt(2)));
    // A batch that moves the submission to 4 but writes attempt 5 is refused.
    const submittedAt = justNow();
    const batch = writeBatch(db);
    batch.update(doc(db, subPath("studentA")), {
      currentAttemptNumber: 4,
      ...fileFields(),
      ...timeFields(submittedAt),
    });
    batch.set(doc(db, attemptPath("studentA", 5)), attempt(5, {}, submittedAt));
    await assertFails(batch.commit());
  });

  it("refuses a resubmission that skips a number or goes past 20 attempts", async () => {
    await seedSubmitted("studentA", 3);
    await assertFails(resubmit("studentA", 5));
    await seedSubmitted("studentA", 20);
    await assertFails(resubmit("studentA", 21));
    await seedSubmitted("studentA", 19);
    await assertSucceeds(resubmit("studentA", 20));
  });

  it("refuses a resubmission with a submittedAt from the past", async () => {
    await seedSubmitted("studentA", 1);
    const old = Timestamp.fromMillis(Date.now() - 10 * 60_000);
    await assertFails(
      updateDoc(doc(as("studentA"), subPath("studentA")), {
        currentAttemptNumber: 2,
        ...fileFields(),
        ...timeFields(old),
      }),
    );
  });

  it("still lets the assignment's teacher grade it", async () => {
    await seedSubmitted("studentA", 1);
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), subPath("studentA")), {
        grade: 7,
        maxGrade: 10,
        gradedBy: "teacherA",
        gradedByName: "A",
        gradedAt: serverTimestamp(),
        status: "graded",
      }),
    );
  });
});
