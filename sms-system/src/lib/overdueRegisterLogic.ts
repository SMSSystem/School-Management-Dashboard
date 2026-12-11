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

/** The parts of the academic calendar the scope comes from (hooks/useInstitutionAcademicCalendar.ts). */
export type OverdueCalendar = {
  activeYear: { schoolWeekDays: number[] } | null;
  activeTerm: { startDate: string } | null;
  nonSchoolDays: NonSchoolDayDocument[];
  activeTimeBlocks: { year: { schoolWeekDays: number[] }; term: { id: string; startDate: string } }[];
  nonSchoolDaysByTermId: Record<string, NonSchoolDayDocument[]>;
};

/**
 * Each class's calendar today: in academic mode the active year and term for every class; in custom mode the
 * active time block the class's `termId` points to, or null for a class outside every active block. Null overall
 * when there is no active term and no active block, so the hook reads nothing.
 */
export function overdueScopeOf(
  calendar: OverdueCalendar,
  classes: { id: string; termId?: string }[],
): ((classId: string) => OverdueScope | null) | null {
  const { activeYear, activeTerm, activeTimeBlocks, nonSchoolDaysByTermId } = calendar;
  if (activeYear && activeTerm) {
    const academic = {
      termStart: activeTerm.startDate,
      schoolWeekDays: activeYear.schoolWeekDays,
      nonSchoolDays: calendar.nonSchoolDays,
    };
    return () => academic;
  }
  if (activeTimeBlocks.length === 0) return null;
  const termOfClass = new Map(classes.map((c) => [c.id, c.termId]));
  return (classId) => {
    const block = activeTimeBlocks.find((b) => b.term.id === termOfClass.get(classId));
    return block
      ? {
          termStart: block.term.startDate,
          schoolWeekDays: block.year.schoolWeekDays,
          nonSchoolDays: nonSchoolDaysByTermId[block.term.id] ?? [],
        }
      : null;
  };
}

/**
 * Whether a class takes a general register today: it follows an active term or time block (overdueScopeOf) and
 * today is one of that calendar's school days. The senior teacher's Home banner checks this before reading.
 */
export function isRegisterDay(
  calendar: OverdueCalendar,
  classes: { id: string; termId?: string }[],
  classId: string,
  today: string,
): boolean {
  const scope = overdueScopeOf(calendar, classes)?.(classId);
  return !!scope && isSchoolDay(today, scope.schoolWeekDays, scope.nonSchoolDays);
}

const SESSIONS: Session[] = ['AM', 'PM'];

/** General registers: each closed session of a school day with no submitted register. */
function overdueGeneral(input: OverdueInput): number {
  let count = 0;
  for (const classId of input.classIds) {
    const scope = input.scopeOf(classId);
    if (!scope || !isSchoolDay(input.today, scope.schoolWeekDays, scope.nonSchoolDays)) continue;
    count += SESSIONS.filter((s) => input.sessionClosed(s) && !input.savedGeneral.has(`${classId}_${s}`)).length;
  }
  return count;
}

/** Whether one class of a subject meets today (its own pattern, school days only) and has no saved register. */
function subjectOverdueFor(input: OverdueInput, subject: SubjectDocument & { id: string }, classId: string): boolean {
  const scope = input.scopeOf(classId);
  return (
    !!scope &&
    isSubjectSessionDay(input.today, subject, scope.termStart, scope.schoolWeekDays, scope.nonSchoolDays) &&
    !input.savedSubject.has(`${subject.id}_${classId}`)
  );
}

/**
 * General registers: each closed session of a school day with no submitted register. Subject registers (from
 * 15:00): each class of a subject meeting today (its weekly, fortnightly or custom pattern, school days only)
 * with no saved register.
 */
export function countOverdueRegisters(input: OverdueInput): number {
  if (!input.past15) return overdueGeneral(input);
  const subjectCount = input.subjects.reduce((sum, subject) => {
    const classes = subject.classScope === 'institution' ? input.classIds : subject.classIds ?? [];
    return sum + classes.filter((classId) => subjectOverdueFor(input, subject, classId)).length;
  }, 0);
  return overdueGeneral(input) + subjectCount;
}
