// Removing one submission upload with the Admin SDK, shared by prune-orphan-submissions.mjs and
// sweep-submission-files.mjs. It works as the app removes one (SUBMISSION_FILES_SPEC.md section 8): the chunks first,
// a few hundred per batch, then the upload record in a batch of its own that takes its bytes off both space counters.
// One upload per counter batch, as section 4.5 asks.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { requireKeyPath } from "./adminCli.mjs";

const CHUNKS_PER_BATCH = 400;

/** Firestore through the service-account key from --key or GOOGLE_APPLICATION_CREDENTIALS (exits if there is none). */
export function openAdminFirestore(keyPathOption) {
  const keyPath = requireKeyPath(keyPathOption);
  return getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );
}

/** The school ids a run covers: the one from --institution, or every school. Prints the scope. */
export async function schoolsInScope(db, institution) {
  console.log(
    `Scope: ${institution ? `institution ${institution} only` : "all institutions"}`,
  );
  return institution
    ? [institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);
}

/**
 * Deletes `upload` ({ ref, totalBytes }) and its chunks, with its bytes off the school's and the global counter.
 * `alsoInBatch(batch)` may add writes to the record's batch, such as marking the submission's files removed or
 * freeing its upload gate, so they land together. Returns false, changing no counter, when the record was already
 * gone: a student's tidy-up or a teacher's page-open clean-up removed it first. The Admin SDK would otherwise delete
 * the missing record without complaint and take its bytes off a second time.
 */
export async function removeUpload(db, institutionId, upload, alsoInBatch) {
  const chunks = await upload.ref.collection("chunks").listDocuments();
  for (let i = 0; i < chunks.length; i += CHUNKS_PER_BATCH) {
    const batch = db.batch();
    for (const chunk of chunks.slice(i, i + CHUNKS_PER_BATCH))
      batch.delete(chunk);
    await batch.commit();
  }
  const change = {
    bytes: FieldValue.increment(-upload.totalBytes),
    lastUploadPath: upload.ref.path,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const batch = db.batch();
  batch.delete(upload.ref, { exists: true });
  batch.set(
    db.doc(`institutions/${institutionId}/usage/submissionFiles`),
    change,
    { merge: true },
  );
  batch.set(db.doc("usage/submissionFiles"), change, { merge: true });
  alsoInBatch?.(batch);
  try {
    await batch.commit();
  } catch (err) {
    // NOT_FOUND (5) or FAILED_PRECONDITION (9): the record went before this batch, so nothing was written.
    if (err?.code === 5 || err?.code === 9) return false;
    throw err;
  }
  return true;
}
