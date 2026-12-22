#!/usr/bin/env node
/**
 * Keeps the Realtime Database membership records (members/{uid} = { institutionId, admin? }) in step with the Firestore
 * users documents. The database rules let an account read, upload, delete or count a school's large files only with a
 * record naming that school (database.rules.json; docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md, D12).
 *
 * The app writes a record when an admin creates or imports an account or reactivates one, and removes it on deactivation
 * and delete, but only as a best effort. This script is the backstop. It:
 *   1. counts the users documents in scope (one aggregation read per 1,000) and refuses above --max-reads;
 *   2. reads them, only their role, institutionId and status (one read each);
 *   3. reads the stored records in scope;
 *   4. reports, and with --apply writes what is missing or wrong and removes records of accounts that have no users
 *      document or are inactive.
 * Run it before deploying the rules that need the records, after the deploy, and then monthly with the orphan sweep.
 *
 * DRY RUN BY DEFAULT: nothing is written without --apply. The report is counts only: no uids, names or emails.
 *
 * Usage:
 *   node scripts/sync-rtdb-members.mjs --key=<path> --project=<id> [--apply] [--institution-id=<id>]
 *        [--max-reads=5000] [--database-url=<url>]
 *
 * Never commit the key (see .gitignore).
 */

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getDatabase } from "firebase-admin/database";
import {
  DEFAULT_MAX_READS,
  memberPlan,
  parseSyncArgs,
  planUpdates,
  readGuard,
} from "./syncRtdbMembersLogic.mjs";
import { optsOrExit, projectKeyOrExit, usageExit } from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage: node scripts/sync-rtdb-members.mjs --key=<path> --project=<id> [options]

  --key=<path>            Service-account JSON key. Required.
  --project=<id>          The Firebase project id you expect to change. Must equal
                          the project_id inside the key file, or the script refuses.
  --apply                 Write the changes. Without it the script only reports (dry run).
  --institution-id=<id>   Only this school's accounts and records.
  --max-reads=<n>         Refuse when more users documents than this would be read
                          (default ${DEFAULT_MAX_READS}; each is one Firestore read).
  --database-url=<url>    The Realtime Database URL. Default:
                          https://<project>-default-rtdb.firebaseio.com
  --help                  Show this text.
`);

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function readStoredMembers(rtdb, institutionId) {
  const base = rtdb.ref("members");
  const snap = institutionId
    ? await base.orderByChild("institutionId").equalTo(institutionId).get()
    : await base.get();
  return snap.val() ?? {};
}

async function main() {
  const opts = optsOrExit(
    parseSyncArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const { serviceAccount, databaseUrl } = projectKeyOrExit(opts);
  const app = initializeApp({
    credential: cert(serviceAccount),
    databaseURL: databaseUrl,
  });
  const firestore = getFirestore(app);
  const rtdb = getDatabase(app);

  console.log(`Project: ${opts.project}`);
  console.log(
    `Mode: ${opts.apply ? "APPLY (will write the records)" : "dry run (nothing will be changed)"}`,
  );
  console.log(
    `Scope: ${opts.institutionId ? "one institution" : "every account"}`,
  );

  // 1. Count first, so the read cost is known before it is spent.
  const users = opts.institutionId
    ? firestore
        .collection("users")
        .where("institutionId", "==", opts.institutionId)
    : firestore.collection("users");
  const count = (await users.count().get()).data().count;
  console.log(`Users documents in scope: ${count}`);
  const tooMany = readGuard(count, opts.maxReads);
  if (tooMany) fail(tooMany);

  // 2. Only the three fields the records come from.
  const docs = (await users.select("role", "institutionId", "status").get())
    .docs;
  const byUid = new Map(docs.map((d) => [d.id, d.data()]));

  // 3 and 4.
  const members = await readStoredMembers(rtdb, opts.institutionId);
  const plan = memberPlan({ users: byUid, members, complete: true });
  console.log(`Stored records in scope: ${Object.keys(members).length}`);
  console.log(`Already right: ${plan.unchanged}`);
  console.log(
    `To write (missing or different): ${Object.keys(plan.write).length}`,
  );
  console.log(
    `To remove (no users document, inactive or no role): ${plan.remove.length}`,
  );

  if (!opts.apply) {
    console.log("");
    console.log(
      "Dry run: nothing was changed. Re-run with --apply to write these changes.",
    );
    return;
  }
  // Admin SDK: not subject to the database rules.
  for (const update of planUpdates(plan)) await rtdb.ref().update(update);
  console.log("");
  console.log(
    `Wrote ${Object.keys(plan.write).length} and removed ${plan.remove.length} record(s).`,
  );
}

// The Realtime Database connection stays open after the work is done, so exit explicitly or the process never ends.
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`Failed: ${e.message}`);
    process.exit(1);
  });
