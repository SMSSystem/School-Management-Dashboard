// Calendar dates as "YYYY-MM-DD" strings, and "today" on Jamaica's clock.
//
// Owns: today's date in Jamaica, and day arithmetic on ISO date strings. Every school is in Jamaica, which keeps
// UTC−5 all year (no daylight saving), so "today" is Jamaica's date whatever the device's time zone. That keeps it
// in step with the register windows and overdue checks (attendanceWindows.ts, subjectAttendanceLogic.ts).
// The arithmetic reads each date at noon UTC, so no time zone can move a day (PUBLIC_HOLIDAYS_SPEC.md, D-2 and D-3).
// Doesn't own: formatting dates for people, or turning stored timestamps into dates.

/** Jamaica's offset from UTC: −5 hours, all year. */
const JAMAICA_UTC_OFFSET_MS = -5 * 60 * 60 * 1000;

/** A Date whose UTC fields read as Jamaica's wall clock at `now`. */
export function jamaicaNow(now: Date = new Date()): Date {
  return new Date(now.getTime() + JAMAICA_UTC_OFFSET_MS);
}

/**
 * A Date whose LOCAL fields (getHours, getDay, …) read as Jamaica's wall clock at `now`, for code that works in local
 * time, such as the Schedule's "On now" and the next class. Compare it only with other wall-clock Dates; never store it.
 * On a device whose own zone skips an hour for daylight saving, the one skipped local hour reads an hour late.
 */
export function jamaicaWallClock(now: Date = new Date()): Date {
  const j = jamaicaNow(now);
  return new Date(
    j.getUTCFullYear(),
    j.getUTCMonth(),
    j.getUTCDate(),
    j.getUTCHours(),
    j.getUTCMinutes(),
    j.getUTCSeconds(),
    j.getUTCMilliseconds(),
  );
}

/** The UTC date of an instant, as "YYYY-MM-DD" (for Dates kept at noon UTC or shifted by jamaicaNow). */
export function isoOfUtcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's date in Jamaica, as "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  return isoOfUtcDate(jamaicaNow(now));
}

/** The ISO date for a year, a month (1–12) and a day. */
export function isoFromParts(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day, 12))
    .toISOString()
    .slice(0, 10);
}

function noonUtc(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

/** True when `value` is a real calendar date written as "YYYY-MM-DD" (so the helpers below never throw on it). */
export function isIsoDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const d = noonUtc(value);
  return !Number.isNaN(d.getTime()) && isoOfUtcDate(d) === value;
}

/** The date `days` days after `iso` (negative for before). */
export function addDaysIso(iso: string, days: number): string {
  const d = noonUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return isoOfUtcDate(d);
}

/** The weekday of `iso`: 0 = Sunday … 6 = Saturday. */
export function weekdayOfIso(iso: string): number {
  return noonUtc(iso).getUTCDay();
}

/** The Monday of the week (Monday to Sunday) that holds `iso`. */
export function mondayOfIso(iso: string): string {
  return addDaysIso(iso, -((weekdayOfIso(iso) + 6) % 7));
}

/** True when `iso` is between `start` and `end`, both included. */
export function inRangeIso(iso: string, start: string, end: string): boolean {
  return start <= iso && iso <= end;
}

/**
 * The last second of `iso` in Jamaica, 23:59:59 at UTC−5 (04:59:59 UTC the next day): an assignment's default due
 * moment, and a term's end (SUBMISSION_FILES_SPEC.md S21, section 7.4).
 */
export function jamaicaEndOfDay(iso: string): Date {
  return new Date(`${iso}T23:59:59-05:00`);
}

/** `hhmm` ("HH:MM") on `iso` in Jamaica, as an instant. */
export function jamaicaDateTime(iso: string, hhmm: string): Date {
  return new Date(`${iso}T${hhmm}:00-05:00`);
}
