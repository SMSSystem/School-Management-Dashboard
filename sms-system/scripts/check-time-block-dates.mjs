#!/usr/bin/env node
/**
 * Checks the time blocks of custom-calendar schools (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md section 6.3,
 * SC13–SC15). A block is a year doc plus a term doc. Before SC-B1 and SC-B2 the Terms list could edit a term without its
 * year, delete a term without its year and create a term with no year (ISSUES_AND_GAPS items 96–98). This script:
 *   1. finds the custom-mode schools (or the one --institution-id), and counts their years and terms before reading;
 *   2. pairs each year with the term that names it;
 *   3. reports pairs whose dates differ, years with no term, years shared by several terms and terms outside every
 *      block;
 *   4. with --apply, gives a drifted year the term's dates (or, for a block named by --use-year, the term the year's
 *      dates), with a "Time block dates edited" Audit Log entry by "Admin Script", and deletes each year with no term
 *      that nothing names, with its days off;
 *   5. keeps the school's public registration list (registration_directory/{id}.openTimeBlocks, every active year) in
 *      step with those years, as Institution Profile does when an admin opens it.
 * A fix that needs a person is reported "needs the app": a year that would get longer (Make them match lists the
 * public holidays of the added days), a term that would lose a day with a saved register, or a term whose end would
 * move while it has assignments (Edit dates moves them). Shared years and terms outside every block are fixed in the
 * app too.
 *
 * DRY RUN BY DEFAULT: nothing is written without --apply. The report names blocks, never people.
 * Run it monthly (docs/maintenance/RECURRING_TASKS.md), against production only on the owner's word.
 *
 * Usage:
 *   node scripts/check-time-block-dates.mjs --key=<path> --project=<id> [--apply] [--institution-id=<id>]
 *        [--use-year=<termId> ...] [--max-reads=5000]
 *
 * Never commit the key (see .gitignore).
 */

import { initializeApp, cert } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import {
  YEAR_USE_COLLECTIONS,
  auditDetail,
  directoryPlan,
  fixVerb,
  inBatches,
  isIsoDate,
  jamaicaTodayIso,
  openBlocksAfter,
  pairBlocks,
  pairPlan,
  parseCheckArgs,
  readGuard,
  removedRanges,
  shortRange,
  termStatusFor,
  termlessYearPlan,
} from "./checkTimeBlockDatesLogic.mjs";
import {
  optsOrExit,
  projectKeyOrExit,
  usageExit,
  writeRunLog,
} from "./adminCli.mjs";

const printUsageAndExit = usageExit(`
Usage: node scripts/check-time-block-dates.mjs --key=<path> --project=<id> [options]

  --key=<path>            Service-account JSON key. Required.
  --project=<id>          The Firebase project id you expect to change. Must equal
                          the project_id inside the key file, or the script refuses.
  --apply                 Write the fixes. Without it the script only reports (dry run).
  --institution-id=<id>   Only this school (it must use time blocks).
  --use-year=<termId>     Fix this block with its year's dates instead of its term's.
                          A block is named by its term's id. Repeat for more blocks.
  --max-reads=<n>         Refuse when a school has more year and term documents than
                          this (default 5000; each is one Firestore read).
  --help                  Show this text.
`);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const countOf = async (query) => (await query.count().get()).data().count;
const rowsOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/** The custom-mode schools in scope: the one named, or every one. */
async function schoolsInScope(db, institutionId) {
  if (institutionId) {
    const snap = await db.collection("institutions").doc(institutionId).get();
    if (!snap.exists) fail(`No institution ${institutionId}.`);
    if (snap.get("calendarMode") !== "custom")
      fail(`Institution ${institutionId} doesn't use time blocks.`);
    return [institutionId];
  }
  const snap = await db
    .collection("institutions")
    .where("calendarMode", "==", "custom")
    .select()
    .get();
  return snap.docs.map((d) => d.id);
}

