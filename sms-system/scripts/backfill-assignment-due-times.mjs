#!/usr/bin/env node
/**
 * Moves each assignment's due moment from midnight UTC on its due day to 23:59:59 in Jamaica (UTC-5) on that day, and
 * sets its term end (termEndAt) and default closing time (submissionsCloseAt) (SUBMISSION_FILES_SPEC.md S22, PR B1).
 *
 * Why: before PR B1 the app saved the due moment as midnight UTC, which is 7 pm the evening before in Jamaica, so work
 * handed in on the due day was marked late. New and edited assignments already get the new values.
 *
 * Changes a due moment only when it is one of the old values (00:00:00 UTC on its due day, or the demo seed's 04:59:00
 * UTC); any other value is listed and left as it
 * is. An assignment whose term is missing, has no valid end date or ends before the due date gets no term fields and
 * is listed for the owner to fix by hand. "late" statuses already recorded on submissions stay as they are.
 *
 * DRY RUN BY DEFAULT: nothing is written unless you pass --live. Run it after PR B1's rules and build are live.
 * Every run writes a log to scripts/logs/ (gitignored) with institution and assignment ids, no titles or names.
 * Running it twice changes nothing the second time.
 *
 * Reads: every assignment, with only its date fields and term id, and each term once.
 * Writes (with --live): one update per assignment that needs one, in batches of up to 400.
 *
 * Usage:
 *   node scripts/backfill-assignment-due-times.mjs --key=<path> [--institution=<id>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { parseBackfillArgs, planAssignment, totalPlans } from "./backfillDueTimesLogic.mjs";
import { optsOrExit, requireKeyPath, usageExit, writeRunLog } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/backfill-assignment-due-times.mjs --key=<path> [--institution=<id>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --live              Actually write. Omit for a dry run (the default).
`);

const ms = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : null);
const FIELDS = ["dueDate", "dueTime", "dueDateTimestamp", "termEndAt", "submissionsCloseAt", "termId"];

async function termEnds(db, institutionId) {
  const snap = await db.collection(`institutions/${institutionId}/terms`).select("endDate").get();
  return new Map(snap.docs.map((d) => [d.id, d.get("endDate")]));
}

async function main() {
  const opts = optsOrExit(parseBackfillArgs(process.argv.slice(2)), printUsageAndExit);
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))) }));

  console.log(`Mode: ${opts.live ? "LIVE: assignments will be updated" : "dry run (nothing is written)"}.`);
  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  const plans = [];
  const listed = [];
  for (const institutionId of institutionIds) {
    const ends = await termEnds(db, institutionId);
    const snap = await db.collection(`institutions/${institutionId}/assignments`).select(...FIELDS).get();
    let batch = db.batch();
    let inBatch = 0;
    for (const doc of snap.docs) {
      const a = doc.data();
      const plan = planAssignment({
        dueDate: a.dueDate,
        dueTime: a.dueTime ?? null,
        dueMs: ms(a.dueDateTimestamp),
        termEndAtMs: ms(a.termEndAt),
        closeAtMs: ms(a.submissionsCloseAt),
        termEndDate: ends.get(a.termId),
      });
      plans.push(plan);
      if (plan.notes.length > 0) {
        listed.push({ institutionId, assignmentId: doc.id, dueDate: a.dueDate ?? null, termId: a.termId ?? null, notes: plan.notes });
        console.log(`${institutionId} / ${doc.id}: ${plan.notes.join(", ")}`);
      }
      if (!plan.update || !opts.live) continue;
      batch.update(
        doc.ref,
        Object.fromEntries(Object.entries(plan.update).map(([k, v]) => [k, Timestamp.fromMillis(v)])),
      );
      if (++inBatch === 400) {
        await batch.commit();
        batch = db.batch();
        inBatch = 0;
      }
    }
    if (inBatch > 0) await batch.commit();
  }

  const t = totalPlans(plans);
  console.log("");
  console.log(
    `${t.assignments} assignment(s): ${t.updated} ${opts.live ? "updated" : "to update"} ` +
      `(${t.dueMoved} due moment(s) moved to 23:59:59 Jamaica time), ${listed.length} listed for you to check.` +
      (opts.live ? "" : " Add --live to write."),
  );
  writeRunLog("backfill-assignment-due-times", opts.live, { institutionIds, totals: t, listed });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
