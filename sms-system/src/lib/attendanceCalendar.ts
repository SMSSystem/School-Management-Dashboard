import type { NonSchoolDayDocument } from '@/lib/firebase';
import { addDaysIso, weekdayOfIso } from '@/lib/isoDate';
import { indexNonSchoolDays } from '@/lib/nonSchoolDays';

function isSchoolDayWith(dateStr: string, schoolWeekDays: number[], dayOff: (iso: string) => unknown): boolean {
  return schoolWeekDays.includes(weekdayOfIso(dateStr)) && !dayOff(dateStr);
}

/** True when the date is a configured instructional day. */
export function isSchoolDay(
  dateStr: string,
  schoolWeekDays: number[],    // [1,2,3,4,5] = Mon–Fri
  nonSchoolDays: NonSchoolDayDocument[],
): boolean {
  return isSchoolDayWith(dateStr, schoolWeekDays, indexNonSchoolDays(nonSchoolDays));
}

/**
 * Returns true if dateStr falls in a fortnightly session week relative to
 * termStartDate. offset 0 = meets in term weeks 0,2,4… (first week and every
 * other); offset 1 = meets in weeks 1,3,5…
 */
export function isFortnightlySessionDay(
  dateStr: string,
  termStartDate: string,
  offset: 0 | 1,
): boolean {
  const termStart = new Date(termStartDate + 'T12:00:00Z');
  const day       = new Date(dateStr       + 'T12:00:00Z');
  const weekIndex = Math.floor(
    (day.getTime() - termStart.getTime()) / (7 * 24 * 60 * 60 * 1000)
  );
  return weekIndex >= 0 && weekIndex % 2 === offset;
}

/** Counts all expected sessions (school days × sessionsPerDay) within a date range. */
export function countExpectedSessions(
  startISO: string,
  endISO: string,
  schoolWeekDays: number[],
  nonSchoolDays: NonSchoolDayDocument[],
  sessionsPerDay: number, // 2 for General Attendance; 1 for Subject Attendance
): number {
  const dayOff = indexNonSchoolDays(nonSchoolDays);
  let count = 0;
  for (let iso = startISO; iso <= endISO; iso = addDaysIso(iso, 1)) {
    if (isSchoolDayWith(iso, schoolWeekDays, dayOff)) count++;
  }
  return count * sessionsPerDay;
}
