import {
  collection,
  doc,
  serverTimestamp,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";

// One way to write a student's result (GROUP_WORK_SPEC.md section 14, PR W3a): the result found is updated, or a
// new one is made. It was written out in the Gradebook's save and in grading a submission; group grading writes one
// result per member (GW12) with it too. The lookup is findColumnResult (gradebookLogic.ts), which needs no database.

/** Queues the result's write: an update of the one found, or a new result with its creation time. */
export function upsertResult(
  batch: WriteBatch,
  db: Firestore,
  institutionId: string,
  existingId: string | null | undefined,
  fields: Record<string, unknown>,
): void {
  // As institutionCollection does: never a path under the super admin's "*" or an empty id.
  if (!institutionId || institutionId === "*")
    throw new Error(`upsertResult: invalid institutionId "${institutionId}"`);
  const results = `institutions/${institutionId}/results`;
  if (existingId) {
    batch.update(doc(db, results, existingId), fields);
    return;
  }
  batch.set(doc(collection(db, results)), {
    ...fields,
    createdAt: serverTimestamp(),
  });
}
