import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteDoc,
  deleteField,
  doc,
  serverTimestamp,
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
} from "./chunkedSubmissionHelpers";

// SUBMISSION_FILES_SPEC.md PR B2: no submission after the closing time (S14), graded work is locked (S19), and the
// teacher's Return for resubmission: refused at attempt 20 (S27) or after closing (S40), and the only way a teacher
// deletes a standalone result (S36). The assignment is teacherA's, for class A, due in a week.

const AID = "assignClose";
const path = `institutions/${INST}/assignments/${AID}`;
const subPath = (uid: string) => `${path}/submissions/${uid}`;
const resultPath = `institutions/${INST}/results/result1`;
const DAY = 24 * 3600_000;

const due = Timestamp.fromMillis(Date.now() + 7 * DAY);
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
  termEndAt: Timestamp.fromMillis(Date.now() + 60 * DAY),
  submissionsCloseAt: Timestamp.fromMillis(Date.now() + 14 * DAY),
  gradingMode: "standalone",
};
const closed = {
  ...assignment,
  submissionsCloseAt: Timestamp.fromMillis(Date.now() - 60_000),
};

function timeFields(submittedAt: Timestamp) {
  return {
    submittedAt,
    status: computeStatus(due, submittedAt),
    deleteAt: computeDeleteAt(due, submittedAt),
  };
}

const graded = {
  grade: 7,
  maxGrade: 10,
  feedback: "Good",
  gradedBy: "teacherA",
  gradedByName: "A",
  gradedAt: Timestamp.fromMillis(Date.now() - 60_000),
  status: "graded",
};

/** A submission already on `attempts`, with extra fields such as a grade; its file inline, as before v2.96.0. */
async function seedSubmission(
  uid: string,
  attempts: number,
  over: Record<string, unknown> = {},
) {
  const t = Timestamp.fromMillis(Date.now() - 3_600_000);
  await seedDoc(subPath(uid), {
    institutionId: INST,
    assignmentId: AID,
    studentId: uid,
    studentName: uid,
    classId: CLASS_A,
    currentAttemptNumber: attempts,
    assignmentDueDate: assignment.dueDate,
    ...INLINE_FILE,
    ...timeFields(t),
    ...over,
  });
  await seedDoc(`${path}/submissionTombstones/${uid}`, {
    studentId: uid,
    firstSubmittedAt: t,
    lastSubmittedAt: t,
    attemptCount: attempts,
    wasGraded: "grade" in over,
  });
}

/** The page's resubmission batch: the upload's commit, the submission in chunks, attempt n and the tombstone. */
async function resubmit(uid: string, n: number) {
  const submittedAt = Timestamp.fromMillis(Date.now() - 5_000);
  const t = timeFields(submittedAt);
  const uploadId = `u${n}`;
  await seedPendingUpload(path, uid, uploadId);
  const db = as(uid);
  const batch = writeBatch(db);
  commitUploadIn(batch, db, path, uid, uploadId);
  batch.update(doc(db, subPath(uid)), {
    currentAttemptNumber: n,
    ...chunkedFile(uploadId, assignment),
    fileDataUrl: deleteField(),
    fileName: deleteField(),
    mimeType: deleteField(),
    fileSize: deleteField(),
    ...t,
  });
  batch.set(doc(db, `${subPath(uid)}/attempts/${n}`), {
    attemptNumber: n,
    assignmentDueDate: assignment.dueDate,
    submittedAt,
    deleteAt: t.deleteAt,
    ...attemptFile,
  });
  batch.update(doc(db, `${path}/submissionTombstones/${uid}`), {
    lastSubmittedAt: submittedAt,
    attemptCount: n,
  });
  return batch.commit();
}

/** The Return fields returnSubmission.ts writes. */
function returnFields(by: string) {
  return {
    grade: deleteField(),
    maxGrade: deleteField(),
    feedback: deleteField(),
    gradedBy: deleteField(),
    gradedByName: deleteField(),
    gradedAt: deleteField(),
    status: "returned",
    returnedAt: serverTimestamp(),
    returnedBy: by,
  };
}

/** Return in one batch with the result's delete, as returnSubmission.ts sends it. */
function returnWithResult(by: string, uid = "studentA") {
  const db = as(by);
  const batch = writeBatch(db);
  batch.update(doc(db, subPath(uid)), returnFields(by));
  batch.delete(doc(db, resultPath));
  return batch.commit();
}

describe("closing and Return for resubmission (PR B2)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc(path, assignment);
    await seedDoc(resultPath, {
      institutionId: INST,
      studentId: "studentA",
      assignmentId: AID,
      teacherId: "teacherA",
      departmentId: "dept1",
      score: 7,
      maxScore: 10,
    });
  });

  it("refuses a resubmission once the assignment has closed (S14)", async () => {
    await seedSubmission("studentA", 1);
    await seedDoc(path, closed);
    await assertFails(resubmit("studentA", 2));
  });

  it("refuses resubmitting graded work, and accepts it once returned (S19)", async () => {
    await seedSubmission("studentA", 1, graded);
    await assertFails(resubmit("studentA", 2));
    await seedSubmission("studentA", 1, {
      status: "returned",
      returnedBy: "teacherA",
    });
    await assertSucceeds(resubmit("studentA", 2));
  });

  it("lets the assignment's teacher return graded work and delete its result in the same batch (S36)", async () => {
    await seedSubmission("studentA", 1, graded);
    await assertSucceeds(returnWithResult("teacherA"));
  });

  it("refuses a result delete outside a Return, and by another teacher", async () => {
    await seedSubmission("studentA", 1, graded);
    await assertFails(deleteDoc(doc(as("teacherA"), resultPath)));
    await assertFails(returnWithResult("teacherB"));
  });

  it("refuses a Return at the attempt cap (S27) or after closing (S40)", async () => {
    await seedSubmission("studentA", 20, graded);
    await assertFails(
      updateDoc(
        doc(as("teacherA"), subPath("studentA")),
        returnFields("teacherA"),
      ),
    );
    await seedSubmission("studentA", 3, graded);
    await seedDoc(path, closed);
    await assertFails(
      updateDoc(
        doc(as("teacherA"), subPath("studentA")),
        returnFields("teacherA"),
      ),
    );
  });

  it("refuses a Return that keeps the grade, names someone else, or isn't of graded work", async () => {
    await seedSubmission("studentA", 1, graded);
    const db = as("teacherA");
    await assertFails(
      updateDoc(doc(db, subPath("studentA")), {
        ...returnFields("teacherA"),
        grade: 7,
      }),
    );
    await assertFails(
      updateDoc(doc(db, subPath("studentA")), returnFields("teacherB")),
    );
    await seedSubmission("studentA", 1);
    await assertFails(
      updateDoc(doc(db, subPath("studentA")), returnFields("teacherA")),
    );
  });

  it("still lets the teacher grade, and grade returned work again", async () => {
    await seedSubmission("studentA", 1, {
      status: "returned",
      returnedBy: "teacherA",
    });
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), subPath("studentA")), {
        ...graded,
        gradedAt: serverTimestamp(),
      }),
    );
  });
});
