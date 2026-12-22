#!/usr/bin/env node
/**
 * Gives every school's public registration_directory entry the small copy of its logo that the login page shows
 * (at most 128 px across, WebP) and the fingerprint of the full logo it was made from (logoSource). The app makes
 * these copies whenever a logo is saved or the registration switch runs (src/lib/directoryLogo.ts); this script
 * covers the schools saved before that, so they need not re-save their logos.
 *
 * It:
 *   1. counts the institutions in scope (one aggregation read) and refuses above --max-reads;
 *   2. reads them (one read each) and their directory entries (one read each);
 *   3. makes each copy on this computer with sharp, which costs no Firebase reads or writes;
 *   4. reports, and with --apply writes:
 *        - a new copy and fingerprint into each entry whose fingerprint does not match the school's logo;
 *        - a new entry, not taking registrations, ONLY for a school named with --create (the same fields the New
 *          Institution form writes, plus the logo copy).
 * A school without an entry is listed, never given one unasked: some lack one on purpose. disable-seed-accounts.mjs
 * removed the bulk-seed school's entry to take it off the public login page, and delete-real-institution.mjs
 * removes a school's entry first and the school last, over several days. Read the dry run's "No entry" list, then
 * name with --create only the schools that should appear on the login page.
 * The documents _placeholder, _platform and master are not schools and are left out. A named school with no name is
 * reported and skipped. Idempotent: a second run finds nothing to do.
 *
 * ONE-TIME: run it once after the logo copy is deployed; then delete it (scripts/README.md).
 *
 * DRY RUN BY DEFAULT: nothing is written without --apply. The report lists school ids and names (no people).
 *
 * Usage:
 *   node scripts/backfill-directory-logos.mjs --key=<path> --project=<id> [--apply] [--institution-id=<id>]
 *        [--create=<id>[,<id>]] [--max-reads=1000]
 *
 * Never commit the key (see .gitignore).
 */

