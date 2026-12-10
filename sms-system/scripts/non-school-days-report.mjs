#!/usr/bin/env node
/**
 * Checks each school's non-school days against the new firestore.rules before they are deployed (public holidays
 * PR B1, docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 6.4). The new rules re-check the whole document on every
 * update, so a stored day with an unknown field, a bad date or a name over 100 characters could no longer be turned
 * off or edited. This lists those documents by id, with why, so they can be fixed first. It also counts the field
 * names in use, the longest name, and how many holidays already have a holidayKey.
 *
 * READ-ONLY: this script never writes, and it has no --live flag.
 *
 * COUNT ONLY BY DEFAULT: with no --read it runs count() queries, at about one billed read per 1,000 documents, and
 * says what a scan would cost. With --read it reads every non-school day, one billed read each, from the same daily
 * 50,000 the app uses, and refuses to start when the total is over --max-reads. Reads reset at midnight US Pacific.
 * It also counts the old top-level nonSchoolDays collection, which the app no longer writes.
 *
 * Every scan writes a log to scripts/logs/ (gitignored): institution ids, document ids, counts and field names, with
 * no names or dates.
 *
 * Usage:
 *   node scripts/non-school-days-report.mjs --key=<path> [--institution=<id>] [--read] [--max-reads=<n>]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  DEFAULT_MAX_READS,
  checkBudget,
} from "./findDuplicateRecordsLogic.mjs";
import { parseReportArgs } from "./rubricFileReportLogic.mjs";
import { summariseNonSchoolDays } from "./nonSchoolDaysReportLogic.mjs";
import { usageExit, requireKeyPath } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/non-school-days-report.mjs --key=<path> [--institution=<id>] [--read] [--max-reads=<n>]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --read              Read the non-school days and check them. Omit to only count them (the default).
  --max-reads=<n>     Refuse to read more than this (default: ${DEFAULT_MAX_READS}).
`);

function parseArgs(argv) {
  const parsed = parseReportArgs(argv, DEFAULT_MAX_READS);
  if (parsed.help) printUsageAndExit(0);
  if (parsed.error) {
    console.error(parsed.error);
    printUsageAndExit(1);
  }
  return parsed.opts;
}

const daysOf = (db, institutionId) =>
  db.collection("institutions").doc(institutionId).collection("nonSchoolDays");

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );

  console.log(
    `Mode: ${opts.read ? `read, up to ${opts.maxReads} reads` : "count only (no documents are read)"}. Nothing is ever written.`,
  );
  console.log(
    `Scope: ${opts.institution ? `institution ${opts.institution} only` : "all institutions"}`,
  );
  console.log("");

  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  let total = 0;
  for (const institutionId of institutionIds) {
    const count = (await daysOf(db, institutionId).count().get()).data().count;
    console.log(`${institutionId}: ${count} non-school day(s)`);
    total += count;
  }
  const legacy = (await db.collection("nonSchoolDays").count().get()).data()
    .count;
  console.log(`Old top-level nonSchoolDays collection: ${legacy} document(s)`);

  const budget = checkBudget(total, opts.maxReads);
  console.log("");
  console.log(
    `Reading them would cost ${total} read(s): ${(budget.shareOfDailyQuota * 100).toFixed(1)}% of the daily 50,000, shared with the app.`,
  );

  if (!opts.read) {
    console.log(
      "Nothing more was read. Add --read to check them against the new rules.",
    );
    return;
  }
  if (!budget.allowed) {
    console.error(
      `Stopped: ${total} is over --max-reads=${opts.maxReads}. Nothing more was read. Narrow it with --institution, or raise --max-reads.`,
    );
    process.exit(1);
  }

  const report = [];
  let refused = 0;
  for (const institutionId of institutionIds) {
    const snap = await daysOf(db, institutionId).get();
    const summary = summariseNonSchoolDays(
      snap.docs.map((d) => ({ id: d.id, data: d.data() })),
    );
    report.push({ institutionId, ...summary });
    refused += summary.refused.length;
    printSchool(institutionId, summary);
  }
  console.log("");
  console.log(
    refused === 0
      ? "Every document passes the new rules. They can be deployed."
      : `${refused} document(s) would be refused on update. Fix them before deploying the rules.`,
  );
  writeLog(institutionIds, total, legacy, report);
}

function printSchool(institutionId, s) {
  if (s.documents === 0) return;
  console.log("");
  console.log(institutionId);
  console.log(
    `  ${s.documents} day(s): ${s.publicHolidays} public holiday(s), ${s.withKey} with a holidayKey, ${s.turnedOff} turned off`,
  );
  console.log(
    `  Longest name: ${s.longestReason} characters (the rules allow 100)`,
  );
  console.log(
    `  Fields: ${Object.entries(s.fields)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, n]) => `${k} ${n}`)
      .join(", ")}`,
  );
  for (const r of s.refused)
    console.log(`  REFUSED ${r.id}: ${r.problems.join("; ")}`);
}

function writeLog(institutionIds, documentsRead, legacyCount, report) {
  mkdirSync("scripts/logs", { recursive: true });
  const logPath = `scripts/logs/non-school-days-report-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(
    logPath,
    JSON.stringify(
      { institutionIds, documentsRead, legacyCount, report },
      null,
      2,
    ),
  );
  console.log("");
  console.log(`Log: ${logPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
