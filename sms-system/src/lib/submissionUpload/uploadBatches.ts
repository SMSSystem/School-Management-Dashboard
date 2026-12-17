// The documents of a student's submission upload, added to a write batch (SUBMISSION_FILES_SPEC.md sections 4 and 5,
// PR C1). Each builder takes the Firestore client to use, so the rules tests (rules-tests/submissionChunks.rules.test.ts)
// send exactly what the page sends. uploadWrites.ts runs them in order: reserve, chunks, commit, then tidy-up.
// Imports 'firebase/firestore' only, never ./firebase, so it loads in Node.

import {
  Bytes,
  deleteField,
  doc,
  increment,
  serverTimestamp,
  type DocumentData,
  type Firestore,
  type Timestamp,
  type WriteBatch,
} from "firebase/firestore";
import { computeDeleteAt, computeStatus } from "../submissionRetention";
import {
  isLargeSubmission,
  totalBytesOf,
  type SubmissionFileMeta,
} from "./uploadPlan";

/**
 * Where one upload lives: the student's submission in an assignment, and the upload's random id. With groupId
 * (GROUP_WORK_SPEC.md section 5, PR W2a) it is the group's submission instead, and studentId is the member sending it:
 * the hourly gate stays theirs (S39), and the upload record names them as createdBy.
 */
export type UploadRef = {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  uploadId: string;
  groupId?: string;
};

export const submissionPath = (r: Omit<UploadRef, "uploadId">): string =>
  r.groupId
    ? `institutions/${r.institutionId}/assignments/${r.assignmentId}/groupSubmissions/${r.groupId}`
    : `institutions/${r.institutionId}/assignments/${r.assignmentId}/submissions/${r.studentId}`;
/** The record of every attempt, kept for as long as the assignment: one per student, or one per group. */
export const tombstonePath = (r: Omit<UploadRef, "uploadId">): string =>
  r.groupId
    ? `institutions/${r.institutionId}/assignments/${r.assignmentId}/groupSubmissionTombstones/${r.groupId}`
    : `institutions/${r.institutionId}/assignments/${r.assignmentId}/submissionTombstones/${r.studentId}`;
/** The upload record's path, as the counters' lastUploadPath stores it. */
export const uploadPath = (r: UploadRef): string =>
  `${submissionPath(r)}/uploads/${r.uploadId}`;
export const chunkPath = (r: UploadRef, id: string): string =>
  `${uploadPath(r)}/chunks/${id}`;
export const uploadGatePath = (r: Omit<UploadRef, "uploadId">): string =>
  `${submissionPath(r)}/uploadGate/state`;
export const hourlyGatePath = (
  institutionId: string,
  studentId: string,
): string => `institutions/${institutionId}/submissionUploadGates/${studentId}`;
export const schoolCounterPath = (institutionId: string): string =>
  `institutions/${institutionId}/usage/submissionFiles`;
export const TOTAL_COUNTER_PATH = "usage/submissionFiles";
export const APP_CONFIG_PATH = "appConfig/submissionFiles";

/** Both space counters move by this upload's bytes: up when it is made, down when it is removed (section 4.5). */
function addCounterChange(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  delta: number,
): void {
  const change = {
    bytes: increment(delta),
    lastUploadPath: uploadPath(r),
    updatedAt: serverTimestamp(),
  };
  batch.set(doc(db, schoolCounterPath(r.institutionId)), change, {
    merge: true,
  });
  batch.set(doc(db, TOTAL_COUNTER_PATH), change, { merge: true });
}

/**
 * Reserve (section 5, step 2): the pending upload record, the assignment's gate pointing at it (S34), one start on
 * the student's hourly gate (S39, as uploadPlan's hourlyGateStep chose), and its bytes on both counters.
 */
export function addReserve(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  files: readonly SubmissionFileMeta[],
  hourly: "create" | "increment" | "reset",
): void {
  const totalBytes = totalBytesOf(files);
  batch.set(doc(db, uploadPath(r)), {
    status: "pending",
    fileSizes: files.map((file) => file.size),
    totalBytes,
    large: isLargeSubmission(totalBytes),
    createdAt: serverTimestamp(),
    // A group's gate may hold another member's upload: who made it decides who may send its chunks (W2a).
    ...(r.groupId ? { createdBy: r.studentId } : {}),
  });
  batch.set(doc(db, uploadGatePath(r)), { pendingUploadId: r.uploadId });
  const gate = doc(db, hourlyGatePath(r.institutionId, r.studentId));
  if (hourly === "increment") {
    batch.update(gate, {
      startsInWindow: increment(1),
      lastStartAt: serverTimestamp(),
    });
  } else {
    batch.set(gate, {
      windowStart: serverTimestamp(),
      startsInWindow: 1,
      lastStartAt: serverTimestamp(),
    });
  }
  addCounterChange(batch, db, r, totalBytes);
}

/** One chunk of raw bytes (S10). */
export function addChunk(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  id: string,
  bytes: Uint8Array,
): void {
  batch.set(doc(db, chunkPath(r, id)), { data: Bytes.fromUint8Array(bytes) });
}

/**
 * The files' metadata as the submission and its attempt keep it: three lists, one entry per file (section 4.2). The
 * rules check each list whole, which keeps a 12-file commit within Firestore's expression limit.
 */
export function fileLists(files: readonly SubmissionFileMeta[]): {
  fileNames: string[];
  fileTypes: string[];
  fileSizes: number[];
} {
  return {
    fileNames: files.map((file) => file.name),
    fileTypes: files.map((file) => file.mimeType),
    fileSizes: files.map((file) => file.size),
  };
}

