#!/usr/bin/env node
/**
 * Removes students' submissions left behind by assignments that were deleted before the app deleted them too: every
 * submission, attempt and submission tombstone under an assignment id whose assignment document no longer exists, and
 * anything else under that path (such as a frozen rubric grid, rubric/frozen), since --live deletes the path recursively.
 * Submission files in chunks (v2.96.0) go first: each upload's chunks, then its record with its bytes off both space
 * counters in the same batch, as the app removes one (SUBMISSION_FILES_SPEC.md section 8).
 *
 * Why: until the assignment delete cascade (src/lib/assignmentDelete.ts), deleting an assignment removed only the
 * assignment document. Its submissions stayed, each with a file of up to 500 KB, and nothing ever removed them. From
 * v2.96.0 until PR C2 (v2.97.0) the app's delete also left each submission's uploads, chunks and counted bytes under
 * submission documents it had deleted; those are found too (ISSUES_AND_GAPS item 92).
 *
 * DRY RUN BY DEFAULT: nothing is deleted unless you pass --live. The grades in `results` are never touched. Every run
 * writes a log to scripts/logs/ (gitignored) with institution and assignment ids and counts, no names or files.
 *
 * Reads: one per assignment id listed, plus each orphan's submissions, attempts, uploads and tombstones with only their
 * size fields, so no file is downloaded. With --live, each upload's chunks and record with both counters, then a
 * recursive delete of each orphaned assignment path.
 *
 * Usage:
 *   node scripts/prune-orphan-submissions.mjs --key=<path> [--institution=<id>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import {
  parseOrphanArgs,
  summariseOrphan,
  totalOrphans,
} from "./pruneOrphanSubmissionsLogic.mjs";
import { formatBytes } from "./rubricFileReportLogic.mjs";
import { usageExit, requireKeyPath } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/prune-orphan-submissions.mjs --key=<path> [--institution=<id>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --live              Actually delete. Omit for a dry run (the default).
`);

function parseArgs(argv) {
  const parsed = parseOrphanArgs(argv);
  if (parsed.help) printUsageAndExit(0);
  if (parsed.error) {
    console.error(parsed.error);
    printUsageAndExit(1);
  }
  return parsed.opts;
}

const sizesOf = (snap) => snap.docs.map((d) => d.get("fileSize"));

/** The assignment ids under a school that have documents beneath them but no assignment document of their own. */
async function orphanRefs(db, institutionId) {
  const refs = await db
    .collection(`institutions/${institutionId}/assignments`)
    .listDocuments();
  if (refs.length === 0) return [];
  const snaps = await db.getAll(...refs, { fieldMask: ["title"] });
  return snaps.filter((s) => !s.exists).map((s) => s.ref);
}

/** One orphan's totals, and its uploads for --live. */
async function summarise(db, ref) {
  // listDocuments(), not get(): a submission whose document is already gone can still hold uploads (PR C2).
  const submissionRefs = await ref.collection("submissions").listDocuments();
  const submissions =
    submissionRefs.length === 0
      ? []
      : (
          await db.getAll(...submissionRefs, { fieldMask: ["fileSize"] })
        ).filter((s) => s.exists);
  const attempts = await Promise.all(
    submissionRefs.map((s) =>
      s.collection("attempts").select("fileSize").get(),
    ),
  );
  const uploads = (
    await Promise.all(
      submissionRefs.map((s) =>
        s.collection("uploads").select("totalBytes").get(),
      ),
    )
  ).flatMap((snap) =>
    snap.docs.map((d) => ({
      ref: d.ref,
      totalBytes: Number(d.get("totalBytes") ?? 0),
    })),
  );
  const tombstones = (
    await ref.collection("submissionTombstones").count().get()
  ).data().count;
  const summary = summariseOrphan({
    submissionSizes: submissions.map((s) => s.get("fileSize")),
    attemptSizes: attempts.flatMap(sizesOf),
    uploadSizes: uploads.map((u) => u.totalBytes),
    tombstones,
  });
  return { summary, uploads };
}

/** One upload: its chunks, then its record with its bytes off both counters in one batch, as the app removes one. */
async function removeUpload(db, institutionId, upload) {
  const chunks = await upload.ref.collection("chunks").listDocuments();
  for (let i = 0; i < chunks.length; i += 400) {
    const batch = db.batch();
    for (const chunk of chunks.slice(i, i + 400)) batch.delete(chunk);
    await batch.commit();
  }
  const change = {
    bytes: FieldValue.increment(-upload.totalBytes),
    lastUploadPath: upload.ref.path,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const batch = db.batch();
  batch.delete(upload.ref);
  batch.set(
    db.doc(`institutions/${institutionId}/usage/submissionFiles`),
    change,
    { merge: true },
  );
  batch.set(db.doc("usage/submissionFiles"), change, { merge: true });
  await batch.commit();
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );

  console.log(
    `Mode: ${opts.live ? "LIVE: orphaned submissions will be deleted" : "dry run (nothing is deleted)"}. Grades in results are never touched.`,
  );
  console.log(
    `Scope: ${opts.institution ? `institution ${opts.institution} only` : "all institutions"}`,
  );

  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  const found = [];
  for (const institutionId of institutionIds) {
    for (const ref of await orphanRefs(db, institutionId)) {
      const { summary, uploads } = await summarise(db, ref);
      found.push({ institutionId, assignmentId: ref.id, ...summary });
      console.log(
        `${institutionId} / ${ref.id}: ${summary.submissions} submission(s), ${summary.attempts} attempt(s), ` +
          `${summary.tombstones} tombstone(s), ${formatBytes(summary.bytes)} of inline files, ` +
          `${summary.uploads} upload(s) holding ${formatBytes(summary.uploadBytes)}`,
      );
      if (opts.live) {
        for (const upload of uploads)
          await removeUpload(db, institutionId, upload);
        await db.recursiveDelete(ref);
      }
    }
  }

  const t = totalOrphans(found);
  console.log("");
  console.log(
    `${t.assignments} deleted assignment(s) with leftovers: ${t.submissions} submission(s), ${t.attempts} attempt(s), ` +
      `${t.tombstones} tombstone(s), ${formatBytes(t.bytes)} of inline files, ${t.uploads} upload(s) holding ` +
      `${formatBytes(t.uploadBytes)}${opts.live ? ", all deleted, with the uploads' bytes off both counters." : ". Add --live to delete them."}`,
  );
  writeLog(opts.live, institutionIds, found);
}

function writeLog(live, institutionIds, found) {
  mkdirSync("scripts/logs", { recursive: true });
  const logPath = `scripts/logs/prune-orphan-submissions-${live ? "live" : "dry"}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(
    logPath,
    JSON.stringify({ live, institutionIds, found }, null, 2),
  );
  console.log(`Log: ${logPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
