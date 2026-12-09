// Which days are off, and why: the one check behind attendance counts, the Schedule, the next class and lesson plan
// warnings (PUBLIC_HOLIDAYS_SPEC.md, sections 6.1 and 12).
//
// Owns: reading a stored non-school day (`nonSchoolDays` doc) as a date range, and finding the day off that covers a
// date. One rule everywhere: a day counts only while it is turned on (`isActive === true`); a single day needs its
// `date`, a range needs both ends. Dates are 'YYYY-MM-DD' strings, so no time zone moves a day.
// Doesn't own: loading the days (useInstitutionAcademicCalendar), the holiday rules (publicHolidays.ts), or the words
// a calendar shows for a day off (PR C adds a shared label).

import { addDaysIso, inRangeIso, isIsoDateString } from "./isoDate";

/** The fields of a stored non-school day this module reads. */
export type NonSchoolDayLike = {
  type?: "single" | "range";
  date?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  isActive?: boolean;
};

/** A day off as a range of dates, both ends included, with the reason the school gave. */
export type NonSchoolRange = { start: string; end: string; reason: string };

/** The stored day as a range, or null when it is turned off, incomplete or not a real "YYYY-MM-DD" date. */
export function nonSchoolRangeOf(day: NonSchoolDayLike): NonSchoolRange | null {
  if (day.isActive !== true) return null;
  const reason = day.reason ?? "";
  const start = day.type === "range" ? day.startDate : day.date;
  const end = day.type === "range" ? day.endDate : day.date;
  if (!isIsoDateString(start) || !isIsoDateString(end) || start > end)
    return null;
  return { start, end, reason };
}

/** The reason of the first range that covers `iso`, or null when none does. */
export function nonSchoolReasonOn(
  iso: string,
  ranges: readonly NonSchoolRange[],
): string | null {
  return ranges.find((r) => inRangeIso(iso, r.start, r.end))?.reason ?? null;
}

// One lookup per list: the registers ask about every cell with the same list from the calendar hook.
const lookups = new WeakMap<
  readonly NonSchoolDayLike[],
  (iso: string) => NonSchoolRange | null
>();

// Ranges longer than this (a mistyped year, say) are checked by comparison instead of being expanded day by day.
const MAX_EXPANDED_DAYS = 400;

/**
 * A lookup from a date to the day off that covers it (the first one stored, when several overlap), or null. It
 * expands every range once per list, so a check over many dates (a term's expected sessions) stays cheap. Lists are
 * treated as unchanging, as the calendar hook's are.
 */
export function indexNonSchoolDays(
  days: readonly NonSchoolDayLike[],
): (iso: string) => NonSchoolRange | null {
  const cached = lookups.get(days);
  if (cached) return cached;
  const ranges = days
    .map(nonSchoolRangeOf)
    .filter((r): r is NonSchoolRange => r !== null);
  const byDate = new Map<string, NonSchoolRange>();
  const long: NonSchoolRange[] = [];
  for (const range of ranges) {
    if (range.end > addDaysIso(range.start, MAX_EXPANDED_DAYS)) {
      long.push(range);
      continue;
    }
    for (let iso = range.start; iso <= range.end; iso = addDaysIso(iso, 1)) {
      if (!byDate.has(iso)) byDate.set(iso, range);
    }
  }
  // Keep "the first one stored" when a long range comes before a short one that overlaps it.
  const lookup = (iso: string) => {
    const short = byDate.get(iso) ?? null;
    if (long.length === 0) return short;
    const first = ranges.find(
      (r) =>
        (r === short || long.includes(r)) && inRangeIso(iso, r.start, r.end),
    );
    return first ?? null;
  };
  lookups.set(days, lookup);
  return lookup;
}
