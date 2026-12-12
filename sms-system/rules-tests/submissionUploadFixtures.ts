import { Timestamp, writeBatch } from "firebase/firestore";
import {
  addChunk,
  addChunkDeletes,
  addCommit,
  addReserve,
  addUploadRemoval,
  type UploadRef,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  planChunks,
  totalBytesOf,
  type SubmissionFileMeta,
} from "../src/lib/submissionUpload/uploadPlan";
import { CLASS_A, INST, as, seedDoc } from "./helpers";

// Shared by the submission-upload rules tests (SUBMISSION_FILES_SPEC.md PR C1). Every batch is built by the page's own
// builders (src/lib/submissionUpload/uploadBatches.ts), so the tests check exactly what the page sends. The assignment
// is teacherA's, for class A, published and open.

export const AID = "assignChunks";
export const assignmentPath = `institutions/${INST}/assignments/${AID}`;
export const due = Timestamp.fromMillis(Date.now() + 7 * 24 * 3600_000);
export const termEndAt = Timestamp.fromMillis(Date.now() + 60 * 24 * 3600_000);

export const assignment = {
  institutionId: INST,
  termId: "term1",
  title: "Essay",
  type: "homework",
  status: "published",
  classId: CLASS_A,
  teacherId: "teacherA",
  teacherRole: "regular_teacher",
  departmentId: "dept1",
  dueDate: "2026-12-31",
  dueDateTimestamp: due,
  termEndAt,
  submissionsCloseAt: Timestamp.fromMillis(Date.now() + 14 * 24 * 3600_000),
  gradingMode: "standalone",
};

export const seedAssignment = (over: Record<string, unknown> = {}) =>
  seedDoc(assignmentPath, { ...assignment, ...over });

export const ref = (studentId: string, uploadId: string): UploadRef => ({
  institutionId: INST,
  assignmentId: AID,
  studentId,
  uploadId,
});

export const pdf = (size: number, name = "essay.pdf"): SubmissionFileMeta => ({
  name,
  mimeType: "application/pdf",
  size,
});

/** n files of `size` bytes each. */
export const manyFiles = (n: number, size: number): SubmissionFileMeta[] =>
  Array.from({ length: n }, (_, i) => pdf(size, `page-${i + 1}.pdf`));

export function reserve(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  hourly: "create" | "increment" | "reset" = "create",
) {
  const db = as(uid);
  const batch = writeBatch(db);
  addReserve(batch, db, ref(uid, uploadId), files, hourly);
  return batch.commit();
}

/** Every chunk of the files, one chunk per batch as the page sends them. */
export async function sendChunks(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
) {
  const db = as(uid);
  for (const slice of planChunks(files)) {
    const batch = writeBatch(db);
    addChunk(
      batch,
      db,
      ref(uid, uploadId),
      slice.id,
      new Uint8Array(slice.end - slice.start),
    );
    await batch.commit();
  }
}

/** A moment the rules accept: a few seconds before the server's time, as the page sets it. */
export const justNow = () => Timestamp.fromMillis(Date.now() - 5_000);

export function commit(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  over: {
    attemptNumber?: number;
    previousUploadId?: string;
    tombstoneAttempts?: number | null;
    termId?: string;
  } = {},
) {
  const db = as(uid);
  const batch = writeBatch(db);
  const attemptNumber = over.attemptNumber ?? 1;
  addCommit(batch, db, ref(uid, uploadId), {
    files,
    studentName: uid,
    classId: CLASS_A,
    termId: over.termId ?? assignment.termId,
    termEndAt,
    assignmentDueDate: assignment.dueDate,
    dueDateTimestamp: due,
    submittedAt: justNow(),
    attemptNumber,
    previousUploadId: over.previousUploadId,
    tombstoneAttempts:
      over.tombstoneAttempts === undefined
        ? attemptNumber === 1
          ? null
          : attemptNumber - 1
        : over.tombstoneAttempts,
  });
  return batch.commit();
}

/** Reserve, send and commit: a whole submission. */
export async function submitFiles(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  hourly: "create" | "increment" = "create",
) {
  await reserve(uid, uploadId, files, hourly);
  await sendChunks(uid, uploadId, files);
  await commit(uid, uploadId, files);
}

/** Removes the student's upload as the page does: its chunks a few at a time, then the record with the counters. */
export async function removeUpload(
  uid: string,
  uploadId: string,
  files: SubmissionFileMeta[],
  freeGate: boolean,
  by = uid,
) {
  const db = as(by);
  const ids = planChunks(files).map((c) => c.id);
  for (let i = 0; i < ids.length; i += 5) {
    const batch = writeBatch(db);
    addChunkDeletes(batch, db, ref(uid, uploadId), ids.slice(i, i + 5));
    await batch.commit();
  }
  const batch = writeBatch(db);
  addUploadRemoval(
    batch,
    db,
    ref(uid, uploadId),
    totalBytesOf(files),
    freeGate,
  );
  return batch.commit();
}
