import type { DraftRecord } from '@/lib/attendanceDraft';
import type { StudentRow } from '@/lib/generalAttendanceLogic';
import { jamaicaNow } from '@/lib/isoDate';
import type { NonSchoolDayDocument, SubjectDocument } from '@/types/institution';
import type { NonSchoolRange } from '@/lib/nonSchoolDays';
import { dayOffSessionsFor, registerColumns, type RegisterColumn, type SessionChange } from '@/lib/sessions';

// The Subject Attendance Register page's rules that need no screen or database (scenes/(dashboard)/
// attendance/subject): when a session is overdue, which mark a student has for a date, what a register saves, and
// which classes the page offers for a subject. Which dates a subject meets is the session engine's (lib/sessions/).
// The date helpers it also uses (toISO, getWeekStart, addDays, formatDateLabel, formatDayLabel) are the General
// Attendance Register's, in lib/generalAttendanceLogic.ts.

export interface SubjectAttendanceDoc {
  id: string;
  sessionDate: string;
  submittedAt: unknown;
  records: Record<string, { state: string; studentName: string; reason?: string }>;
}

/**
 * The register week's columns: the subject's sessions with the class that week, inside the term's dates, with the
 * session changes applied (the session engine, lib/sessions/), the postponed and cancelled dates shown muted, and the
 * lessons a day off takes away, so the register can say why they are missing. Empty until a subject, year and term are
 * chosen. `sessionDates` are the session columns' dates: the ones with cells, Fill and Save.
 */
export function registerWeekSessions(
  subject: (SubjectDocument & { id: string }) | null,
  classId: string,
  year: { schoolWeekDays: number[] } | null,
  term: { startDate: string; endDate: string } | null,
  nonSchoolDays: NonSchoolDayDocument[],
  weekDates: string[],
  changes: SessionChange[] = [],
): { sessionDates: string[]; columns: RegisterColumn[]; dayOffSessions: { date: string; range: NonSchoolRange }[] } {
  if (!subject || !year || !term) return { sessionDates: [], columns: [], dayOffSessions: [] };
  const calendar = { termStart: term.startDate, termEnd: term.endDate, schoolWeekDays: year.schoolWeekDays, nonSchoolDays };
  const from = weekDates[0];
  const to = weekDates[weekDates.length - 1];
  const columns = registerColumns(subject, classId, calendar, changes, from, to);
  return {
    sessionDates: columns.flatMap((c) => (c.kind === 'session' ? [c.date] : [])),
    columns,
    dayOffSessions: dayOffSessionsFor(subject, calendar, from, to),
  };
}

/**
 * An earlier date is overdue unless its register was saved; today is overdue only from 15:00 Jamaica time
 * (UTC-5, so 20:00 UTC) and still unsaved; a later date never is.
 */
export function isOverdueDate(
  dateStr: string,
  today: string,
  savedDates: Set<string>,
  now: Date = new Date(),
): boolean {
  if (dateStr > today) return false;
  if (dateStr < today) return !savedDates.has(dateStr);
  // Today: past 15:00 Jamaica time (20:00 UTC)
  return jamaicaNow(now).getUTCHours() >= 15 && !savedDates.has(dateStr);
}

/**
 * The mark a student has for a date: the in-memory draft entry if one exists, else whatever is already
 * saved for that student.
 */
export function effectiveRecordOf(
  draft: Record<string, Record<string, DraftRecord>>,
  savedDocs: SubjectAttendanceDoc[],
  dateISO: string,
  studentUid: string,
): { state: string; reason?: string } | undefined {
  const draftRecord = draft[dateISO]?.[studentUid];
  if (draftRecord) return draftRecord;
  const saved = savedDocs.find((d) => d.sessionDate === dateISO)?.records[studentUid];
  return saved ? { state: saved.state, reason: saved.reason } : undefined;
}

/** The `records` map a register is saved with: every student who has a mark, with the reason only when there is one. */
export function buildSubjectRecords(
  enrolledStudents: StudentRow[],
  recordOf: (studentUid: string) => { state: string; reason?: string } | undefined,
): SubjectAttendanceDoc['records'] {
  const records: SubjectAttendanceDoc['records'] = {};
  for (const student of enrolledStudents) {
    const r = recordOf(student.uid);
    if (r) {
      records[student.uid] = {
        state: r.state,
        studentName: student.name,
        ...(r.reason ? { reason: r.reason } : {}),
      };
    }
  }
  return records;
}

/**
 * The classes the page offers for a subject: every class for an institution-wide subject, otherwise the
 * subject's own; in custom mode further narrowed to the selected time block, since every class carries its
 * own termId (§3.2).
 */
export function classesForSubjectDropdown<C extends { id: string; termId?: string }>(
  subject: SubjectDocument | null,
  allClasses: C[],
  isCustomMode: boolean,
  selectedBlock: { term: { id: string } } | null,
): C[] {
  return (
    subject?.classScope === 'institution'
      ? allClasses
      : allClasses.filter((c) => subject?.classIds.includes(c.id) ?? false)
  ).filter((c) => !isCustomMode || !selectedBlock || c.termId === selectedBlock.term.id);
}

/** The class picker shows only when the subject has more than one class to choose from. */
export function needsClassSelector(subject: SubjectDocument | null): boolean {
  return !!subject && (subject.classScope === 'institution' || subject.classIds.length > 1);
}
