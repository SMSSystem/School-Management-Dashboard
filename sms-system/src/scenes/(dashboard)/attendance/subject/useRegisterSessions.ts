import { useState } from "react";
import type { User } from "firebase/auth";
import type { Role } from "@/lib/firebase";
import { actorName, staffFallback } from "@/lib/auditLog";
import { useSessionChanges } from "@/lib/sessionChangesQuery";
import { registerWeekSessions } from "@/lib/subjectAttendanceLogic";
import {
  applicableChanges,
  type SessionCalendar,
  type SessionChange,
  mayChangeSessions,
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

/** What the Change session dialog needs, or null when this person may not change the subject's sessions (SC2). */
function contextOf(
  p: Input,
  calendar: SessionCalendar | null,
  changes: SessionChange[],
): ChangeSessionContext | null {
  const uid = p.user?.uid;
  if (!p.subject || !p.term || !calendar || !p.institutionId || !uid)
    return null;
  if (!mayChangeSessions(p.role, uid, p.subject.teacherIds)) return null;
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
    target,
    openChange: ctx
      ? (ref: SessionRef) => open({ kind: "change", ref })
      : undefined,
    openAdd: ctx ? () => open({ kind: "add" }) : undefined,
    close: () => setTarget(null),
    notice,
    saved: (message: string) => {
      setTarget(null);
      setNotice(message);
    },
  };
}

export type RegisterSessions = ReturnType<typeof useRegisterSessions>;
