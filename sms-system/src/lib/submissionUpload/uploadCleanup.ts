// Removing a student's submission files when their assignment is deleted (SUBMISSION_FILES_SPEC.md section 8, PR C2):
// every upload under the submission, pending, committed or superseded, then the assignment's upload gate. Run by an
// administrator before the submission itself goes (src/lib/assignmentDelete.ts). The database is passed in, so the
// rules tests run exactly these batches.

import {
  collection,
  doc,
  getDocs,
  writeBatch,
  type Firestore,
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
  // The gate is deleted below rather than freed.
  addUploadRemoval(batch, db, r, totalBytes, false);
  await batch.commit();
}

/** Every upload of one student's submission, then the assignment's upload gate for that student. */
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
