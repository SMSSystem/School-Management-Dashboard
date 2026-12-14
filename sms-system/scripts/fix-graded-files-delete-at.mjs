#!/usr/bin/env node
/**
 * Brings forward the removal date of submission files graded before PR E1 shipped (SUBMISSION_FILES_SPEC.md S9):
 * a graded submission whose `filesDeleteAt` is still the term's end gets 14 days after its grade, never past the
 * term's end. Files already past that date are then removed the next time staff open the assignment.
 *
 * Why: from v2.96.0 a submission's files were kept until the term's end. PR E1 makes grading bring that forward, but
 * only for grades saved from then on. Run once, after E1's rules and build are live; delete the script in a later PR.
 *
 * DRY RUN BY DEFAULT: nothing is changed unless you pass --live. Only `filesDeleteAt` is written: never a grade, a
 * file or a counter. Every run writes a log to scripts/logs/ (git-ignored) with institution and assignment ids and
 * counts, no names or files.
 *
 * Reads: one per assignment (its term end only) and one per graded submission (three fields), and one listing of
 * institutions when --institution is left out. With --live, one write per submission changed, in batches of 500. No
 * index is needed: the query is one equality on status within one assignment.
 *
 * Usage:
 *   node scripts/fix-graded-files-delete-at.mjs --key=<path> [--institution=<id>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import {
  fixedFilesDeleteAt,
  parseFixArgs,
} from "./fixGradedFilesDeleteAtLogic.mjs";
import { inBatches } from "./cleanupPasswordRequestsLogic.mjs";
import {
  optsOrExit,
  requireKeyPath,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/fix-graded-files-delete-at.mjs --key=<path> [--institution=<id>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --live              Actually write. Omit for a dry run (the default).
`);

const millis = (value) =>
  value instanceof Timestamp ? value.toMillis() : undefined;

/** The graded submissions of one assignment whose date comes forward, with the new date. */
async function changesFor(assignment) {
  const termEndAtMs = millis(assignment.get("termEndAt"));
  const graded = await assignment.ref
    .collection("submissions")
    .where("status", "==", "graded")
    .select("gradedAt", "filesDeleteAt", "filesRemoved")
    .get();
  return graded.docs.flatMap((sub) => {
    const next = fixedFilesDeleteAt({
      gradedAtMs: millis(sub.get("gradedAt")),
      filesDeleteAtMs: millis(sub.get("filesDeleteAt")),
      termEndAtMs,
      filesRemoved: sub.get("filesRemoved"),
    });
    return next === null ? [] : [{ ref: sub.ref, next }];
  });
}

/** One school's assignments: prints and returns what changes, and writes it with --live. */
async function fixInstitution(db, institutionId, live, now) {
  const found = [];
  const assignments = await db
    .collection(`institutions/${institutionId}/assignments`)
    .select("termEndAt")
    .get();
  for (const assignment of assignments.docs) {
    const changes = await changesFor(assignment);
    if (changes.length === 0) continue;
    const dueNow = changes.filter((c) => c.next <= now).length;
    found.push({
      institutionId,
      assignmentId: assignment.id,
      changed: changes.length,
      dueNow,
    });
    console.log(
      `${institutionId} / ${assignment.id}: ${changes.length} graded submission(s) brought forward, ${dueNow} already past their new date`,
    );
    if (live) await writeChanges(db, changes);
  }
  return found;
}

async function writeChanges(db, changes) {
  for (const group of inBatches(changes)) {
    const batch = db.batch();
    for (const c of group)
      batch.update(c.ref, { filesDeleteAt: Timestamp.fromMillis(c.next) });
    await batch.commit();
  }
}

async function main() {
  const opts = optsOrExit(
    parseFixArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );
  const now = Date.now();

  console.log(
    `Mode: ${opts.live ? "LIVE: removal dates will be brought forward" : "dry run (nothing is changed)"}. Only filesDeleteAt is written.`,
  );
  console.log(
    `Scope: ${opts.institution ? `institution ${opts.institution} only` : "all institutions"}`,
  );

  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  const found = [];
  for (const institutionId of institutionIds)
    found.push(...(await fixInstitution(db, institutionId, opts.live, now)));

  const changed = found.reduce((n, f) => n + f.changed, 0);
  const dueNow = found.reduce((n, f) => n + f.dueNow, 0);
  console.log("");
  console.log(
    `${changed} graded submission(s) in ${found.length} assignment(s); ${dueNow} already past their new date, removed ` +
      `when staff next open the assignment${opts.live ? ". All written." : ". Add --live to write them."}`,
  );
  writeRunLog("fix-graded-files-delete-at", opts.live, {
    institutionIds,
    found,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