/** A group's submission (GROUP_WORK_SPEC.md section 4.4): its members and their parents, frozen at the first commit. */
export type GroupCommit = {
  setId: string;
  groupName: string;
  memberIds: readonly string[];
  parentIds: readonly string[];
};

export type CommitArgs = {
  files: readonly SubmissionFileMeta[];
  studentName: string;
  classId: string;
  termId: string;
  termEndAt: Timestamp;
  assignmentDueDate: string;
  dueDateTimestamp: Timestamp;
  submittedAt: Timestamp;
  attemptNumber: number;
  /** The submission's earlier upload, marked superseded here and removed after the commit. */
  previousUploadId?: string;
  /** The tombstone's attempt count before this one, or null when it has none yet. */
  tombstoneAttempts: number | null;
  /** Set when r.groupId is: the group's details, copied from its group view on the first commit. */
  group?: GroupCommit;
};

/** The fields a submission is made with: a student's own, or a group's with who sent it (GW7, GW8). */
function firstSubmissionFields(r: UploadRef, a: CommitArgs): DocumentData {
  const common = {
    institutionId: r.institutionId,
    assignmentId: r.assignmentId,
    classId: a.classId,
    assignmentDueDate: a.assignmentDueDate,
  };
  if (!r.groupId || !a.group) {
    return { ...common, studentId: r.studentId, studentName: a.studentName };
  }
  return {
    ...common,
    setId: a.group.setId,
    groupId: r.groupId,
    groupName: a.group.groupName,
    memberIds: [...a.group.memberIds],
    parentIds: [...a.group.parentIds],
  };
}

/**
 * Commit (section 5, step 4): the upload committed, the submission pointing at it (the old inline fields removed),
 * the attempt with metadata only (S3), the tombstone, the gate freed, and the previous upload superseded.
 */
export function addCommit(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  a: CommitArgs,
): void {
  const lists = fileLists(a.files);
  const totalBytes = totalBytesOf(a.files);
  const deleteAt = computeDeleteAt(a.dueDateTimestamp, a.submittedAt);
  const current = {
    currentAttemptNumber: a.attemptNumber,
    uploadId: r.uploadId,
    ...lists,
    totalBytes,
    large: isLargeSubmission(totalBytes),
    termId: a.termId,
    filesDeleteAt: a.termEndAt,
    filesRemoved: false,
    submittedAt: a.submittedAt,
    status: computeStatus(a.dueDateTimestamp, a.submittedAt),
    deleteAt,
    // Each commit of a group's work says which member sent it (GW7).
    ...(r.groupId ? { submittedBy: r.studentId } : {}),
  };
  const submission = doc(db, submissionPath(r));

  batch.update(doc(db, uploadPath(r)), { status: "committed" });
  if (a.attemptNumber === 1) {
    batch.set(submission, { ...firstSubmissionFields(r, a), ...current });
  } else if (r.groupId) {
    // A group's submission never had the inline fields of builds before v2.96.0.
    batch.update(submission, current);
  } else {
    batch.update(submission, {
      ...current,
      fileDataUrl: deleteField(),
      fileName: deleteField(),
      mimeType: deleteField(),
      fileSize: deleteField(),
    });
  }
  batch.set(doc(db, `${submissionPath(r)}/attempts/${a.attemptNumber}`), {
    attemptNumber: a.attemptNumber,
    ...lists,
    totalBytes,
    submittedAt: a.submittedAt,
    assignmentDueDate: a.assignmentDueDate,
    deleteAt,
    ...(r.groupId ? { submittedBy: r.studentId } : {}),
  });
  const tombstone = doc(db, tombstonePath(r));
  if (a.tombstoneAttempts === null) {
    batch.set(tombstone, {
      ...(r.groupId ? { groupId: r.groupId } : { studentId: r.studentId }),
      firstSubmittedAt: a.submittedAt,
      lastSubmittedAt: a.submittedAt,
      attemptCount: 1,
      wasGraded: false,
    });
  } else {
    batch.update(tombstone, {
      lastSubmittedAt: a.submittedAt,
      attemptCount: a.tombstoneAttempts + 1,
    });
  }
  batch.set(doc(db, uploadGatePath(r)), { pendingUploadId: null });
  if (a.previousUploadId && a.previousUploadId !== r.uploadId) {
    batch.update(doc(db, uploadPath({ ...r, uploadId: a.previousUploadId })), {
      status: "superseded",
    });
  }
}

/** Chunks removed per batch: each delete reads the upload record, so a batch stays within 20 rule calls. */
export const DELETES_PER_BATCH = 5;

/** Some of an upload's chunks removed, before its record (section 5, steps 5 and 6). */
export function addChunkDeletes(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  ids: readonly string[],
): void {
  for (const id of ids) batch.delete(doc(db, chunkPath(r, id)));
}

/**
 * The upload record removed, once its chunks are gone, with its bytes taken off both counters. A pending upload
 * also frees the assignment's gate.
 */
export function addUploadRemoval(
  batch: WriteBatch,
  db: Firestore,
  r: UploadRef,
  totalBytes: number,
  freeGate: boolean,
): void {
  batch.delete(doc(db, uploadPath(r)));
  addCounterChange(batch, db, r, -totalBytes);
  if (freeGate)
    batch.set(doc(db, uploadGatePath(r)), { pendingUploadId: null });
}
