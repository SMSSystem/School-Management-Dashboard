// Removing a student's submission files (SUBMISSION_FILES_SPEC.md section 8). When their assignment is deleted (PR C2):
// every upload under the submission, pending, committed or superseded, then the assignment's upload gate, run by an
// administrator before the submission itself goes (src/lib/assignmentDelete.ts). When their removal date has passed
// (PR E1): the current upload, with the submission marked filesRemoved, run by staff as the assignment page opens.
// The database is passed in, so the rules tests run exactly these batches.

import {
  collection,
  doc,
  getDocs,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";
import {
  addChunkDeletes,
  addUploadRemoval,
  DELETES_PER_BATCH,
  submissionPath,
  uploadGatePath,
  type UploadRef,
} from "./uploadBatches";
import { planChunks } from "./uploadPlan";
import type { DueRemoval } from "./fileRemoval";

type SubmissionRef = Omit<UploadRef, "uploadId">;

/**
 * Removes one upload: its chunks a few per batch, then its record with its bytes off both counters. One upload per
 * counter batch, because each counter write names the one upload it changes for (lastUploadPath). Chunks a pending
 * upload never sent are deleted anyway; deleting a missing document is allowed.
 */
async function removeOneUpload(
  db: Firestore,
  r: UploadRef,
  fileSizes: readonly number[],
  totalBytes: number,
  alsoInLastBatch?: (batch: WriteBatch) => void,
): Promise<void> {
  const ids = planChunks(fileSizes.map((size) => ({ size }))).map(
    (chunk) => chunk.id,
  );
  for (let i = 0; i < ids.length; i += DELETES_PER_BATCH) {
    const batch = writeBatch(db);
    addChunkDeletes(batch, db, r, ids.slice(i, i + DELETES_PER_BATCH));
    await batch.commit();
  }
  const batch = writeBatch(db);
  // The gate is deleted below, or left alone for files past their date, rather than freed.
  addUploadRemoval(batch, db, r, totalBytes, false);
  alsoInLastBatch?.(batch);
  await batch.commit();
}

/**
 * Removes the files of each submission past its removal date (PR E1), one at a time: the chunks, then the upload record
 * with its bytes off both counters and the submission marked filesRemoved, in one batch. Never throws: a removal that
 * fails is left for the next time the page opens, or for the sweep script. Returns how many were removed.
 */
export async function removeDueFiles(
  db: Firestore,
  base: Omit<SubmissionRef, "studentId">,
  due: readonly DueRemoval[],
): Promise<number> {
  let removed = 0;
  for (const d of due) {
    const r = {
      ...base,
      studentId: d.studentId,
      uploadId: d.uploadId,
      ...(d.groupId ? { groupId: d.groupId } : {}),
    };
    try {
      await removeOneUpload(db, r, d.fileSizes, d.totalBytes, (batch) =>
        batch.update(doc(db, submissionPath(r)), { filesRemoved: true }),
      );
      removed += 1;
    } catch {
      // Left for the next page open or the sweep.
    }
  }
  return removed;
}

/** Every upload of one student's (or, with groupId, one group's) submission, then its upload gate. */
export async function removeSubmissionUploads(
  db: Firestore,
  base: SubmissionRef,
): Promise<void> {
  const uploads = await getDocs(
    collection(db, `${submissionPath(base)}/uploads`),
  );
  for (const upload of uploads.docs) {
    const data = upload.data();
    await removeOneUpload(
      db,
      { ...base, uploadId: upload.id },
      (data.fileSizes as number[] | undefined) ?? [],
      Number(data.totalBytes ?? 0),
    );
  }
  const gate = writeBatch(db);
  gate.delete(doc(db, uploadGatePath(base)));
  await gate.commit();
}
