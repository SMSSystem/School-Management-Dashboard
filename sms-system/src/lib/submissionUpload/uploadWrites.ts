// A student's submission, sent as an upload of chunks (SUBMISSION_FILES_SPEC.md section 5, PR C1): prepare, reserve,
// send the chunks, commit, then remove the previous upload. Cancel or a failure removes the unfinished upload, so
// the student keeps their previous submission. Replaces the inline write of src/lib/submissions.ts.

import {
  collection,
  doc,
  getDoc,
  Timestamp,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { db } from "../firebase";
import { BLOB_UPLOAD_TIMEOUT_MS, withTimeout } from "../blobStoreLogic";
import {
  DocumentValidationError,
  HEIC_MESSAGE,
  isHeicPhoto,
  sniffDocumentType,
} from "../documentUpload";
import { errorCode } from "../reportError";
import {
  submitBlockedReason,
  submitErrorMessage,
  submittedAtMs,
} from "../submissionChecks";
import {
  addChunk,
  addChunkDeletes,
  addCommit,
  addReserve,
  addUploadRemoval,
  APP_CONFIG_PATH,
  DELETES_PER_BATCH,
  hourlyGatePath,
  schoolCounterPath,
  submissionPath,
  tombstonePath,
  TOTAL_COUNTER_PATH,
  uploadGatePath,
  uploadPath,
  type GroupCommit,
  type UploadRef,
} from "./uploadBatches";
import {
  cleanFileName,
  filesProblem,
  GROUP_UPLOADING_MESSAGE,
  groupUpdatedMessage,
  hourlyGateStep,
  otherMemberUploading,
  planChunks,
  spaceProblem,
  totalBytesOf,
  TOO_MANY_UPLOADS_MESSAGE,
  UPLOAD_CANCELLED_MESSAGE,
  UPLOAD_FAILED_MESSAGE,
  wrongTypeMessage,
  type SubmissionFileMeta,
} from "./uploadPlan";

export class UploadCancelledError extends Error {
  constructor() {
    super(UPLOAD_CANCELLED_MESSAGE);
  }
}

export type UploadProgress = { sentBytes: number; totalBytes: number };

export type SubmitAssignmentWorkParams = {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  classId: string;
  termId: string;
  termEndAt?: Timestamp; // AssignmentDocument.termEndAt: the files are kept until then (S9)
  assignmentDueDate: string; // AssignmentDocument.dueDate, denormalized onto the submission/attempt
  dueDateTimestamp: Timestamp; // AssignmentDocument.dueDateTimestamp
  submissionsCloseAt?: Timestamp; // AssignmentDocument.submissionsCloseAt: no submissions after it (S14)
  files: File[];
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
  /**
   * A group's work (GROUP_WORK_SPEC.md section 5, PR W2a): studentId is the member sending it. The group's members,
   * parents and name come from its group view; memberNames (uid to name, from the view too) names who updated it.
   */
  group?: GroupCommit & { groupId: string; memberNames: Record<string, string> };
};

/** Each chunk batch is tried this many times (blobStore.ts's MAX_PUT_ATTEMPTS), each within BLOB_UPLOAD_TIMEOUT_MS. */
const SEND_ATTEMPTS = 3;
const SNIFF_BYTES = 16;
/** The reads before an upload (the submission, gates, counters, server time). Offline, get() waits for a connection. */
const PREPARE_TIMEOUT_MS = 30_000;

/**
 * Settles with the promise, or rejects as soon as Cancel is pressed. The work goes on in the background (a batch
 * already handed to Firestore can't be taken back), but the student isn't kept waiting for it (section 11.2).
 */
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new UploadCancelledError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new UploadCancelledError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** The removal of the last cancelled or failed upload, which runs on after the student is told; the next upload waits for it. */
let removalInFlight: Promise<unknown> = Promise.resolve();

type ReadyFile = SubmissionFileMeta & { bytes: Uint8Array };

/** Reads each file, checks its type from its first bytes, and cleans its name (section 12). */
async function readFiles(files: File[]): Promise<ReadyFile[]> {
  const problem = filesProblem(files);
  if (problem) throw new DocumentValidationError(problem);
  return Promise.all(
    files.map(async (file) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mimeType = sniffDocumentType(
        bytes.slice(0, SNIFF_BYTES),
        file.type,
        file.name,
      );
      if (!mimeType) {
        throw new DocumentValidationError(
          isHeicPhoto(bytes) ? HEIC_MESSAGE : wrongTypeMessage(file.name),
        );
      }
      return {
        name: cleanFileName(file.name, mimeType),
        mimeType,
        size: bytes.length,
        bytes,
      };
    }),
  );
}

