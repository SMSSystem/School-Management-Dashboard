import { isIsoDate } from "./schedule/weekSchedule";
import { mondayOfIso } from "./isoDate";

// The week of a term or time block a plan's first lesson falls in (LESSON_PLANS_FEATURE_SPEC.md section 5, L6), counted
// from 1, in both calendar modes: whole weeks from the Monday of the term's first week to the Monday of the lesson's
// week, plus one. Pure; dates are the app's local 'YYYY-MM-DD' strings.

const DAY_MS = 86_400_000;

/** The week number, or null when either date is missing or the lesson is before the term starts. */
export function lessonPlanWeek(
  firstLessonDate: string,
  termStartDate: string | undefined,
): number | null {
  if (!isIsoDate(firstLessonDate) || !isIsoDate(termStartDate)) return null;
  const from = Date.parse(`${mondayOfIso(termStartDate)}T00:00:00Z`);
  const to = Date.parse(`${mondayOfIso(firstLessonDate)}T00:00:00Z`);
  const weeks = Math.round((to - from) / (7 * DAY_MS));
  return weeks < 0 ? null : weeks + 1;
}

/** "Term" or "Time block", for a school's calendar mode (custom calendars run time blocks, not terms). */
export function calendarTermLabel(
  calendarMode: string | undefined,
): "Term" | "Time block" {
  return calendarMode === "custom" ? "Time block" : "Term";
}
