import { addDaysIso, inRangeIso } from "@/lib/isoDate";
import { MAX_AUDIT_DETAIL } from "@/lib/auditEntry";
import type { NonSchoolDayDocument } from "@/types/institution";
import type { SessionChange } from "@/lib/sessions";
import type { WizardHoliday } from "@/lib/academicCalendarLogic";
import { publicHolidayDocId } from "@/lib/publicHolidayDocs";

// A custom time block's dates (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 6): the rules behind Edit
// dates and "Dates differ" that need no database. The save is in blockDatesSave.ts.

export type DateRange = { startDate: string; endDate: string };

/** The spans a new range takes away from the old one: before its start and after its end. */
export function removedRanges(old: DateRange, next: DateRange): DateRange[] {
  const spans: DateRange[] = [];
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

/** Whether a new range adds days the old one didn't have, so its public holidays need a review. */
export function addsDays(old: DateRange, next: DateRange): boolean {
  return next.startDate < old.startDate || next.endDate > old.endDate;
}

/** A block whose year doc and term doc disagree on its dates (ISSUES_AND_GAPS item 96). */
export function datesDiffer(block: {
  year: DateRange;
  term: DateRange;
}): boolean {
  return (
    block.year.startDate !== block.term.startDate ||
    block.year.endDate !== block.term.endDate
  );
}

type StoredDayOff = Pick<
  NonSchoolDayDocument,
  "type" | "date" | "startDate" | "endDate" | "reason" | "holidayKey"
> & { id: string };

/**
 * The block's days off that lie wholly outside the new dates, which stop counting there. The ones an admin added may
 * be deleted with the save; a holiday from the rules can't be deleted (PUBLIC_HOLIDAYS_SPEC.md H9), so it is kept and
 * counts again if the block grows back over it.
 */
export function daysOffOutside<D extends StoredDayOff>(
  days: D[],
  next: DateRange,
): { deletable: D[]; kept: D[] } {
  const outside = days.filter((d) => {
    const start = d.type === "range" ? d.startDate : d.date;
    const end = d.type === "range" ? d.endDate : d.date;
    return !!start && !!end && (end < next.startDate || start > next.endDate);
  });
  return {
    deletable: outside.filter((d) => !d.holidayKey),
    kept: outside.filter((d) => !!d.holidayKey),
  };
}

/**
 * The public holidays Edit dates lists for a longer block: those of the days the old (year) range didn't cover. A day
 * already stored is left out, matched by its date or by a rule holiday's fixed id, so a holiday kept from an earlier
 * shrink, turned off, or moved to another date by an admin is never written over. A holiday the admin adds in the
 * list (no rule key) always stays.
 */
export function holidaysToReview(
  rows: WizardHoliday[],
  covered: DateRange,
  stored: { id: string; date?: string; startDate?: string }[],
  yearId: string,
): WizardHoliday[] {
  const dates = new Set(stored.map((d) => d.date ?? d.startDate));
  const ids = new Set(stored.map((d) => d.id));
  return rows.filter((h) => {
    if (!h.key) return true;
    const id = h.rule
      ? publicHolidayDocId(yearId, h.key, h.rule.statutoryDate)
      : null;
    return (
      !inRangeIso(h.isoDate, covered.startDate, covered.endDate) &&
      !dates.has(h.isoDate) &&
      !(id && ids.has(id))
    );
  });
}

/**
 * The Terms list's Edit saves a time block's term with its year, but can't list the public holidays of added days, so
 * dates that add days to the year (a longer block, or a drifted one matched to a wider term) are sent to Edit dates
 * (SESSION_CHANGES_SPEC.md 6.1). Null when the form may save.
 */
export function termFormRefusal(
  year: DateRange,
  next: DateRange,
): string | null {
  return addsDays(year, next)
    ? "These dates add days to the time block. Use Edit dates on the Academic Calendar, so the public holidays of the added days can be checked."
    : null;
}

/** A saved register on a date the new range leaves out, named by class and subject (no student names). */
export type RegisterOutside = {
  className: string;
  subjectName?: string;
  date: string;
};

/** How far past a block's end a moved or added session may run (SC18). */
const MAX_DAYS_PAST_END = 120;

/**
 * Why the new dates can't be saved: a saved register would fall outside them, or a session change would be stranded:
 * its original date outside them, or its new date before the start or more than `daysPastEnd` days past the end (120
 * for a custom block, SC18; 0 for a standard term, which can't run past). Empty when the dates may be saved. A
 * subject-end doc needs no check of its own: its date is a change's new date.
 */
export function blockDatesRefusals({
  registersOutside,
  sessionChanges = [],
  next,
  daysPastEnd = MAX_DAYS_PAST_END,
}: {
  registersOutside: RegisterOutside[];
  sessionChanges?: Pick<SessionChange, "kind" | "originalDate" | "newDate">[];
  next: DateRange;
  daysPastEnd?: number;
}): string[] {
  const lines = registersOutside.map(
    (r) =>
      `${r.subjectName ? `${r.subjectName} with ${r.className}` : r.className} has a saved register on ${shortDate(r.date)}, outside the new dates.`,
  );
  const latest = addDaysIso(next.endDate, daysPastEnd);
  for (const c of sessionChanges) {
    if (
      c.originalDate &&
      !inRangeIso(c.originalDate, next.startDate, next.endDate)
    )
      lines.push(
        `A session change on ${shortDate(c.originalDate)} would fall outside the new dates.`,
      );
    else if (c.newDate && (c.newDate < next.startDate || c.newDate > latest))
      lines.push(
        `A session moved to ${shortDate(c.newDate)} would fall outside the new dates.`,
      );
  }
  return lines;
}

/**
 * The subject-end docs a new block end reaches or passes (section 6.1 step 5): their sessions no longer run past the
 * end, so the same save deletes them.
 */
export function subjectEndsReached<T extends { endDate: string }>(
  ends: T[],
  nextEnd: string,
): T[] {
  return ends.filter((e) => e.endDate <= nextEnd);
}

/** "5 Oct 2026". */
export function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "5 Oct–14 Dec 2026", or "5 Oct 2026–9 Jan 2027" across a year. */
export function shortRange(range: DateRange): string {
  const end = shortDate(range.endDate);
  if (range.startDate.slice(0, 4) !== range.endDate.slice(0, 4))
    return `${shortDate(range.startDate)}–${end}`;
  return `${shortDate(range.startDate).replace(/ \d{4}$/, "")}–${end}`;
}

/** The Audit Log line (section 5.5): "Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026". */
export function blockDatesAuditDetail(
  name: string,
  old: DateRange,
  next: DateRange,
): string {
  const detail = `${name}: ${shortRange(old)} → ${shortRange(next)}`;
  return detail.length > MAX_AUDIT_DETAIL
    ? `${detail.slice(0, MAX_AUDIT_DETAIL - 1)}…`
    : detail;
}

function minIso(a: string, b: string): string {
  return a < b ? a : b;
}

function maxIso(a: string, b: string): string {
  return a > b ? a : b;
}
