import { addDaysIso } from "@/lib/isoDate";
import type { WeekDay } from "./weekSchedule";

// How session changes shape the week's days (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7): which
// columns show, and which day labels a moved or added lesson makes wrong. Pure; kept out of weekSchedule.ts, which is
// near the 600-line cap.

/**
 * The days shown, as offsets from Monday: Monday to Friday, Saturday when the school or a slot uses it, and a Saturday
 * or Sunday that a moved or added session of this week falls on.
 */
export function weekDayOffsets(
  saturday: boolean,
  moved: { date: string }[],
  monday: string,
): number[] {
  const dates = new Set(moved.map((m) => m.date));
  const offsets = [0, 1, 2, 3, 4];
  if (saturday || dates.has(addDaysIso(monday, 5))) offsets.push(5);
  if (dates.has(addDaysIso(monday, 6))) offsets.push(6);
  return offsets;
}

/**
 * A day that holds a moved or added lesson is not "No classes" or outside the terms any more: that label goes. A
 * holiday keeps its name, so a lesson moved onto one shows where it falls.
 */
export function withMovedDays(
  days: WeekDay[],
  moved: { date: string }[],
): WeekDay[] {
  const dates = new Set(moved.map((m) => m.date));
  return days.map((d) =>
    dates.has(d.date) && d.off && d.off.kind !== "nonSchool"
      ? { ...d, off: null }
      : d,
  );
}