/** How many saved registers fall in the days the term would lose (as findRegistersOutside in the app), up to one each. */
async function registersOutside(school, term, next, subjects) {
  const spans = removedRanges(term, next);
  if (spans.length === 0) return 0;
  const classes = rowsOf(
    await school
      .collection("classes")
      .where("termId", "==", term.id)
      .select()
      .get(),
  );
  const checks = [];
  const hit = async (query) => !(await query.limit(1).select().get()).empty;
  for (const cls of classes) {
    for (const span of spans) {
      checks.push(
        hit(
          school
            .collection("generalAttendance")
            .where("classId", "==", cls.id)
            .where("date", ">=", span.startDate)
            .where("date", "<=", span.endDate),
        ),
      );
      const ofClass = subjects.filter(
        (s) =>
          s.classScope === "institution" ||
          (Array.isArray(s.classIds) && s.classIds.includes(cls.id)),
      );
      for (const subject of ofClass)
        checks.push(
          hit(
            school
              .collection("subjectAttendance")
              .where("subjectId", "==", subject.id)
              .where("classId", "==", cls.id)
              .where("sessionDate", ">=", span.startDate)
              .where("sessionDate", "<=", span.endDate),
          ),
        );
    }
  }
  return (await Promise.all(checks)).filter(Boolean).length;
}

/** Plans one drifted pair. Only a --use-year block reads registers and assignments. */
async function planPair(school, pair, useYear, loadSubjects) {
  const { year, term } = pair;
  if (!useYear) return pairPlan({ year, term });
  const next = { startDate: year.startDate, endDate: year.endDate };
  const outside = await registersOutside(
    school,
    term,
    next,
    await loadSubjects(),
  );
  const assignmentCount =
    next.endDate === term.endDate
      ? 0
      : await countOf(
          school.collection("assignments").where("termId", "==", term.id),
        );
  return pairPlan({
    year,
    term,
    useYear: true,
    registersOutside: outside,
    assignmentCount,
  });
}

/** Plans one year with no term: the year collections that name it, and its days off. */
async function planTermless(school, year) {
  const used = await Promise.all(
    YEAR_USE_COLLECTIONS.map(
      async (name) =>
        !(
          await school
            .collection(name)
            .where("academicYearId", "==", year.id)
            .limit(1)
            .select()
            .get()
        ).empty,
    ),
  );
  const usedBy = YEAR_USE_COLLECTIONS.filter((_, i) => used[i]);
  const dayCount = await countOf(
    school.collection("nonSchoolDays").where("academicYearId", "==", year.id),
  );
  return termlessYearPlan(usedBy, dayCount);
}

/** The school's public registration list after this run's fixes: one read of its entry. */
async function planDirectory(db, institutionId, years, pairs, termless) {
  const entry = await db
    .collection("registration_directory")
    .doc(institutionId)
    .get();
  const yearDates = Object.fromEntries(
    pairs
      .filter((p) => p.plan.action === "write-year")
      .map((p) => [p.year.id, p.plan.next]),
  );
  const deleted = termless
    .filter((t) => t.plan.action === "delete")
    .map((t) => t.year.id);
  return directoryPlan(
    entry.exists ? entry.data() : null,
    openBlocksAfter(years, { deleted, yearDates }),
  );
}

