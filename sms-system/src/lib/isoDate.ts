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

/** Today's date in Jamaica, as "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  return jamaicaNow(now).toISOString().slice(0, 10);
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

/** The date `days` days after `iso` (negative for before). */
export function addDaysIso(iso: string, days: number): string {
  const d = noonUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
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
