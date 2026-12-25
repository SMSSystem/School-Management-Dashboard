import { isSchoolDay } from '@/lib/attendanceCalendar';
import { isSubjectSessionDay } from '@/lib/sessions';
import type { NonSchoolDayDocument, SubjectDocument } from '@/lib/firebase';
import type { SessionChange } from '@/lib/sessions';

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
  /** Session changes from or to today (SESSION_CHANGES_SPEC.md, section 7); absent counts none. */
  changes?: SessionChange[];
  /** Each class's current term: a change of another term is a leftover of a term change (SC29) and counts for nothing. */
  termOf?: (classId: string) => string | undefined;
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

/** Today's changes of the class's current term, as `${subjectId}_${classId}`: those taken away and those moved here. */
function todaysChanges(input: OverdueInput): { away: Set<string>; moved: Set<string> } {
  const away = new Set<string>();
  const moved = new Set<string>();
  for (const c of input.changes ?? []) {
    if (input.termOf?.(c.classId) !== c.termId) continue;
    const key = `${c.subjectId}_${c.classId}`;
    if (c.kind !== 'added' && c.originalDate === input.today) away.add(key);
    if (c.kind !== 'cancelled' && c.newDate === input.today) moved.add(key);
  }
  return { away, moved };
}

/**
 * Whether one class of a subject has a session today and no saved register: its own pattern on a school day, unless
 * postponed or cancelled today, or a session moved or added to today (which counts even on a day the pattern skips).
 */
function subjectOverdueFor(
  input: OverdueInput,
  subject: SubjectDocument & { id: string },
  classId: string,
  today: { away: Set<string>; moved: Set<string> },
): boolean {
  const scope = input.scopeOf(classId);
  const key = `${subject.id}_${classId}`;
  if (!scope || input.savedSubject.has(key)) return false;
  if (today.moved.has(key)) return true;
  return (
    !today.away.has(key) &&
    isSubjectSessionDay(input.today, subject, scope.termStart, scope.schoolWeekDays, scope.nonSchoolDays)
  );
}

/**
 * General registers: each closed session of a school day with no submitted register. Subject registers (from
 * 15:00): each class of a subject meeting today (its weekly, fortnightly or custom pattern, school days only)
 * with no saved register. A session postponed or cancelled today doesn't count; one moved or added to today does.
 */
export function countOverdueRegisters(input: OverdueInput): number {
  if (!input.past15) return overdueGeneral(input);
  const today = todaysChanges(input);
  const subjectCount = input.subjects.reduce((sum, subject) => {
    const classes = subject.classScope === 'institution' ? input.classIds : subject.classIds ?? [];
    return sum + classes.filter((classId) => subjectOverdueFor(input, subject, classId, today)).length;
  }, 0);
  return overdueGeneral(input) + subjectCount;
}
