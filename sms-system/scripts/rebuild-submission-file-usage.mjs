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

import { openAdminFirestore } from "./submissionUploadAdmin.mjs";
import { runRebuild } from "./rebuildSubmissionUsageRun.mjs";
import { parseRebuildArgs } from "./rebuildSubmissionUsageLogic.mjs";
import { formatBytes } from "./rubricFileReportLogic.mjs";
import { usageExit, optsOrExit, writeRunLog } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/rebuild-submission-file-usage.mjs --key=<path> [--live]

  --key=<path>  Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --live        Set the counters that are off. Omit for a dry run (the default).
`);

async function main() {
  const opts = optsOrExit(
    parseRebuildArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const db = openAdminFirestore(opts.keyPath);
  console.log(
    `Mode: ${opts.live ? "LIVE: counters that are off will be set" : "dry run (nothing changes)"}.`,
  );
  const { uploads, rows } = await runRebuild(db, { live: opts.live });

  console.log(`${uploads} upload record(s) counted.`);
  for (const r of rows)
    console.log(
      `  ${r.id === "*" ? "all schools" : r.id}: counter ${formatBytes(r.before)}, uploads ${formatBytes(r.after)}` +
        (r.diff === 0 ? ", in step" : `, off by ${r.diff} byte(s)`),
    );
  const off = rows.filter((r) => r.diff !== 0).length;
  console.log("");
  console.log(
    off === 0
      ? "Every counter matches its uploads."
      : `${off} counter(s) off${opts.live ? ", now set." : ". Add --live to set them."}`,
  );
  writeRunLog("rebuild-submission-file-usage", opts.live, {
    uploads,
    counters: rows,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
