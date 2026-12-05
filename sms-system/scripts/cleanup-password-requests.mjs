#!/usr/bin/env node
/**
 * Deletes expired forgot-password requests: every institutions/{id}/password_requests document whose requestedAt is
 * more than 7 days old, whatever its status (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §12).
 *
 * Why: the Password requests page hides expired requests and deletes up to 20 of them when an administrator opens it,
 * but a school whose administrators rarely open the page keeps them, and each one holds an email address.
 *
 * DRY RUN BY DEFAULT: nothing is deleted unless you pass --live. Every run writes a log to scripts/logs/ (git-ignored)
 * with institution ids and counts only. A request's id is its email address, so no id or address is printed or logged.
 *
 * Reads: one per expired request found (only the document ids are needed), and one listing of institutions when
 * --institution is left out. With --live, one delete per expired request, in batches of 500. No index is needed:
 * the query is a single-field range on requestedAt.
 *
 * Usage:
 *   node scripts/cleanup-password-requests.mjs --key=<path> [--institution=<id>] [--live]
 *
 * Never commit the key (see .gitignore).
 */

import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import {
  expiryCutoff,
  inBatches,
  parseCleanupArgs,
} from "./cleanupPasswordRequestsLogic.mjs";
import {
  optsOrExit,
  requireKeyPath,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage:
  node scripts/cleanup-password-requests.mjs --key=<path> [--institution=<id>] [--live]

  --key=<path>        Service-account JSON key (or set GOOGLE_APPLICATION_CREDENTIALS).
  --institution=<id>  Only this institution (default: every institution).
  --live              Actually delete. Omit for a dry run (the default).
`);

async function main() {
  const opts = optsOrExit(
    parseCleanupArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const keyPath = requireKeyPath(opts.keyPath);
  const db = getFirestore(
    initializeApp({
      credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))),
    }),
  );
  const cutoff = Timestamp.fromMillis(expiryCutoff(Date.now()));

  console.log(
    `Mode: ${opts.live ? "LIVE: expired requests will be deleted" : "dry run (nothing is deleted)"}.`,
  );
  console.log(
    `Scope: ${opts.institution ? `institution ${opts.institution} only` : "all institutions"}; expired = asked for before ${cutoff.toDate().toISOString()}.`,
  );

  const institutionIds = opts.institution
    ? [opts.institution]
    : (await db.collection("institutions").listDocuments()).map((d) => d.id);

  const found = [];
  for (const institutionId of institutionIds) {
    const snap = await db
      .collection(`institutions/${institutionId}/password_requests`)
      .where("requestedAt", "<", cutoff)
      .select()
      .get();
    if (snap.empty) continue;
    found.push({ institutionId, expired: snap.size });
    console.log(`${institutionId}: ${snap.size} expired request(s)`);
    if (!opts.live) continue;
    for (const refs of inBatches(snap.docs.map((d) => d.ref))) {
      const batch = db.batch();
      for (const ref of refs) batch.delete(ref);
      await batch.commit();
    }
  }

  const total = found.reduce((n, f) => n + f.expired, 0);
  console.log("");
  console.log(
    `${total} expired request(s) in ${found.length} institution(s)${opts.live ? ", all deleted." : ". Add --live to delete them."}`,
  );
  writeRunLog("cleanup-password-requests", opts.live, {
    institutionIds,
    found,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
