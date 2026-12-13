import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteField,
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
import {
  attemptFile,
  chunkedFile,
  commitUploadIn,
  INLINE_FILE,
  seedPendingUpload,
  withoutChunkedFile,
} from "./chunkedSubmissionHelpers";

// A student's submission with the checks of SUBMISSION_FILES_SPEC.md PR A: submittedAt within 2 minutes before the
// server's time (S30), a published assignment of the student's own class (S38), and at most 20 attempts. Since PR C2
// the file is always in chunks (chunkedSubmissionHelpers.ts); the inline shape of builds before v2.96.0 is refused.
// The assignment is teacherA's, for class A.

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
  termId: "term1",
  termEndAt: Timestamp.fromMillis(Date.now() + 60 * 24 * 3600_000),
  // Open for another fortnight (S14, PR B2).
  submissionsCloseAt: Timestamp.fromMillis(Date.now() + 14 * 24 * 3600_000),
  gradingMode: "standalone",
};

/** A moment the rules accept: a few seconds before the server's time, as the page sets it. */
const justNow = () => Timestamp.fromMillis(Date.now() - 5_000);

/** The upload each submit commits: u{attempt}, seeded as reserved before the batch. */
const uploadOf = (n: number) => `u${n}`;
const fileFields = (n: number) => chunkedFile(uploadOf(n), assignment);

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
    ...fileFields(1),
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
    ...attemptFile,
    ...over,
  };
}

/** The first-submission batch the page sends: the upload's commit, submission, attempt 1 and the tombstone. */
async function submitFirst(
  uid: string,
  sub: Record<string, unknown> = {},
  att: Record<string, unknown> = {},
  submittedAt = justNow(),
) {
  await seedPendingUpload(path, uid, uploadOf(1));
  const db = as(uid);
  const batch = writeBatch(db);
  commitUploadIn(batch, db, path, uid, uploadOf(1));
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

/** The old inline fields deleted, as the page's commit does over a document from before v2.96.0. */
const noInline = {
  fileDataUrl: deleteField(),
  fileName: deleteField(),
  mimeType: deleteField(),
  fileSize: deleteField(),
};

/** The resubmission batch: the upload's commit, the submission updated, attempt n and the tombstone count. */
async function resubmit(
  uid: string,
  n: number,
  sub: Record<string, unknown> = {},
  attemptId: number | string = n,
) {
  const submittedAt = justNow();
  await seedPendingUpload(path, uid, uploadOf(n));
  const db = as(uid);
  const batch = writeBatch(db);
  commitUploadIn(batch, db, path, uid, uploadOf(n));
  batch.update(doc(db, subPath(uid)), {
    currentAttemptNumber: n,
    ...fileFields(n),
    ...noInline,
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

/** A submission already on `attempts`, as a build before v2.96.0 left it: the file inline, not yet converted. */
async function seedSubmitted(uid: string, attempts: number) {
  const t = Timestamp.fromMillis(Date.now() - 3_600_000);
  await seedDoc(subPath(uid), {
    ...withoutChunkedFile(
      firstSubmission(uid, { currentAttemptNumber: attempts }, t),
    ),
    ...INLINE_FILE,
  });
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

  it("refuses the inline file of builds before v2.96.0, alone or beside the chunked one (PR C2)", async () => {
    const db = as("studentA");
    const inlineOnly = writeBatch(db);
    inlineOnly.set(doc(db, subPath("studentA")), {
      ...withoutChunkedFile(firstSubmission("studentA")),
      ...INLINE_FILE,
    });
    inlineOnly.set(doc(db, attemptPath("studentA", 1)), {
      ...withoutChunkedFile(attempt(1)),
      ...INLINE_FILE,
    });
    await assertFails(inlineOnly.commit());
    await assertFails(submitFirst("studentA", INLINE_FILE));
    await assertFails(submitFirst("studentA", {}, INLINE_FILE));
    await assertSucceeds(submitFirst("studentA"));
  });

  it("refuses a resubmission that keeps the inline file, and accepts one that deletes it (PR C2)", async () => {
    await seedSubmitted("studentA", 1);
    await assertFails(resubmit("studentA", 2, INLINE_FILE));
    await assertSucceeds(resubmit("studentA", 2));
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
    await seedPendingUpload(path, "studentA", uploadOf(4));
    commitUploadIn(batch, db, path, "studentA", uploadOf(4));
    batch.update(doc(db, subPath("studentA")), {
      currentAttemptNumber: 4,
      ...fileFields(4),
      ...noInline,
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
    await seedPendingUpload(path, "studentA", uploadOf(2));
    const db = as("studentA");
    const batch = writeBatch(db);
    commitUploadIn(batch, db, path, "studentA", uploadOf(2));
    batch.update(doc(db, subPath("studentA")), {
      currentAttemptNumber: 2,
      ...fileFields(2),
      ...noInline,
      ...timeFields(old),
    });
    await assertFails(batch.commit());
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
