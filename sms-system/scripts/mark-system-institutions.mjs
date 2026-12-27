#!/usr/bin/env node
/**
 * Sets `system: true` on the documents in `institutions` that are not schools: _placeholder, _platform and master
 * (LOGIN_ARCHITECTURE.md §6, ISSUES_AND_GAPS item 101).
 *
 * Why: the app keeps these records out of its school pickers by their ids (src/lib/systemInstitutions.ts) OR by this
 * mark, so a record stays hidden even if one of the two is missing. Two of them have no name, which once crashed the
 * super admin's Audit Log.
 *
 * DRY RUN BY DEFAULT: nothing is written unless you pass --live. It never creates a record: a missing one is reported
 * and skipped. Safe to run again: a record that already has the mark is left alone. Every run writes a log to
 * scripts/logs/ (git-ignored) with the ids and what was done.
 *
 * Reads: one per system id (3). With --live, one merge write per record that lacks the mark (at most 3).
 *
 * Usage:
 *   node scripts/mark-system-institutions.mjs --key=<path> [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  SYSTEM_INSTITUTION_IDS,
  parseMarkArgs,
  planSystemMarks,
} from "./markSystemInstitutionsLogic.mjs";
import {
  optsOrExit,
  requireKeyPath,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/mark-system-institutions.mjs --key=<path> [--live]

  --key=<path>  Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --live        Actually write. Omit for a dry run (the default).
`);

async function main() {
  const opts = optsOrExit(
    parseMarkArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );

  console.log(
    `Mode: ${opts.live ? "LIVE: system: true will be written" : "dry run (nothing is written)"}.`,
  );

  const records = new Map();
  for (const id of SYSTEM_INSTITUTION_IDS) {
    const snap = await db.collection("institutions").doc(id).get();
    if (snap.exists) records.set(id, snap.data());
  }

  const plan = planSystemMarks(SYSTEM_INSTITUTION_IDS, records);
  for (const { id, action } of plan) {
    const label = {
      mark: opts.live ? "marked" : "would be marked",
      already: "already marked",
      missing: "no such record, skipped",
    }[action];
    console.log(`${id}: ${label}`);
    if (opts.live && action === "mark") {
      await db
        .collection("institutions")
        .doc(id)
        .set({ system: true }, { merge: true });
    }
  }

  const toMark = plan.filter((p) => p.action === "mark").length;
  console.log("");
  console.log(
    `${toMark} record(s) ${opts.live ? "marked." : "to mark. Add --live to write."}`,
  );
  writeRunLog("mark-system-institutions", opts.live, { plan });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
