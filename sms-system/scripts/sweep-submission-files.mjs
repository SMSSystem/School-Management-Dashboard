#!/usr/bin/env node
/**
 * The monthly sweep of students' submission files and records (SUBMISSION_FILES_SPEC.md section 8, S9 and S41; PR E3).
 * It does what the app leaves, in four steps:
 *
 *   1. Files past their removal date (filesDeleteAt) in every school, as the admins' Free space now does, without its
 *      50 cap: each upload's chunks, then its record, with filesRemoved set and the bytes off both space counters.
 *   2. Superseded uploads, and pending ones abandoned for more than 24 hours, which the page-open clean-up leaves.
 *   3. Records past their 182-day deleteAt (S41): a submission past it goes whole, with its attempts, uploads and
 *      chunks (bytes off the counters), upload gate and tombstone. Older attempts of a submission handed in again later
 *      go alone. Firestore TTL is off and must stay off: it would leave the uploads, chunks and counted bytes behind.
 *   4. Students' hourly upload gates unused for 182 days. The app makes a new one on the next upload.
 *
 * It replaces trim-old-submission-attachments.mjs, which stripped inline files: the conversion removed the last of
 * them on 2026-12-13.
 *
 * DRY RUN BY DEFAULT: nothing changes unless you pass --live. The grades in `results` are never touched. Every run
 * writes a log to scripts/logs/ (gitignored) with ids and counts, no names or files.
 *
 * Reads: per school, one query for due files and one for unused gates (one read each when empty); one collection-group
 * query for stale uploads (the uploads.status index) and one for old attempts (the attempts.deleteAt index); then only
 * what it removes. Deletes: about 18 per removed 15 MB submission. Run it monthly.
 *
 * Usage:
 *   node scripts/sweep-submission-files.mjs --key=<path> [--institution=<id>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { Timestamp } from "firebase-admin/firestore";
import { parseOrphanArgs } from "./pruneOrphanSubmissionsLogic.mjs";
import {
  GATE_UNUSED_MS,
  describeSweep,
  emptySweepTotals,
  institutionOfPath,
  isStaleUpload,
  planOldRecords,
} from "./sweepSubmissionFilesLogic.mjs";
import {
  openAdminFirestore,
  removeUpload,
  schoolsInScope,
} from "./submissionUploadAdmin.mjs";
import { usageExit, optsOrExit, writeRunLog } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/sweep-submission-files.mjs --key=<path> [--institution=<id>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --live              Actually remove. Omit for a dry run (the default).
`);

const PAGE = 200;
const DELETES_PER_BATCH = 400;
const ms = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : NaN);

async function deleteAll(db, refs) {
  for (let i = 0; i < refs.length; i += DELETES_PER_BATCH) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + DELETES_PER_BATCH)) batch.delete(ref);
    await batch.commit();
  }
}

/** Step 1, one submission: its upload and chunks go, with filesRemoved set in the record's batch. */
async function sweepOneDue(db, institutionId, sub, live, t, log) {
  const uploadId = sub.get("uploadId");
  const upload = uploadId
    ? await sub.ref.collection("uploads").doc(uploadId).get()
    : null;
  const totalBytes = Number(upload?.get("totalBytes") ?? 0);
  t.dueSubmissions += 1;
  t.dueBytes += totalBytes;
  log.push({ step: "due", path: sub.ref.path, bytes: totalBytes });
  if (!live) return;
  const mark = (batch) => batch.update(sub.ref, { filesRemoved: true });
  if (upload?.exists)
    await removeUpload(
      db,
      institutionId,
      { ref: upload.ref, totalBytes },
      mark,
    );
  else await sub.ref.update({ filesRemoved: true });
}

/** Step 1: one school's submissions whose files are past their date, paged, as Free space now finds them. */
async function sweepDueFiles(db, institutionId, now, live, t, log) {
  let last = null;
  for (;;) {
    let q = db
      .collectionGroup("submissions")
      .where("institutionId", "==", institutionId)
      .where("filesRemoved", "==", false)
      .where("filesDeleteAt", "<=", now)
      .select("uploadId", "filesDeleteAt")
      .limit(PAGE);
    // Always after the last one seen, so a submission whose removal failed is not met again in a loop.
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    for (const sub of snap.docs)
      await sweepOneDue(db, institutionId, sub, live, t, log);
    if (snap.size < PAGE) return;
    last = snap.docs[snap.docs.length - 1];
  }
}

