#!/usr/bin/env node
/**
 * Converts students' old submissions, whose file is inline in the document (builds before v2.96.0), to the chunked
 * shape (SUBMISSION_FILES_SPEC.md S32, PR C2): for each one, the file goes into a chunk under an upload record
 * (`uploads/legacy-{attempt}`), the submission gets the file lists, its term and filesDeleteAt (S9), its bytes go on
 * both space counters, and the inline fields are deleted. Every attempt loses its copy of the file (fileDataUrl) and
 * keeps its name, type and size.
 *
 * Owner's decision (2026-12-12): every submission's latest file is converted, whatever its age; filesDeleteAt is set
 * as S9 says, and PR E removes old files on the same schedule as new ones.
 *
 * Why: the roster then loads no file data, each file is stored once instead of twice, the spectator can no longer
 * read any file (S26), and the app's inline read can go (PR E).
 *
 * DRY RUN BY DEFAULT: nothing is written unless you pass --live. The dry run reads only sizes, never the files, and
 * reports for each school the submissions, attempts and bytes, and its space counter after converting against the
 * 75 MB budget. Run it after the C2 rules and build are live. Each submission is written in its own batches, so a run
 * that stops can be started again: converted submissions are skipped, and a part-written one is written again. The
 * submission is written only if it hasn't changed since it was read, so a student who resubmits meanwhile keeps the
 * new work; that submission is skipped and logged, and the chunks written for it are deleted (its attempts have
 * already lost their file copies).
 * Every run writes a log to scripts/logs/ (gitignored) with ids and counts only, never names or files.
 *
 * Writes: about 5 per submission plus 1 per attempt (the dry run prints the total). Spark allows 20,000 a day, so use
 * --limit to split a large run over several days.
 *
 * Usage:
 *   node scripts/convert-legacy-submission-files.mjs --key=<path> [--institution=<id>] [--limit=<n>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import {
  isLegacySubmission,
  parseConvertArgs,
  planConversion,
  schoolReport,
  totalConversion,
  writesFor,
} from "./convertLegacySubmissionFilesLogic.mjs";
import { formatBytes } from "./rubricFileReportLogic.mjs";
import {
  optsOrExit,
  requireKeyPath,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/convert-legacy-submission-files.mjs --key=<path> [--institution=<id>] [--limit=<n>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --limit=<n>         Convert at most n submissions in this run (default: all).
  --live              Actually convert. Omit for a dry run (the default).
`);

/** The gRPC code of a write whose lastUpdateTime precondition failed. */
const FAILED_PRECONDITION = 9;

const ms = (t) =>
  t && typeof t.toMillis === "function" ? t.toMillis() : undefined;

/** One school's old submissions, read by size only: [{ ref, assignment, fileSize, attempts }]. */
async function legacyOf(db, institutionId) {
  const assignments = await db
    .collection(`institutions/${institutionId}/assignments`)
    .select("termId", "termEndAt")
    .get();
  const found = [];
  for (const a of assignments.docs) {
    const assignment = {
      termId: a.get("termId"),
      termEndAtMs: ms(a.get("termEndAt")),
    };
    const subs = await a.ref
      .collection("submissions")
      .select("fileSize", "uploadId")
      .get();
    for (const s of subs.docs) {
      if (!isLegacySubmission(s.data())) continue;
      const attempts = (await s.ref.collection("attempts").count().get()).data()
        .count;
      found.push({
        ref: s.ref,
        assignment,
        fileSize: s.get("fileSize"),
        attempts,
      });
    }
  }
  return found;
}

/** Every attempt loses its copy of the file (fileDataUrl) and keeps its name, type and size. Returns the attempts. */
async function stripAttempts(db, submissionRef) {
  const attempts = await submissionRef.collection("attempts").listDocuments();
  for (let i = 0; i < attempts.length; i += 400) {
    const batch = db.batch();
    for (const a of attempts.slice(i, i + 400))
      batch.update(a, { fileDataUrl: FieldValue.delete() });
    await batch.commit();
  }
  return attempts;
}

/**
 * The upload record, the submission and both counters in one batch. The submission is written only if it hasn't
 * changed since it was read, so a student who resubmitted in between keeps the new work: then nothing is written and
 * this returns false.
 */