import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import sharp from "sharp";
import {
  DIRECTORY_LOGO_PX,
  DIRECTORY_LOGO_QUALITY,
  UPDATED_BY,
  chooseCopy,
  logoFingerprint,
  parseBackfillArgs,
  parseDataUrl,
  planDirectoryLogos,
  readGuard,
  toDataUrl,
} from "./directoryLogosLogic.mjs";
import {
  optsOrExit,
  projectKeyOrExit,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage: node scripts/backfill-directory-logos.mjs --key=<path> --project=<id> [options]

  --key=<path>            Service-account JSON key. Required.
  --project=<id>          The Firebase project id you expect to change. Must equal
                          the project_id inside the key file, or the script refuses.
  --apply                 Write the changes. Without it the script only reports (dry run).
  --institution-id=<id>   Only this school.
  --create=<id>[,<id>]    Also create an entry, not taking registrations, for these
                          schools if they have none. Without it, a school with no entry
                          is only listed (some are hidden from the login page on purpose).
  --max-reads=<n>         Refuse when more institution documents than this would be read
                          (default 1000; each is one Firestore read, and so is each entry).
  --help                  Show this text.
`);

const kb = (text) => `${(text.length / 1024).toFixed(1)} KB`;

/** The directory copy of a logo: a data URL is redrawn with sharp; a link, or a logo sharp cannot read, stays as it is. */
async function makeCopy(logoUrl) {
  if (!logoUrl) return { logoUrl: null, note: "no logo" };
  const parsed = parseDataUrl(logoUrl);
  if (!parsed) return { logoUrl, note: "not a data URL, copied as it is" };
  try {
    const bytes = await sharp(parsed.bytes)
      .resize(DIRECTORY_LOGO_PX, DIRECTORY_LOGO_PX, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: Math.round(DIRECTORY_LOGO_QUALITY * 100) })
      .toBuffer();
    const copy = chooseCopy(logoUrl, toDataUrl("image/webp", bytes));
    return { logoUrl: copy, note: `${kb(logoUrl)} -> ${kb(copy)}` };
  } catch (e) {
    return {
      logoUrl,
      note: `could not be redrawn (${e.message}), copied as it is`,
    };
  }
}

async function readInstitutions(firestore, institutionId) {
  if (institutionId) {
    const snap = await firestore
      .collection("institutions")
      .doc(institutionId)
      .get();
    return snap.exists ? [{ id: snap.id, ...snap.data() }] : [];
  }
  const snap = await firestore
    .collection("institutions")
    .select("name", "logoUrl")
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function readEntries(firestore, institutionId) {
  const directory = firestore.collection("registration_directory");
  const docs = institutionId
    ? [await directory.doc(institutionId).get()].filter((d) => d.exists)
    : (await directory.select("name", "logoSource").get()).docs;
  return new Map(
    docs.map((d) => [
      d.id,
      { name: d.get("name"), logoSource: d.get("logoSource") },
    ]),
  );
}

/** Steps 1 and 2: counts, reads and plans. */
async function readPlan(firestore, opts) {
  // Count first, so the read cost is known before it is spent.
  const count = opts.institutionId
    ? 1
    : (await firestore.collection("institutions").count().get()).data().count;
  const tooMany = readGuard(count, opts.maxReads);
  if (tooMany) throw new Error(tooMany);
  const institutions = await readInstitutions(firestore, opts.institutionId);
  const entries = await readEntries(firestore, opts.institutionId);
  console.log(
    `Institution documents read: ${institutions.length}; directory entries read: ${entries.size}`,
  );
  return planDirectoryLogos({ institutions, entries, create: opts.create });
}

/** Step 3: the copy for each change, made in the dry run too so the report shows their sizes. */
async function makeCopies(plan) {
  const work = [
    ...plan.update.map((p) => ({ ...p, action: "update" })),
    ...plan.create.map((p) => ({ ...p, action: "create" })),
  ];
  for (const item of work) {
    const { logoUrl, note } = await makeCopy(item.logoUrl);
    item.copy = logoUrl;
    const label = item.action === "create" ? "Create entry" : "New logo copy";
    console.log(`${label}: ${item.id} (${item.name}): ${note}`);
  }
  return work;
}

/** Step 4. Admin SDK: not subject to firestore.rules. create() refuses an entry made since it was read. */
async function applyWork(firestore, work) {
  for (const item of work) {
    const ref = firestore.collection("registration_directory").doc(item.id);
    const fields = {
      logoUrl: item.copy,
      logoSource: logoFingerprint(item.logoUrl),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: UPDATED_BY,
    };
    if (item.action === "update") await ref.update(fields);
    else
      await ref.create({
        name: item.name,
        acceptingRegistrations: false,
        ...fields,
      });
  }
}

async function main() {
  const opts = optsOrExit(
    parseBackfillArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const { serviceAccount } = projectKeyOrExit(opts);
  const firestore = getFirestore(
    initializeApp({ credential: cert(serviceAccount) }),
  );

  console.log(`Project: ${opts.project}`);
  console.log(
    `Mode: ${opts.apply ? "APPLY (will write the entries)" : "dry run (nothing will be changed)"}`,
  );
  console.log(
    `Scope: ${opts.institutionId ? `institution ${opts.institutionId}` : "every institution"}`,
  );

  const plan = await readPlan(firestore, opts);
  console.log(`Already right: ${plan.unchanged}`);
  for (const m of plan.missing)
    console.log(
      `No entry (not created; name it with --create to add it): ${m.id} (${m.name})`,
    );
  for (const u of plan.unusedCreates)
    console.log(`--create ${u.id} not used: ${u.reason}`);
  for (const s of plan.skipped) console.log(`Skipped ${s.id}: ${s.reason}`);
  const work = await makeCopies(plan);
  console.log(
    `To update: ${plan.update.length}; to create: ${plan.create.length}`,
  );

  if (opts.apply) await applyWork(firestore, work);
  writeRunLog("backfill-directory-logos", opts.apply, {
    project: opts.project,
    unchanged: plan.unchanged,
    missing: plan.missing,
    unusedCreates: plan.unusedCreates,
    skipped: plan.skipped,
    work: work.map(({ id, name, action }) => ({ id, name, action })),
  });
  console.log(
    opts.apply
      ? `\nUpdated ${plan.update.length} and created ${plan.create.length} entries.`
      : "\nDry run: nothing was changed. Re-run with --apply to write these changes.",
  );
}

// Exit explicitly: the Firestore connection stays open after the work is done.
main().then(
  () => process.exit(0),
  (e) => {
    console.error(`Failed: ${e.message}`);
    process.exit(1);
  },
);