/** Step 2: superseded uploads and pending ones past 24 hours, with the assignment's gate freed when it names one. */
async function sweepStaleUploads(db, only, nowMs, live, t, log) {
  const snap = await db
    .collectionGroup("uploads")
    .where("status", "in", ["superseded", "pending"])
    .select("status", "createdAt", "totalBytes")
    .get();
  for (const doc of snap.docs) {
    const institutionId = institutionOfPath(doc.ref.path);
    if (!institutionId || (only && institutionId !== only)) continue;
    const status = doc.get("status");
    if (
      !isStaleUpload({ status, createdAtMs: ms(doc.get("createdAt")) }, nowMs)
    )
      continue;
    const totalBytes = Number(doc.get("totalBytes") ?? 0);
    t.staleUploads += 1;
    t.staleBytes += totalBytes;
    log.push({ step: "stale", path: doc.ref.path, status, bytes: totalBytes });
    if (!live) continue;
    const gateRef = doc.ref.parent.parent.collection("uploadGate").doc("state");
    const gate = await gateRef.get();
    const freeGate = (batch) => {
      if (gate.exists && gate.get("pendingUploadId") === doc.id)
        batch.update(gateRef, { pendingUploadId: null });
    };
    await removeUpload(
      db,
      institutionId,
      { ref: doc.ref, totalBytes },
      freeGate,
    );
  }
}

/** Step 3, one submission past its deleteAt: its uploads (bytes off the counters), then it whole, and its tombstone. */
async function removeOldSubmission(db, path, live, t, log) {
  const subRef = db.doc(path);
  const institutionId = institutionOfPath(path);
  const uploads = await subRef.collection("uploads").select("totalBytes").get();
  const bytes = uploads.docs.reduce(
    (n, u) => n + Number(u.get("totalBytes") ?? 0),
    0,
  );
  t.oldSubmissions += 1;
  t.oldSubmissionBytes += bytes;
  log.push({ step: "old-submission", path, uploads: uploads.size, bytes });
  if (!live) return;
  for (const u of uploads.docs)
    await removeUpload(db, institutionId, {
      ref: u.ref,
      totalBytes: Number(u.get("totalBytes") ?? 0),
    });
  // The tombstone sits beside the submissions: assignments/{a}/submissionTombstones/{studentId}.
  const tombstone = subRef.parent.parent
    .collection("submissionTombstones")
    .doc(subRef.id);
  await db.recursiveDelete(subRef);
  await tombstone.delete();
}

/** Step 3: records past their 182-day deleteAt (S41), found through the attempts index. */
async function sweepOldRecords(db, only, now, live, t, log) {
  const snap = await db
    .collectionGroup("attempts")
    .where("deleteAt", "<=", now)
    .select("deleteAt")
    .get();
  const attempts = snap.docs
    .filter((d) => !only || institutionOfPath(d.ref.path) === only)
    .map((d) => ({
      path: d.ref.path,
      submissionPath: d.ref.parent.parent.path,
    }));
  const subRefs = [...new Set(attempts.map((a) => a.submissionPath))].map((p) =>
    db.doc(p),
  );
  const subs = new Map();
  if (subRefs.length > 0) {
    const snaps = await db.getAll(...subRefs, { fieldMask: ["deleteAt"] });
    for (const s of snaps)
      subs.set(s.ref.path, {
        exists: s.exists,
        deleteAtMs: ms(s.get("deleteAt")),
      });
  }
  const plan = planOldRecords(attempts, subs, now.toMillis());

  for (const path of plan.wholeSubmissions)
    await removeOldSubmission(db, path, live, t, log);

  t.oldAttempts += plan.loneAttempts.length;
  for (const path of plan.loneAttempts) log.push({ step: "old-attempt", path });
  if (live)
    await deleteAll(
      db,
      plan.loneAttempts.map((p) => db.doc(p)),
    );
}

/** Step 4: one school's hourly upload gates unused for 182 days. */
async function sweepUnusedGates(db, institutionId, nowMs, live, t, log) {
  const cutoff = Timestamp.fromMillis(nowMs - GATE_UNUSED_MS);
  const snap = await db
    .collection(`institutions/${institutionId}/submissionUploadGates`)
    .where("lastStartAt", "<=", cutoff)
    .select()
    .get();
  t.unusedGates += snap.size;
  for (const d of snap.docs) log.push({ step: "gate", path: d.ref.path });
  if (live)
    await deleteAll(
      db,
      snap.docs.map((d) => d.ref),
    );
}

async function main() {
  const opts = optsOrExit(
    parseOrphanArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const db = openAdminFirestore(opts.keyPath);
  const now = Timestamp.now();
  const nowMs = now.toMillis();

  console.log(
    `Mode: ${opts.live ? "LIVE: files and old records will be removed" : "dry run (nothing changes)"}. Grades in results are never touched.`,
  );
  const institutionIds = await schoolsInScope(db, opts.institution);
  const t = emptySweepTotals();
  const log = [];

  for (const id of institutionIds)
    await sweepDueFiles(db, id, now, opts.live, t, log);
  await sweepStaleUploads(db, opts.institution, nowMs, opts.live, t, log);
  await sweepOldRecords(db, opts.institution, now, opts.live, t, log);
  for (const id of institutionIds)
    await sweepUnusedGates(db, id, nowMs, opts.live, t, log);

  for (const line of log) console.log(`  ${line.step}: ${line.path}`);
  console.log("");
  console.log(describeSweep(t, opts.live));
  writeRunLog("sweep-submission-files", opts.live, {
    institutionIds,
    totals: t,
    items: log,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