async function commitConversion(db, institutionId, snap, upload, plan) {
  const { filesDeleteAtMs, ...fields } = plan.fields;
  const change = {
    bytes: FieldValue.increment(plan.upload.totalBytes),
    lastUploadPath: upload.path,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const batch = db.batch();
  batch.set(upload, {
    ...plan.upload,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.update(
    snap.ref,
    {
      uploadId: plan.uploadId,
      ...fields,
      filesDeleteAt: Timestamp.fromMillis(filesDeleteAtMs),
      fileDataUrl: FieldValue.delete(),
      fileName: FieldValue.delete(),
      mimeType: FieldValue.delete(),
      fileSize: FieldValue.delete(),
    },
    { lastUpdateTime: snap.updateTime },
  );
  batch.set(
    db.doc(`institutions/${institutionId}/usage/submissionFiles`),
    change,
    { merge: true },
  );
  batch.set(db.doc("usage/submissionFiles"), change, { merge: true });
  try {
    await batch.commit();
    return true;
  } catch (e) {
    if (e?.code === FAILED_PRECONDITION) return false;
    throw e;
  }
}

/** Converts one submission: attempts first, then the chunk, then the record, submission and counters in one batch. */
async function convertOne(db, institutionId, item) {
  const snap = await item.ref.get();
  const sub = snap.data();
  if (!sub || !isLegacySubmission(sub)) return { skip: "already converted" };
  const plan = planConversion(
    { ...sub, gradedAtMs: ms(sub.gradedAt) },
    item.assignment,
  );
  if (plan.skip) return plan;

  const attempts = await stripAttempts(db, item.ref);
  const upload = item.ref.collection("uploads").doc(plan.uploadId);
  for (const c of plan.chunks) {
    await upload
      .collection("chunks")
      .doc(c.id)
      .set({ data: Buffer.from(plan.bytes.subarray(c.start, c.end)) });
  }
  if (!(await commitConversion(db, institutionId, snap, upload, plan))) {
    // The student resubmitted meanwhile: the new work stays, and the chunks written above go.
    const batch = db.batch();
    for (const c of plan.chunks)
      batch.delete(upload.collection("chunks").doc(c.id));
    await batch.commit();
    return { skip: "changed while converting (resubmitted); left as it is" };
  }
  return { converted: plan.upload.totalBytes, attempts: attempts.length };
}

/** One school: its dry-run line and, with --live, the conversion of each of its old submissions. */
async function runSchool(db, institutionId, items, live, skipped) {
  const counter = await db
    .doc(`institutions/${institutionId}/usage/submissionFiles`)
    .get();
  const bytes = items.reduce((t, i) => t + (Number(i.fileSize) || 0), 0);
  const report = schoolReport({
    counterBytes: counter.get("bytes"),
    addBytes: bytes,
  });
  const row = {
    institutionId,
    submissions: items.length,
    attempts: items.reduce((t, i) => t + i.attempts, 0),
    bytes,
    counterAfter: report.after,
    overBudget: report.overBudget,
    skipped: 0,
  };
  if (live) {
    for (const item of items) {
      const done = await convertOne(db, institutionId, item);
      if (!done.skip) continue;
      row.skipped += 1;
      skipped.push({ path: item.ref.path, reason: done.skip });
      console.log(`  skipped ${item.ref.path}: ${done.skip}`);
    }
  }
  console.log(
    `${institutionId}: ${row.submissions} old submission(s), ${row.attempts} attempt(s), ${formatBytes(bytes)}; ` +
      `space counter after: ${formatBytes(report.after)}${report.overBudget ? " — OVER the school's 75 MB" : ""}` +
      `${live ? `; ${row.submissions - row.skipped} converted, ${row.skipped} skipped` : ""}`,
  );
  return row;
}

/** The closing lines: the totals, the writes, and any school that would pass its 75 MB. */
function printTotals(rows, live) {
  const t = totalConversion(rows);
  console.log("");
  console.log(
    `${t.submissions} old submission(s) in ${rows.length} school(s), ${t.attempts} attempt(s), ${formatBytes(t.bytes)}; ` +
      `about ${writesFor(t)} writes.` +
      (live
        ? ` ${t.submissions - t.skipped} converted, ${t.skipped} skipped.`
        : " Add --live to convert them."),
  );
  if (t.schoolsOverBudget > 0)
    console.log(
      `${t.schoolsOverBudget} school(s) would pass 75 MB: their small work still goes through, but large work is refused.`,
    );
}

async function main() {
  const opts = optsOrExit(
    parseConvertArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );

  console.log(
    `Mode: ${opts.live ? "LIVE: old submissions will be converted" : "dry run (nothing is written)"}.`,
  );
  console.log(
    `Scope: ${opts.institution ? `institution ${opts.institution} only` : "all institutions"}` +
      `${opts.limit ? `, at most ${opts.limit} submission(s)` : ""}`,
  );

  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  const rows = [];
  const skipped = [];
  let left = opts.limit ?? Infinity;
  for (const institutionId of institutionIds) {
    const items = (await legacyOf(db, institutionId)).slice(
      0,
      Math.max(0, left),
    );
    if (items.length === 0) continue;
    left -= items.length;
    rows.push(await runSchool(db, institutionId, items, opts.live, skipped));
  }
  printTotals(rows, opts.live);
  writeRunLog("convert-legacy-submission-files", opts.live, {
    institutionIds,
    limit: opts.limit,
    rows,
    skipped,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
