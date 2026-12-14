// The work of rebuild-submission-file-usage.mjs, apart from its flags and printing, so the emulator test
// (rules-tests/submissionSweep.rules.test.ts) can run it (SUBMISSION_FILES_SPEC.md sections 4.5 and 8; PR E3).
import { FieldValue } from "firebase-admin/firestore";
import { counterChanges, sumUploads } from "./rebuildSubmissionUsageLogic.mjs";
import { institutionOfPath } from "./sweepSubmissionFilesLogic.mjs";

const counterRef = (db, id) =>
  db.doc(
    id === "*"
      ? "usage/submissionFiles"
      : `institutions/${id}/usage/submissionFiles`,
  );
const stampOf = (snap) => snap.get("updatedAt")?.toMillis?.() ?? null;

/** Every submission space counter: the bytes by school id ("*" for the global one), and each one's updatedAt. */
async function readCounters(db) {
  const snap = await db.collectionGroup("usage").get();
  const bytes = new Map();
  const stamps = new Map();
  for (const d of snap.docs) {
    if (d.id !== "submissionFiles") continue;
    const id =
      d.ref.path === "usage/submissionFiles"
        ? "*"
        : institutionOfPath(d.ref.path);
    if (!id) continue;
    bytes.set(id, Number(d.get("bytes") ?? 0));
    stamps.set(id, stampOf(d));
  }
  return { bytes, stamps };
}

/** Sets the counters that are off, in one transaction that stops if any counter moved since it was first read. */
async function setCounters(db, rows, off, stamps) {
  await db.runTransaction(async (tx) => {
    const snaps = await tx.getAll(...rows.map((r) => counterRef(db, r.id)));
    const moved = rows.filter(
      (r, i) => stampOf(snaps[i]) !== (stamps.get(r.id) ?? null),
    );
    if (moved.length > 0)
      throw new Error(
        `Uploads changed while counting (${moved.map((r) => r.id).join(", ")}): nothing was written. Run again.`,
      );
    for (const r of off)
      tx.set(
        counterRef(db, r.id),
        {
          bytes: r.after,
          lastUploadPath: "rebuild",
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
  });
}

/**
 * Compares every counter with the sum of its upload records, and with `live` sets those that are off. Returns the
 * number of upload records counted and one row per counter ({ id, before, after, diff }, "*" for the global one).
 */
export async function runRebuild(db, { live }) {
  const counters = await readCounters(db);
  const uploads = await db
    .collectionGroup("uploads")
    .select("totalBytes")
    .get();
  const sums = sumUploads(
    uploads.docs.map((d) => ({
      path: d.ref.path,
      totalBytes: Number(d.get("totalBytes") ?? 0),
    })),
  );
  const rows = counterChanges(counters.bytes, sums);
  const off = rows.filter((r) => r.diff !== 0);
  if (live && off.length > 0) await setCounters(db, rows, off, counters.stamps);
  return { uploads: uploads.size, rows };
}
