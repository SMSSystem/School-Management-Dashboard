// What a holiday change touches in attendance (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md 5 and 7.4, H5, H6, H11).
//
// Owns: the dates the register check (H6) reads, the terms a change falls in (H5), and the warning's words.
// Doesn't own: the reads (holidayAttendanceChecks.ts) or the writes (nonSchoolDaysSave.ts). Pure, with no Firebase
// imports.

import { addDaysIso } from "./isoDate";
import { formatHolidayDate } from "./holidayManagerLogic";

/** The register check reads at most this many dates for one change. */
const MAX_DATES_CHECKED = 31;

export type DateSpan = { start: string; end: string };

/** The dates a stored or entered day off covers: one date, or a range. */
export function spanOf(d: {
  type?: "single" | "range";
  date?: string;
  startDate?: string;
  endDate?: string;
}): DateSpan | null {
  if (d.type === "range")
    return d.startDate && d.endDate
      ? { start: d.startDate, end: d.endDate }
      : null;
  return d.date ? { start: d.date, end: d.date } : null;
}

/**
 * The past and present dates of the spans, in order and without repeats, capped at MAX_DATES_CHECKED. Future dates
 * have no registers yet, so they cost no read.
 */
export function datesToCheck(spans: DateSpan[], today: string): string[] {
  const dates = new Set<string>();
  for (const s of spans)
    for (let d = s.start; d <= s.end && d <= today; d = addDaysIso(d, 1)) {
      if (dates.size >= MAX_DATES_CHECKED) break;
      dates.add(d);
    }
  return [...dates].sort();
}

export const sameSpan = (a: DateSpan | null, b: DateSpan | null) =>
  !!a && !!b && a.start === b.start && a.end === b.end;

/**
 * The dates the register check reads for a change: its past and present dates, less those an old span of the same
 * day already made holidays (an edit that moves or widens a day asks only about the dates it adds).
 */
export function addedDates(
  spans: DateSpan[],
  old: DateSpan | null,
  today: string,
): string[] {
  return datesToCheck(spans, today).filter(
    (d) => !old || d < old.start || d > old.end,
  );
}

type Term = {
  id: string;
  academicYearId?: string;
  startDate: string;
  endDate: string;
  holidayRebuildPending?: boolean;
};

/** The scope's terms whose dates overlap a change and aren't already waiting for a rebuild (H5, H11). */
export function termsTouched<T extends Term>(
  terms: T[],
  academicYearId: string,
  spans: DateSpan[],
): T[] {
  return terms.filter(
    (t) =>
      t.academicYearId === academicYearId &&
      !t.holidayRebuildPending &&
      spans.some((s) => t.startDate <= s.end && s.start <= t.endDate),
  );
}

/** "Mon 25 May 2026", "… and …", or the first three and "and N more". */
function listDates(dates: string[]): string {
  const shown = dates.slice(0, 3).map(formatHolidayDate);
  const more = dates.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} more`;
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

/** The H6 question (spec 7.4). */
export function registerWarning(dates: string[]): string {
  return `Registers were taken on ${listDates(dates)}. They will be kept but stop counting. Make it a holiday?`;
}