/** Reads and plans one school. */
async function planSchool(db, institutionId, opts) {
  const school = db.collection("institutions").doc(institutionId);
  const docs =
    (await countOf(school.collection("academicYears"))) +
    (await countOf(school.collection("terms")));
  const tooMany = readGuard(docs, opts.maxReads);
  if (tooMany) fail(`${institutionId}: ${tooMany}`);

  const years = rowsOf(
    await school
      .collection("academicYears")
      .select("name", "startDate", "endDate", "status")
      .get(),
  );
  const terms = rowsOf(
    await school
      .collection("terms")
      .select("name", "startDate", "endDate", "academicYearId")
      .get(),
  );
  const blocks = pairBlocks(years, terms);
  let subjects = null;
  const loadSubjects = async () =>
    (subjects ??= rowsOf(
      await school
        .collection("subjects")
        .select("classScope", "classIds")
        .get(),
    ));

  const pairs = [];
  for (const pair of blocks.pairs) {
    const useYear = opts.useYear.includes(pair.term.id);
    const plan = await planPair(school, pair, useYear, loadSubjects);
    if (plan.action !== "none") pairs.push({ ...pair, useYear, plan });
  }
  const termless = [];
  for (const year of blocks.termless)
    termless.push({ year, plan: await planTermless(school, year) });
  return {
    institutionId,
    named: blocks.pairs.map((p) => p.term.id),
    pairs,
    termless,
    directory: await planDirectory(db, institutionId, years, pairs, termless),
    shared: blocks.shared,
    outside: blocks.outside,
  };
}

const label = (d) => `"${d.name ?? "(no name)"}" (${d.id})`;
const rangeText = (d) =>
  isIsoDate(d.startDate) && isIsoDate(d.endDate)
    ? shortRange(d)
    : "a date is missing";

function printPair({ year, term, useYear, plan }, verb) {
  console.log(`  Dates differ: ${label(term)}`);
  console.log(`    registers (term): ${rangeText(term)}`);
  console.log(`    days off (year):  ${rangeText(year)}`);
  console.log(
    plan.action === "needs-app"
      ? `    needs the app: ${plan.reason}`
      : `    ${verb} use: ${useYear ? "year" : "term"} (${shortRange(plan.next)})`,
  );
}

function printTermless({ year, plan }, verb) {
  console.log(
    plan.action === "keep"
      ? `  Year with no term ${label(year)}: kept, in use by ${plan.usedBy.join(", ")}`
      : `  Year with no term ${label(year)}: ${verb} delete (with ${plan.dayCount} day(s) off)`,
  );
}

function printSchool(r, verb) {
  console.log("");
  console.log(`School ${r.institutionId}:`);
  r.pairs.forEach((pair) => printPair(pair, verb));
  r.termless.forEach((t) => printTermless(t, verb));
  for (const { year, terms } of r.shared)
    console.log(
      `  Year shared by ${terms.length} terms ${label(year)}: fix in the app`,
    );
  for (const term of r.outside)
    console.log(`  Term outside every block ${label(term)}: fix in the app`);
  printDirectory(r.directory, verb);
  const found =
    r.pairs.length + r.termless.length + r.shared.length + r.outside.length;
  if (found === 0 && r.directory.action === "none")
    console.log("  No blocks need a fix.");
}

function printDirectory(plan, verb) {
  if (plan.action === "update")
    console.log(
      `  Registration list out of date: ${verb} update (${plan.openTimeBlocks.length} programme(s))`,
    );
  else if (plan.action === "needs-app")
    console.log(`  Registration list out of date: ${plan.reason}`);
}

/** One batch per fixed pair: the doc and its Audit Log entry. */
async function applyPair(db, institutionId, { year, term, plan }) {
  const school = db.collection("institutions").doc(institutionId);
  const batch = db.batch();
  const { next } = plan;
  if (plan.action === "write-year")
    batch.update(school.collection("academicYears").doc(year.id), next);
  else
    batch.update(school.collection("terms").doc(term.id), {
      ...next,
      status: termStatusFor(next.startDate, next.endDate, jamaicaTodayIso()),
    });
  const name = term.name ?? year.name ?? term.id;
  batch.set(school.collection("audit_log").doc(), {
    eventType: "time_block_dates_edit",
    detail: auditDetail(name, plan.before, next),
    targetUid: term.id,
    targetName: name,
    performedBy: "script:check-time-block-dates",
    performedByName: "Admin Script",
    timestamp: new Date().toISOString(),
    recordedAt: FieldValue.serverTimestamp(),
    institutionId,
  });
  await batch.commit();
}

