import { useState } from "react";
import type { User } from "firebase/auth";
import type { Role } from "@/lib/firebase";
import { actorName, staffFallback } from "@/lib/auditLog";
import { todayIso } from "@/lib/isoDate";
import { useSessionChanges } from "@/lib/sessionChangesQuery";
import { registerWeekSessions } from "@/lib/subjectAttendanceLogic";
import {
  applicableChanges,
  weekTakesSessions,
  type SessionCalendar,
  type SessionChange,
  mayChangeSessions,
  sessionWindowOpen,
  subjectEnd,
  tbdSessions,
  type SessionRef,
} from "@/lib/sessions";
import type {
  NonSchoolDayDocument,
  SubjectDocument,
} from "@/types/institution";
import type {
  ChangeSessionContext,
  ChangeSessionTarget,
} from "@/components/sessions/useChangeSessionForm";

// The subject register's session changes (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 7): the block's
// changes (one query, cached 10 minutes), the week's columns with them applied, the subject end that bounds the
// register, who may change sessions (SC2: admins, and the subject's teachers, regular or senior), the TBD sessions and
// the Change session dialog's state.

type Input = {
  institutionId: string | null;
  role: Role | null;
  user: User | null;
  displayName: string | null;
  calendarMode: string | undefined;
  subject: (SubjectDocument & { id: string }) | null;
  classId: string;
  className: string;
  year: { schoolWeekDays: number[] } | null;
  term: { id: string; startDate: string; endDate: string } | null;
  nonSchoolDays: NonSchoolDayDocument[];
  weekDates: string[];
};

function calendarOf(p: Input): SessionCalendar | null {
  if (!p.term || !p.year) return null;
  return {
    termStart: p.term.startDate,
    termEnd: p.term.endDate,
    schoolWeekDays: p.year.schoolWeekDays,
    nonSchoolDays: p.nonSchoolDays,
  };
}

/**
 * What the Change session dialog needs, or null when this person may not change the subject's sessions (SC2), or
 * when the block's window has closed: more than 120 days past a custom block's end, no date can be given (SMS-157).
 */
function contextOf(
  p: Input,
  calendar: SessionCalendar | null,
  changes: SessionChange[],
): ChangeSessionContext | null {
  const uid = p.user?.uid;
  if (!p.subject || !p.term || !calendar || !p.institutionId || !uid)
    return null;
  if (!mayChangeNow(p)) return null;
  return {
    institutionId: p.institutionId,
    uid,
    name: actorName(p.displayName, p.user?.email, staffFallback(p.role)),
    subject: p.subject,
    classId: p.classId,
    className: p.className,
    termId: p.term.id,
    calendar,
    calendarMode: p.calendarMode,
    changes,
    allAssignments: p.role === "institution_admin" || p.role === "super_admin",
  };
}

/** Whether this person may change the subject's sessions (SC2: admins, and the subject's teachers). */
function mayChange(p: Input): boolean {
  return (
    !!p.user &&
    !!p.subject &&
    mayChangeSessions(p.role, p.user.uid, p.subject.teacherIds)
  );
}

/** Whether this person may change the subject's sessions now: allowed (SC2), and the block's window still open. */
function mayChangeNow(p: Input): boolean {
  return mayChange(p) && !windowClosed(p);
}

/** Whether the block's window for session changes has closed (SMS-157): more than 120 days past a custom block's end. */
function windowClosed(p: Input): boolean {
  return (
    !!p.term && !sessionWindowOpen(p.term.endDate, p.calendarMode, todayIso())
  );
}

export function useRegisterSessions(p: Input) {
  const [target, setTarget] = useState<ChangeSessionTarget | null>(null);
  // What the last save did. Shown above the grid and focused, as the button that opened the dialog may be gone.
  const [notice, setNotice] = useState<string | null>(null);
  const open = (next: ChangeSessionTarget) => {
    setNotice(null);
    setTarget(next);
  };
  const { data } = useSessionChanges(
    p.institutionId,
    p.term ? [p.term.id] : [],
  );
  const changes = (data?.changes ?? []).filter(
    (c) =>
      c.subjectId === p.subject?.id &&
      c.classId === p.classId &&
      c.termId === p.term?.id,
  );
  const { sessionDates, columns, dayOffSessions } = registerWeekSessions(
    p.subject,
    p.classId,
    p.year,
    p.term,
    p.nonSchoolDays,
    p.weekDates,
    changes,
  );
  const calendar = calendarOf(p);
  const applied =
    p.subject && calendar
      ? applicableChanges(p.subject, p.classId, calendar, changes)
      : [];
  const ctx = contextOf(p, calendar, changes);
  return {
    sessionDates,
    columns,
    dayOffSessions,
    /** The register runs to the subject end: past a custom block's end while a session runs past it. */
    subjectEndDate: p.term
      ? subjectEnd(p.term.endDate, applied, p.calendarMode)
      : "",
    tbd: ctx ? tbdSessions(applied) : [],
    ctx,
    /** Someone who could change the subject's sessions, on a block whose window has closed: the register says why. */
    changesClosed: !ctx && windowClosed(p) && mayChange(p),
    target,
    openChange: ctx
      ? (ref: SessionRef) => open({ kind: "change", ref })
      : undefined,
    // Add a session only on a week that overlaps the dates one may be added on (the term, and up to 120 days past a
    // custom block's end): a past term's week offers nothing to add.
    openAdd:
      ctx && weekTakesSessions(p.weekDates, p.term, p.calendarMode)
        ? () => open({ kind: "add" })
        : undefined,
    close: () => setTarget(null),
    notice,
    saved: (message: string) => {
      setTarget(null);
      setNotice(message);
    },
  };
}

export type RegisterSessions = ReturnType<typeof useRegisterSessions>;