const read = (path: string) =>
  getDoc(doc(db, path)).then((snap) => (snap.exists() ? snap.data() : null));
const msOf = (value: unknown): number | undefined =>
  value instanceof Timestamp ? value.toMillis() : undefined;

/** Commits a batch, retrying a failure that is not a refusal; Cancel stops the wait at once (the commit itself is never cancellable). */
async function send(
  build: (batch: ReturnType<typeof writeBatch>) => void,
  signal?: AbortSignal,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted) throw new UploadCancelledError();
    const batch = writeBatch(db);
    build(batch);
    try {
      await abortable(
        withTimeout(batch.commit(), BLOB_UPLOAD_TIMEOUT_MS),
        signal,
      );
      return;
    } catch (error) {
      if (
        error instanceof UploadCancelledError ||
        attempt >= SEND_ATTEMPTS ||
        errorCode(error) === "permission-denied"
      )
        throw error;
    }
  }
}

/**
 * Removes an upload: its chunks a few at a time, then its record with its bytes off both counters (section 5, steps
 * 5 and 6). Best effort: what is left is removed by the next upload of this student or the clean-up (PR E).
 */
async function removeUpload(
  r: UploadRef,
  sizes: readonly number[],
  freeGate: boolean,
): Promise<boolean> {
  try {
    const ids = planChunks(sizes.map((size) => ({ size }))).map(
      (chunk) => chunk.id,
    );
    for (let i = 0; i < ids.length; i += DELETES_PER_BATCH) {
      await send((batch) =>
        addChunkDeletes(batch, db, r, ids.slice(i, i + DELETES_PER_BATCH)),
      );
    }
    await send((batch) =>
      addUploadRemoval(
        batch,
        db,
        r,
        totalBytesOf(sizes.map((size) => ({ size }))),
        freeGate,
      ),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * An unfinished upload of this student on this assignment (a closed tab, a lost signal) is removed first (step 1). In
 * a group, another member's upload of the last hour is left alone: they may still be sending it.
 */
async function clearAbandonedUpload(
  base: Omit<UploadRef, "uploadId">,
  gate: DocumentData | null,
  nowMs: number,
): Promise<void> {
  const pendingId = gate?.pendingUploadId as string | null | undefined;
  if (!pendingId) return;
  const r = { ...base, uploadId: pendingId };
  const upload = await read(uploadPath(r));
  if (
    base.groupId &&
    upload &&
    otherMemberUploading(
      { ...upload, createdAtMs: msOf(upload.createdAt) },
      base.studentId,
      nowMs,
    )
  ) {
    throw new DocumentValidationError(GROUP_UPLOADING_MESSAGE);
  }
  if (upload?.status === "pending") {
    if (await removeUpload(r, upload.fileSizes as number[], true)) return;
    throw new DocumentValidationError(UPLOAD_FAILED_MESSAGE);
  }
  await send((batch) =>
    batch.set(doc(db, uploadGatePath(r)), { pendingUploadId: null }),
  );
}

type Base = Omit<UploadRef, "uploadId">;

/** What the checks before an upload read: the student's submission and tombstone, the gates and the server offset. */
type Prepared = {
  submission: DocumentData | null;
  tombstone: DocumentData | null;
  gate: DocumentData | null;
  step: Exclude<ReturnType<typeof hourlyGateStep>, "full">;
  offset: number | null;
};

const spaceOf = (
  school: DocumentData | null,
  total: DocumentData | null,
  config: DocumentData | null,
) => ({
  school: Number(school?.bytes ?? 0),
  total: Number(total?.bytes ?? 0),
  paused: config?.largePaused === true,
});

const hourlyGateOf = (hourly: DocumentData | null) =>
  hourly
    ? {
        windowStartMs: msOf(hourly.windowStart) ?? 0,
        startsInWindow: Number(hourly.startsInWindow ?? 0),
      }
    : null;

/** Reads what the upload needs and refuses early with a plain message; the rules decide (section 5, step 1). */
async function prepare(
  p: SubmitAssignmentWorkParams,
  base: Base,
  totalBytes: number,
): Promise<Prepared> {
  const { fetchServerOffset } = await import("../examAttemptSession");
  const [submission, tombstone, gate, hourly, school, total, config, offset] =
    await Promise.all([
      read(submissionPath(base)),
      read(tombstonePath(base)),
      read(uploadGatePath(base)),
      read(hourlyGatePath(p.institutionId, p.studentId)),
      read(schoolCounterPath(p.institutionId)),
      read(TOTAL_COUNTER_PATH),
      read(APP_CONFIG_PATH),
      fetchServerOffset(),
    ]);
  const nowMs = Date.now() + (offset ?? 0);
  const blocked = submitBlockedReason({
    status: submission?.status as string | undefined,
    attempts: submission?.currentAttemptNumber as number | undefined,
    closeAtMs: p.submissionsCloseAt?.toMillis(),
    nowMs,
  });
  if (blocked) throw new DocumentValidationError(blocked);
  if (!p.termEndAt) {
    throw new DocumentValidationError(
      "This assignment is missing its term dates. Ask your teacher to save it again.",
    );
  }
  const noSpace = spaceProblem(spaceOf(school, total, config), totalBytes);
  if (noSpace) throw new DocumentValidationError(noSpace);
  const step = hourlyGateStep(hourlyGateOf(hourly), nowMs);
  if (step === "full")
    throw new DocumentValidationError(TOO_MANY_UPLOADS_MESSAGE);
  return { submission, tombstone, gate, step, offset };
}

/** Sends every chunk, one batch each, reporting progress; Cancel is checked before each batch. */
async function sendChunks(
  r: UploadRef,
  files: ReadyFile[],
  p: SubmitAssignmentWorkParams,
): Promise<void> {
  const totalBytes = totalBytesOf(files);
  let sentBytes = 0;
  // The reserve has landed: the bar leaves "Preparing" now, not after the first chunk (which can take minutes offline).
  p.onProgress?.({ sentBytes, totalBytes });
  for (const chunk of planChunks(files)) {
    const bytes = files[chunk.fileIndex].bytes.subarray(chunk.start, chunk.end);
    await send((batch) => addChunk(batch, db, r, chunk.id, bytes), p.signal);
    sentBytes += bytes.length;
    p.onProgress?.({ sentBytes, totalBytes });
  }
  if (p.signal?.aborted) throw new UploadCancelledError();
}

/** Commits the upload with the submission, attempt and tombstone, then removes the previous upload (section 5). */
async function commitAndTidy(
  base: Base,
  r: UploadRef,
  meta: SubmissionFileMeta[],
  p: SubmitAssignmentWorkParams,
  { submission, tombstone, offset }: Prepared,
): Promise<void> {
  // Files past their removal date have no upload left (PR E1): there is nothing to mark superseded or remove.
  const previousUploadId = submission?.filesRemoved
    ? undefined
    : (submission?.uploadId as string | undefined);
  await send((batch) =>
    addCommit(batch, db, r, {
      files: meta,
      studentName: p.studentName,
      classId: p.classId,
      termId: p.termId,
      termEndAt: p.termEndAt as Timestamp,
      assignmentDueDate: p.assignmentDueDate,
      dueDateTimestamp: p.dueDateTimestamp,
      submittedAt: Timestamp.fromMillis(submittedAtMs(Date.now(), offset)),
      attemptNumber: Number(submission?.currentAttemptNumber ?? 0) + 1,
      previousUploadId,
      tombstoneAttempts: tombstone ? Number(tombstone.attemptCount ?? 0) : null,
      group: p.group,
    }),
  );
  if (previousUploadId && previousUploadId !== r.uploadId) {
    await removeUpload(
      { ...base, uploadId: previousUploadId },
      submission?.fileSizes as number[],
      false,
    );
  }
}

/**
 * Removes an unfinished upload after the student is told, behind any removal still running, so a second failure
 * can't leave an earlier one unfinished. The next upload waits for the queue.
 */
function queueRemoval(r: UploadRef, meta: SubmissionFileMeta[]): void {
  const sizes = meta.map((file) => file.size);
  removalInFlight = removalInFlight.then(() => removeUpload(r, sizes, true));
}

/** An error from the reads or the reserve as the student sees it: a refusal in plain words, anything else retryable. */
function startError(error: unknown): unknown {
  if (
    error instanceof UploadCancelledError ||
    error instanceof DocumentValidationError
  )
    return error;
  return new DocumentValidationError(
    errorCode(error) === "permission-denied"
      ? submitErrorMessage(error)
      : UPLOAD_FAILED_MESSAGE,
  );
}

/** Everything before the first chunk: the previous removal, the reads and checks, an abandoned upload, the reserve. */
async function start(
  p: SubmitAssignmentWorkParams,
  base: Base,
  r: UploadRef,
  files: ReadyFile[],
  meta: SubmissionFileMeta[],
): Promise<Prepared> {
  let reserveSent = false;
  try {
    await abortable(
      withTimeout(removalInFlight, PREPARE_TIMEOUT_MS).catch(() => undefined),
      p.signal,
    );
    const prepared = await abortable(
      withTimeout(prepare(p, base, totalBytesOf(files)), PREPARE_TIMEOUT_MS),
      p.signal,
    );
    await abortable(
      clearAbandonedUpload(
        base,
        prepared.gate,
        Date.now() + (prepared.offset ?? 0),
      ),
      p.signal,
    );
    reserveSent = true;
    // Cancel stops the wait, not the batch: a reserve that lands anyway is removed below, or by the next upload
    // through the gate.
    await send(
      (batch) => addReserve(batch, db, r, meta, prepared.step),
      p.signal,
    );
    return prepared;
  } catch (error) {
    // A refused reserve never lands; a cancelled or timed-out one may, so it is removed in the background.
    if (reserveSent && errorCode(error) !== "permission-denied")
      queueRemoval(r, meta);
    throw startError(error);
  }
}

/**
 * A group's commit refused because another member's landed first (the attempt number moved on since the reads): says
 * who, so the student checks the work before sending theirs. Null for any other refusal.
 */
async function groupRaceMessage(
  p: SubmitAssignmentWorkParams,
  base: Base,
  prepared: Prepared,
): Promise<string | null> {
  if (!p.group) return null;
  const now = await read(submissionPath(base)).catch(() => null);
  const before = Number(prepared.submission?.currentAttemptNumber ?? 0);
  if (!now || Number(now.currentAttemptNumber ?? 0) <= before) return null;
  const by = String(now.submittedBy ?? "");
  return groupUpdatedMessage(p.group.memberNames[by] ?? "another member");
}

/** Hands in a student's work, or (with p.group) their group's (PR W2a). */
export async function submitAssignmentWork(
  p: SubmitAssignmentWorkParams,
): Promise<void> {
  const files = await readFiles(p.files);
  const base: Base = {
    institutionId: p.institutionId,
    assignmentId: p.assignmentId,
    studentId: p.studentId,
    ...(p.group ? { groupId: p.group.groupId } : {}),
  };
  const r: UploadRef = {
    ...base,
    uploadId: doc(collection(db, `${submissionPath(base)}/uploads`)).id,
  };
  const meta = files.map(({ name, mimeType, size }) => ({
    name,
    mimeType,
    size,
  }));
  const prepared = await start(p, base, r, files, meta);

  try {
    await sendChunks(r, files, p);
    // The commit is never cancelled: once it is sent, the work may be submitted, and the page shows what landed.
    await commitAndTidy(base, r, meta, p, prepared);
  } catch (error) {
    // The student is told at once; the removal runs on, and the next upload waits for it (offline it can take minutes).
    queueRemoval(r, meta);
    if (error instanceof UploadCancelledError) throw error;
    const refused = errorCode(error) === "permission-denied";
    const race = refused ? await groupRaceMessage(p, base, prepared) : null;
    throw new DocumentValidationError(
      race ?? (refused ? submitErrorMessage(error) : UPLOAD_FAILED_MESSAGE),
    );
  }
}
