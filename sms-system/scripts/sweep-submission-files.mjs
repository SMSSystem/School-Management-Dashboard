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
import { describeSweep } from "./sweepSubmissionFilesLogic.mjs";
import { runSweep } from "./sweepSubmissionFilesRun.mjs";
import {
  openAdminFirestore,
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

async function main() {
  const opts = optsOrExit(
    parseOrphanArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const db = openAdminFirestore(opts.keyPath);
  console.log(
    `Mode: ${opts.live ? "LIVE: files and old records will be removed" : "dry run (nothing changes)"}. Grades in results are never touched.`,
  );
  const institutionIds = await schoolsInScope(db, opts.institution);
  const { totals, items } = await runSweep(db, {
    institutionIds,
    institution: opts.institution,
    live: opts.live,
    now: Timestamp.now(),
  });

  for (const line of items)
    console.log(
      `  ${line.step}: ${line.path}${line.reason ? ` (${line.reason})` : ""}`,
    );
  console.log("");
  console.log(describeSweep(totals, opts.live));
  writeRunLog("sweep-submission-files", opts.live, {
    institutionIds,
    totals,
    items,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
