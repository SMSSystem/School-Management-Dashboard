import { isSchoolDay, isFortnightlySessionDay } from "@/lib/attendanceCalendar";
import { weekdayOfIso } from "@/lib/isoDate";
import type {
  NonSchoolDayDocument,
  SubjectDocument,
} from "@/types/institution";
import type { SessionCalendar } from "./types";

// A subject's session pattern: the dates its frequency gives (weekly days, fortnight or custom dates) on school
// days. The engine (engine.ts) limits it to the term's dates and applies session changes.

type PatternFields = Pick<
  SubjectDocument,
  "frequency" | "sessionDayOfWeek" | "customFrequencyDays" | "fortnightlyOffset"
>;

/** Whether a subject meets on a date: a school day (not a day off) that its weekly days, fortnight or custom dates give. */
export function isSubjectSessionDay(
  dateStr: string,
  subject: PatternFields,
  termStartDate: string,
  schoolWeekDays: number[],
  nonSchoolDays: NonSchoolDayDocument[],
): boolean {
  if (!isSchoolDay(dateStr, schoolWeekDays, nonSchoolDays)) return false;
  if (subject.frequency === "custom") {
    return (subject.customFrequencyDays ?? []).includes(dateStr);
  }
  const dayOfWeek = weekdayOfIso(dateStr);
  if (!(subject.sessionDayOfWeek ?? []).includes(dayOfWeek)) return false;
  if (subject.frequency === "fortnightly") {
    return isFortnightlySessionDay(
      dateStr,
      termStartDate,
      subject.fortnightlyOffset ?? 0,
    );
  }
  return true;
}

/**
 * Whether a subject may meet on a date, with no calendar: its weekly days or custom dates. Days off and the fortnight
 * are not checked, so it never misses a session. The offline prefetch uses it, since reading the calendar there would
 * cost more than the extra register it may read (owner, 2026-12-24).
 */
export function mayMeetOn(
  subject: Pick<
    SubjectDocument,
    "frequency" | "sessionDayOfWeek" | "customFrequencyDays"
  >,
  dateISO: string,
): boolean {
  if (subject.frequency === "custom")
    return (subject.customFrequencyDays ?? []).includes(dateISO);
  return (subject.sessionDayOfWeek ?? []).includes(weekdayOfIso(dateISO));
}

/** A pattern date: inside the term's dates, and a session day of the subject. */
export function isPatternDate(
  dateStr: string,
  subject: PatternFields,
  calendar: SessionCalendar,
): boolean {
  return (
    dateStr >= calendar.termStart &&
    dateStr <= calendar.termEnd &&
    isSubjectSessionDay(
      dateStr,
      subject,
      calendar.termStart,
      calendar.schoolWeekDays,
      calendar.nonSchoolDays,
    )
  );
}
