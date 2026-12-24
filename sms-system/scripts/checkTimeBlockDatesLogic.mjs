// The decisions of check-time-block-dates.mjs (SESSION_CHANGES_SPEC.md section 6.3, SC13–SC15), kept free of Firebase
// so they can be tested. A custom time block is a year doc plus a term doc; this finds pairs whose dates differ, years
// with no term and terms with no year. The date helpers repeat src/lib/blockDates.ts, src/lib/isoDate.ts and
// termStatusFor in src/lib/academicCalendarLogic.ts, because scripts can't import TypeScript;
// checkTimeBlockDates.test.ts keeps them in step.

export { inBatches } from "./cleanupPasswordRequestsLogic.mjs";

export const DEFAULT_MAX_READS = 5000;
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const VALUE_FLAGS = {
  "--key": "keyPath",
  "--project": "project",
  "--institution-id": "institutionId",
  "--max-reads": "maxReads",
};
const MAX_AUDIT_DETAIL = 300;

/** The collections that name a block by its year, not its term (the academicYearId kinds of src/lib/blockUse.ts). */
export const YEAR_USE_COLLECTIONS = [
  "generalAttendance",
  "subjectAttendance",
  "attendanceSummaries",
  "studentActivities",
  "studentResponsibilities",
  "reportCardComments",
  "enrollmentRegistrations",
];

/** Parses the flags. Returns { opts } | { help: true } | { error }. */
export function parseCheckArgs(argv) {
  const opts = {
    keyPath: null,
    project: null,
    apply: false,
    institutionId: null,
    maxReads: DEFAULT_MAX_READS,
    useYear: [],
  };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return { help: true };
    const error = takeArg(opts, arg);
    if (error) return { error };
  }
  const error = invalidOpts(opts);
  return error ? { error } : { opts };
}

/** Puts one flag into `opts`; returns why it is refused, or null. */
function takeArg(opts, arg) {
  if (arg === "--apply") {
    opts.apply = true;
    return null;
  }
  const [flag, ...rest] = arg.split("=");
  const value = rest.join("=");
  if (rest.length === 0) return `Unrecognized argument: ${arg}`;
  if (flag === "--use-year") {
    if (!ID_RE.test(value)) return "--use-year must name a term id.";
    opts.useYear.push(value);
    return null;
  }
  const field = VALUE_FLAGS[flag];
  if (!field) return `Unrecognized argument: ${arg}`;
  opts[field] = field === "maxReads" ? Number(value) : value;
  return null;
}

function invalidOpts(opts) {
  if (!opts.keyPath || !opts.project)
    return "Both --key and --project are required.";
  if (opts.institutionId !== null && !ID_RE.test(opts.institutionId))
    return "--institution-id must be a single institution id.";
  if (!Number.isInteger(opts.maxReads) || opts.maxReads < 1)
    return "--max-reads must be a whole number of at least 1.";
  return null;
}

/** Why a run must stop before reading a school's years and terms, or null. Each document costs one read. */
export function readGuard(count, maxReads) {
  return count > maxReads
    ? `This run would read ${count} year and term documents, above --max-reads=${maxReads}. Run one school at a time with --institution-id, or raise --max-reads.`
    : null;
}

/**
 * Pairs each year with the terms that name it. Rows are { id, ...fields }. Returns the pairs (one year, one term), the
 * years with no term, the years with several (from before the school chose custom mode) and the terms outside every
 * block (no academicYearId, or a year that doesn't exist).
 */
export function pairBlocks(years, terms) {
  const yearIds = new Set(years.map((y) => y.id));
  const byYear = new Map(years.map((y) => [y.id, []]));
  const outside = [];
  for (const term of terms) {
    const yearId = term.academicYearId;
    if (typeof yearId === "string" && yearIds.has(yearId))
      byYear.get(yearId).push(term);
    else outside.push(term);
  }
  const pairs = [];
  const termless = [];
  const shared = [];
  for (const year of years) {
    const own = byYear.get(year.id);
    if (own.length === 0) termless.push(year);
    else if (own.length === 1) pairs.push({ year, term: own[0] });
    else shared.push({ year, terms: own });
  }
  return { pairs, termless, shared, outside };
}