/** Deletes a year with no term and its days off, at most 500 deletes a batch. */
async function deleteTermless(db, institutionId, year) {
  const school = db.collection("institutions").doc(institutionId);
  const days = await school
    .collection("nonSchoolDays")
    .where("academicYearId", "==", year.id)
    .select()
    .get();
  const refs = [
    ...days.docs.map((d) => d.ref),
    school.collection("academicYears").doc(year.id),
  ];
  for (const group of inBatches(refs)) {
    const batch = db.batch();
    group.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  return days.size;
}

/** Rewrites only the programmes of the school's registration list (Admin SDK: not subject to the rules). */
async function updateDirectory(db, institutionId, openTimeBlocks) {
  await db.collection("registration_directory").doc(institutionId).update({
    openTimeBlocks,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: "script:check-time-block-dates",
  });
}

/** A school's result for the run log: ids and actions only. */
function logOf(r) {
  return {
    institutionId: r.institutionId,
    pairs: r.pairs.map((p) => ({
      termId: p.term.id,
      yearId: p.year.id,
      action: p.plan.action,
      next: p.plan.next,
    })),
    termless: r.termless.map((t) => ({ yearId: t.year.id, ...t.plan })),
    shared: r.shared.map((s) => s.year.id),
    outside: r.outside.map((t) => t.id),
    directory: r.directory.action,
  };
}

/** Writes every fix the plans allow: the drifted pairs, then the unused years with no term. */
async function applyAll(db, results) {
  let fixed = 0;
  let deleted = 0;
  let lists = 0;
  for (const r of results) {
    for (const pair of r.pairs.filter((p) => p.plan.action !== "needs-app")) {
      await applyPair(db, r.institutionId, pair);
      fixed++;
    }
    for (const { year } of r.termless.filter(
      (t) => t.plan.action === "delete",
    )) {
      await deleteTermless(db, r.institutionId, year);
      deleted++;
    }
    if (r.directory.action === "update") {
      await updateDirectory(db, r.institutionId, r.directory.openTimeBlocks);
      lists++;
    }
  }
  return { fixed, deleted, lists };
}

async function main() {
  const opts = optsOrExit(
    parseCheckArgs(process.argv.slice(2)),
    printUsageAndExit,
  );
  const { serviceAccount } = projectKeyOrExit(opts);
  const db = getFirestore(initializeApp({ credential: cert(serviceAccount) }));

  console.log(`Project: ${opts.project}`);
  console.log(
    `Mode: ${opts.apply ? "APPLY (will write the fixes)" : "dry run (nothing will be changed)"}`,
  );
  const ids = await schoolsInScope(db, opts.institutionId);
  console.log(`Schools with time blocks in scope: ${ids.length}`);

  const results = [];
  for (const id of ids) results.push(await planSchool(db, id, opts));
  const named = new Set(results.flatMap((r) => r.named));
  const unknown = opts.useYear.filter((id) => !named.has(id));
  if (unknown.length > 0)
    fail(
      `--use-year names no block's term: ${unknown.join(", ")}. Nothing was changed.`,
    );
  const verb = fixVerb(opts.apply);
  results.forEach((r) => printSchool(r, verb));

  const log = results.map(logOf);

  if (!opts.apply) {
    console.log("");
    console.log(
      'Dry run: nothing was changed. Re-run with --apply to write the fixes listed as "would".',
    );
    writeRunLog("check-time-block-dates", false, { schools: log });
    return;
  }

  const { fixed, deleted, lists } = await applyAll(db, results);
  console.log("");
  console.log(
    `Fixed ${fixed} block(s), deleted ${deleted} year(s) with no term and updated ${lists} registration list(s).`,
  );
  writeRunLog("check-time-block-dates", true, {
    schools: log,
    fixed,
    deleted,
    lists,
  });
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`Failed: ${e.message}`);
    process.exit(1);
  });
