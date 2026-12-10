// Which days are off, and why: the one check behind attendance counts, the Schedule, the next class and lesson plan
// warnings (PUBLIC_HOLIDAYS_SPEC.md, sections 6.1 and 12).
//
// Owns: reading a stored non-school day (`nonSchoolDays` doc) as a date range, and finding the day off that covers a
// date. One rule everywhere: a day counts only while it is turned on (`isActive === true`); a single day needs its
// `date`, a range needs both ends. Dates are 'YYYY-MM-DD' strings, so no time zone moves a day.
// Also owns the words every calendar shows for a day off (`nonSchoolLabel`, PR C1, spec section 8): "Public holiday:
// National Labour Day (observed)" or "School closed: Sports Day", and the next days off (`upcomingDaysOff`).
// Doesn't own: loading the days (useInstitutionAcademicCalendar), the holiday rules (publicHolidays.ts), or the icon
// (components/DayOffIcon.tsx).

import { addDaysIso, inRangeIso, isIsoDateString } from "./isoDate";

/** The fields of a stored non-school day this module reads. */
export type NonSchoolDayLike = {
  type?: "single" | "range";
  date?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  isActive?: boolean;
  source?: string;
  /** Set on a public holiday moved off a weekend (PUBLIC_HOLIDAYS_SPEC.md 6.2). */
  statutoryDate?: string;
};

/** A public holiday, or a day the school closed (anything else, older docs without a source included). */
export type DayOffKind = "public" | "closure";

/** A day off as a range of dates, both ends included, with the reason the school gave. */
export type NonSchoolRange = {
  start: string;
  end: string;
  reason: string;
  /** Read as "closure" when missing. */
  kind?: DayOffKind;
  /** A public holiday moved off a weekend. */
  observed?: boolean;
};

/** The stored day as a range, or null when it is turned off, incomplete or not a real "YYYY-MM-DD" date. */
export function nonSchoolRangeOf(day: NonSchoolDayLike): NonSchoolRange | null {
  if (day.isActive !== true) return null;
  const reason = day.reason ?? "";
  const start = day.type === "range" ? day.startDate : day.date;
  const end = day.type === "range" ? day.endDate : day.date;
  if (!isIsoDateString(start) || !isIsoDateString(end) || start > end)
    return null;
  return {
    start,
    end,
    reason,
    kind: day.source === "public_holiday" ? "public" : "closure",
    observed: !!day.statutoryDate,
  };
}

/** Every active day off of the active year and, in custom mode, of every active time block, as ranges. */
export function activeDaysOff(
  nonSchoolDays: readonly NonSchoolDayLike[],
  byTermId: Record<string, readonly NonSchoolDayLike[]>,
): NonSchoolRange[] {
  return [...nonSchoolDays, ...Object.values(byTermId).flat()]
    .map(nonSchoolRangeOf)
    .filter((r): r is NonSchoolRange => r !== null);
}

const OBSERVED = "(observed)";

/** "Public holiday: National Labour Day (observed)" or "School closed: Sports Day"; the kind alone without a name. */
export function nonSchoolLabel(range: NonSchoolRange): string {
  const kind = range.kind === "public" ? "Public holiday" : "School closed";
  let name = range.reason.trim();
  if (name && range.observed && !name.endsWith(OBSERVED))
    name = `${name} ${OBSERVED}`;
  return name ? `${kind}: ${name}` : kind;
}

/** The label inside a longer sentence or list: "public holiday: National Labour Day (observed)". */
export function nonSchoolLabelInline(range: NonSchoolRange): string {
  const label = nonSchoolLabel(range);
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/**
 * The next `count` days off from `today` (a day off already under way included), earliest first, each listed once even
 * when overlapping time blocks hold their own copy of it.
 */
export function upcomingDaysOff(
  ranges: readonly NonSchoolRange[],
  today: string,
  count: number,
): NonSchoolRange[] {
  const seen = new Set<string>();
  return ranges
    .filter((r) => r.end >= today)
    .sort(
      (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
    )
    .filter((r) => {
      const key = `${r.start}|${r.end}|${nonSchoolLabel(r)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, count);
}

/** The first range that covers `iso`, or null when none does. */
export function nonSchoolRangeOn(
  iso: string,
  ranges: readonly NonSchoolRange[],
): NonSchoolRange | null {
  return ranges.find((r) => inRangeIso(iso, r.start, r.end)) ?? null;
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