/** The date `days` after `iso` (negative for before). */
export function addDaysIso(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const minIso = (a, b) => (a < b ? a : b);
const maxIso = (a, b) => (a > b ? a : b);

/** The spans a new range takes away from the old one: before its start and after its end. */
export function removedRanges(old, next) {
  const spans = [];
  if (next.startDate > old.startDate)
    spans.push({
      startDate: old.startDate,
      endDate: minIso(addDaysIso(next.startDate, -1), old.endDate),
    });
  if (next.endDate < old.endDate)
    spans.push({
      startDate: maxIso(addDaysIso(next.endDate, 1), old.startDate),
      endDate: old.endDate,
    });
  return spans.filter((s) => s.startDate <= s.endDate);
}

/** Whether a new range adds days the old one didn't have. */
export function addsDays(old, next) {
  return next.startDate < old.startDate || next.endDate > old.endDate;
}

/** Whether a block's year doc and term doc disagree on its dates. */
export function datesDiffer({ year, term }) {
  return year.startDate !== term.startDate || year.endDate !== term.endDate;
}

/** A term's status for its dates. */
export function termStatusFor(startDate, endDate, todayISO) {
  return endDate < todayISO
    ? "completed"
    : startDate <= todayISO
      ? "active"
      : "upcoming";
}

/** Today in Jamaica (UTC-5, no daylight saving), as the app's todayIso. */
export function jamaicaTodayIso(now = new Date()) {
  return new Date(now.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
}

/** "5 Oct 2026". */
export function shortDate(iso) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "5 Oct–14 Dec 2026", or "5 Oct 2026–9 Jan 2027" across a year. */
export function shortRange(range) {
  const end = shortDate(range.endDate);
  if (range.startDate.slice(0, 4) !== range.endDate.slice(0, 4))
    return `${shortDate(range.startDate)}–${end}`;
  return `${shortDate(range.startDate).replace(/ \d{4}$/, "")}–${end}`;
}

/** The Audit Log detail of a block-date edit, as the app writes it (blockDatesAuditDetail). */
export function auditDetail(name, before, next) {
  const detail = `${name}: ${shortRange(before)} → ${shortRange(next)}`;
  return detail.length > MAX_AUDIT_DETAIL
    ? `${detail.slice(0, MAX_AUDIT_DETAIL - 1)}…`
    : detail;
}

const range = (d) => ({ startDate: d.startDate, endDate: d.endDate });

/** Whether `s` is an ISO date (YYYY-MM-DD). */
export function isIsoDate(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

const hasDates = (d) => isIsoDate(d.startDate) && isIsoDate(d.endDate);

/**
 * What to do with a pair. By default the year takes the term's dates (registers follow the term), unless that makes the
 * year longer: its added days' public holidays need Make them match in the app. With useYear the term takes the year's
 * dates, unless a saved register falls in the days it loses or its end moves while it has assignments (Edit dates
 * moves them). `registersOutside` and `assignmentCount` are only read for useYear. From SC-C, a session change or
 * subject end outside the new dates also needs the app.
 * Returns { action: "none" | "write-year" | "write-term" | "needs-app", before?, next?, reason? }.
 */
export function pairPlan({
  year,
  term,
  useYear = false,
  registersOutside = 0,
  assignmentCount = 0,
}) {
  if (![year, term].every(hasDates))
    return { action: "needs-app", reason: "a date is missing" };
  if (!datesDiffer({ year, term })) return { action: "none" };
  if (!useYear) {
    const next = range(term);
    if (addsDays(range(year), next))
      return {
        action: "needs-app",
        next,
        reason:
          "the year would get longer; Make them match lists the public holidays of the added days",
      };
    return { action: "write-year", before: range(year), next };
  }
  const next = range(year);
  if (registersOutside > 0)
    return {
      action: "needs-app",
      next,
      reason: "a saved register falls outside the year's dates",
    };
  if (assignmentCount > 0 && next.endDate !== term.endDate)
    return {
      action: "needs-app",
      next,
      reason: "the term's end would move; Edit dates moves its assignments",
    };
  return { action: "write-term", before: range(term), next };
}

/**
 * The programmes the public registration list should offer after this run: every active year, as the app's
 * RegistrationDirectoryToggle builds them, less the years the run deletes and with the dates it gives a year.
 * `yearDates` maps a year id to its new { startDate, endDate }.
 */
export function openBlocksAfter(years, { deleted = [], yearDates = {} } = {}) {
  return years
    .filter((y) => y.status === "active" && !deleted.includes(y.id))
    .map((y) => ({
      academicYearId: y.id,
      name: y.name ?? y.id,
      startDate: yearDates[y.id]?.startDate ?? y.startDate,
      endDate: yearDates[y.id]?.endDate ?? y.endDate,
    }));
}

const blockKey = (x) =>
  `${x.academicYearId}|${x.name}|${x.startDate}|${x.endDate}`;

/** Whether two lists offer the same programmes, in any order (as the app's keep-fresh compares them). */
export function sameOpenBlocks(a, b) {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(blockKey));
  return b.every((x) => keys.has(blockKey(x)));
}

/**
 * What to do with a school's public registration list. Nothing when it has no entry, takes no registrations or already
 * matches; an update to the new list; or the app, when no time block stays open (the app leaves the list then too).
 */
export function directoryPlan(entry, blocks) {
  if (!entry || entry.acceptingRegistrations !== true)
    return { action: "none" };
  if (sameOpenBlocks(entry.openTimeBlocks ?? [], blocks))
    return { action: "none" };
  if (blocks.length === 0)
    return {
      action: "needs-app",
      reason: "no time block is open; an admin turns registrations off",
    };
  return { action: "update", openTimeBlocks: blocks };
}

/** The report's verb for a fix: "will" when the run writes (--apply), "would" in a dry run. */
export function fixVerb(apply) {
  return apply ? "will" : "would";
}

/** A year with no term: deleted with its days off only when no record names it (SC14). `usedBy` lists collections. */
export function termlessYearPlan(usedBy, dayCount) {
  return usedBy.length > 0
    ? { action: "keep", usedBy }
    : { action: "delete", dayCount };
}
