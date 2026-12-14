#!/usr/bin/env node
/**
 * Recalculates the submission space counters from the upload records (SUBMISSION_FILES_SPEC.md sections 4.5 and 8;
 * PR E3). Each school's counter (institutions/{id}/usage/submissionFiles) should equal the sum of totalBytes over its
 * upload records, whatever their status, and the global one (usage/submissionFiles) the sum over every school. This
 * prints each counter against that sum, and with --live sets the ones that are off.
 *
 * Run it when a meter looks wrong, not on a schedule: the app keeps the counters in step on its own.
 *
 * DRY RUN BY DEFAULT: nothing changes unless you pass --live. With --live, one transaction reads the counters again and
 * stops if any changed while the uploads were being counted (a student uploading, or files being removed), so a
 * count that is already stale is never written. Run it again when that happens. Every run writes a log to scripts/logs/
 * (gitignored) with ids and byte counts only.
 *
 * Reads: every counter, plus one per upload record, reading only its size (no file is downloaded). Writes: one per
 * counter that is off.
 *
 * Usage:
 *   node scripts/rebuild-submission-file-usage.mjs --key=<path> [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { FieldValue } from "firebase-admin/firestore";
import { openAdminFirestore } from "./submissionUploadAdmin.mjs";
import {
  counterChanges,
  parseRebuildArgs,
  sumUploads,
} from "./rebuildSubmissionUsageLogic.mjs";
import { institutionOfPath } from "./sweepSubmissionFilesLogic.mjs";
import { formatBytes } from "./rubricFileReportLogic.mjs";
import { usageExit, optsOrExit, writeRunLog } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/rebuild-submission-file-usage.mjs --key=<path> [--live]

  --key=<path>  Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --live        Set the counters that are off. Omit for a dry run (the default).
`);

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

async function main() {
  const opts = optsOrExit(
    parseRebuildArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const db = openAdminFirestore(opts.keyPath);
  console.log(
    `Mode: ${opts.live ? "LIVE: counters that are off will be set" : "dry run (nothing changes)"}.`,
  );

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

  console.log(`${uploads.size} upload record(s) counted.`);
  for (const r of rows)
    console.log(
      `  ${r.id === "*" ? "all schools" : r.id}: counter ${formatBytes(r.before)}, uploads ${formatBytes(r.after)}` +
        (r.diff === 0 ? ", in step" : `, off by ${r.diff} byte(s)`),
    );
  const off = rows.filter((r) => r.diff !== 0);

  if (opts.live && off.length > 0)
    await setCounters(db, rows, off, counters.stamps);

  console.log("");
  console.log(
    off.length === 0
      ? "Every counter matches its uploads."
      : `${off.length} counter(s) off${opts.live ? ", now set." : ". Add --live to set them."}`,
  );
  writeRunLog("rebuild-submission-file-usage", opts.live, {
    uploads: uploads.size,
    counters: rows,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
