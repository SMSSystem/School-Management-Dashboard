import { isSchoolDay } from '@/lib/attendanceCalendar';
import { isSubjectSessionDay } from '@/lib/subjectAttendanceLogic';
import type { NonSchoolDayDocument, SubjectDocument } from '@/lib/firebase';

// The overdue-register count on the admin and spectator Home pages (PUBLIC_HOLIDAYS_SPEC.md 8, V-4), with no
// screen or database: which of today's register slots are still unsaved. It owns the counting only; the hook
// (hooks/useOverdueRegisterCount.ts) reads today's registers and the calendar.

export type Session = 'AM' | 'PM';

/** The calendar a class follows today: the active year in academic mode, its own time block in custom mode. */
export type OverdueScope = {
  termStart: string;
  schoolWeekDays: number[];
  nonSchoolDays: NonSchoolDayDocument[];
};

export type OverdueInput = {
  today: string;
  /** From 15:00 Jamaica time, today's subject sessions count as overdue when unsaved. */
  past15: boolean;
  sessionClosed: (session: Session) => boolean;
  classIds: string[];
  subjects: (SubjectDocument & { id: string })[];
  /** `${classId}_${session}` of today's submitted general registers. */
  savedGeneral: Set<string>;
  /** `${subjectId}_${classId}` of today's saved subject registers. */
  savedSubject: Set<string>;
  /** The class's calendar, or null when it follows none today (a custom-mode class outside every active block). */
  scopeOf: (classId: string) => OverdueScope | null;
};

const SESSIONS: Session[] = ['AM', 'PM'];

/**
 * General registers: each closed session of a school day with no submitted register. Subject registers (from
 * 15:00): each class of a subject meeting today (its weekly, fortnightly or custom pattern, school days only)
 * with no saved register.
 */
export function countOverdueRegisters(input: OverdueInput): number {
  const { today, classIds, scopeOf } = input;
  const schoolToday = (scope: OverdueScope) => isSchoolDay(today, scope.schoolWeekDays, scope.nonSchoolDays);
  let count = 0;

  for (const classId of classIds) {
    const scope = scopeOf(classId);
    if (!scope || !schoolToday(scope)) continue;
    for (const session of SESSIONS) {
      if (input.sessionClosed(session) && !input.savedGeneral.has(`${classId}_${session}`)) count++;
    }
  }

  if (!input.past15) return count;
  for (const subject of input.subjects) {
    const classes = subject.classScope === 'institution' ? classIds : subject.classIds ?? [];
    for (const classId of classes) {
      const scope = scopeOf(classId);
      if (!scope) continue;
      if (!isSubjectSessionDay(today, subject, scope.termStart, scope.schoolWeekDays, scope.nonSchoolDays)) continue;
      if (!input.savedSubject.has(`${subject.id}_${classId}`)) count++;
    }
  }
  return count;
}
