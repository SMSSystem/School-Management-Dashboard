import { addDaysIso, isIsoDateString } from "@/lib/isoDate";
import { indexNonSchoolDays } from "@/lib/nonSchoolDays";
import { publicHolidaysBetween } from "@/lib/publicHolidays";
import { applicableChanges, subjectEnd, type EngineSubject } from "./engine";
import { addedChangeId, changeId, subjectEndId } from "./ids";
import { isPatternDate } from "./pattern";
import type { SessionCalendar, SessionChange, SubjectEnd } from "./types";

// The planner behind the Change session dialog (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 5 and
// 9.1): from the sessions chosen and what happens to them, the docs one save writes, with the checks that need no
// reads. The save (lib/sessionChangeSave.ts) runs the plan in a transaction, which adds the register checks. No
// Firebase import.

/** At most this many sessions per save: the rules' 20-document limit for one transaction (section 5.3). */
export const MAX_SESSIONS_PER_SAVE = 6;
export const MAX_REASON = 200;
/** A moved or added session may fall this many days past a custom block's end (SC18). */
export const DAYS_PAST_END = 120;

/** A session the dialog acts on: its date on the register, and its change when it already has one. */
export type SessionRef = { date: string; change?: SessionChange };

export type SessionTime = { startTime: string; duration: number };

export type SessionAction =
  | { kind: "move"; newDates: Record<string, string> } // keyed by SessionRef.date
  | { kind: "tbd" }
  | { kind: "cancel" }
  | { kind: "undo" }
  | { kind: "add"; newDate: string };

/** The fields of an `sc_` doc that the planner decides; the save adds who and when. */
export type ChangeFields = Omit<SessionChange, "id">;

export type PlannedWrite =
  | { op: "create"; id: string; fields: ChangeFields }
  | { op: "update"; id: string; fields: ChangeFields; before: SessionChange }
  | { op: "delete"; id: string; before: SessionChange };

export type PlannedEnd =
  | {
      op: "set";
      id: string;
      endDate: string;
      changeId: string;
      before?: SubjectEnd;
    }
  | { op: "delete"; id: string; before: SubjectEnd };

/** One audit entry per session: what it was, and what it becomes (null for an undo). */
export type PlannedAudit = {
  before?: SessionChange;
  after: ChangeFields | null;
};

export type SessionPlan = {
  writes: PlannedWrite[];
  end: PlannedEnd | null;
  audits: PlannedAudit[];
  warnings: string[];
};

export type PlanInput = {
  subject: EngineSubject;
  classId: string;
  termId: string;
  calendar: SessionCalendar;
  calendarMode: string | undefined;
  /** Every change and subject end of this subject and class in the term, as read just before the save. */
  changes: SessionChange[];
  ends: SubjectEnd[];
  sessions: SessionRef[];
  action: SessionAction;
  time?: SessionTime;
  reason: string;
};

/** "5 Oct 2026", for messages. */
function day(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The latest date a moved or added session may fall on: the term's end, or 120 days past it in custom mode. */
export function latestSessionDate(
  termEnd: string,
  calendarMode: string | undefined,
): string {
  return calendarMode === "custom"
    ? addDaysIso(termEnd, DAYS_PAST_END)
    : termEnd;
}

/**
 * Whether a term's sessions may still be changed on `today`: up to its latest session date (SMS-157). After that no
 * new date can be given, so the register stops offering Add a session, Change session and Undo for it, and Home's
 * banner stops listing it. Only the app checks this; the rules keep SC19's date limits.
 */
export function sessionWindowOpen(
  termEnd: string,
  calendarMode: string | undefined,
  today: string,
): boolean {
  return !!termEnd && today <= latestSessionDate(termEnd, calendarMode);
}

/** Whether any date of the week is one a session may be added on: from the term's start to the latest session date. */
export function weekTakesSessions(
  weekDates: readonly string[],
  term: { startDate: string; endDate: string } | null,
  calendarMode: string | undefined,
): boolean {
  if (!term || weekDates.length === 0) return false;
  return (
    weekDates[weekDates.length - 1] >= term.startDate &&
    weekDates[0] <= latestSessionDate(term.endDate, calendarMode)
  );
}

/** Why a new date can't be used for the date limits (SC6, SC18), or null. */
function newDateLimitError(
  date: string,
  calendar: SessionCalendar,
  calendarMode: string | undefined,
): string | null {
  if (date < calendar.termStart)
    return `${day(date)} is before the block starts (${day(calendar.termStart)}).`;
  if (date > latestSessionDate(calendar.termEnd, calendarMode))
    return calendarMode === "custom"
      ? `${day(date)} is more than ${DAYS_PAST_END} days after the block ends (${day(calendar.termEnd)}).`
      : `${day(date)} is after the term ends (${day(calendar.termEnd)}).`;
  return null;
}

/** Warnings for a new date: a day off, or a public holiday past the block's end, where days off are unknown. */
function newDateWarnings(date: string, calendar: SessionCalendar): string[] {
  const off = indexNonSchoolDays(calendar.nonSchoolDays)(date);
  if (off) return [`${day(date)} is a day off (${off.reason}).`];
  if (date > calendar.termEnd) {
    const holiday = publicHolidaysBetween(date, date)[0];
    if (holiday) return [`${day(date)} is a public holiday (${holiday.name}).`];
  }
  return [];
}

function baseFields(
  p: PlanInput,
): Pick<ChangeFields, "subjectId" | "classId" | "termId" | "reason"> &
  Partial<SessionTime> {
  return {
    subjectId: p.subject.id,
    classId: p.classId,
    termId: p.termId,
    reason: p.reason.trim(),
    ...(p.time
      ? { startTime: p.time.startTime, duration: p.time.duration }
      : {}),
  };
}

/** The original date of a session: its change's, or its own date on the pattern. */
function originalOf(ref: SessionRef): string | undefined {
  if (!ref.change) return ref.date;
  return ref.change.kind === "added" ? undefined : ref.change.originalDate;
}

type OnePlan = { writes: PlannedWrite[]; audit: PlannedAudit };

/** Moving an added session: its date is in its id, so a new date is a delete and a create. */
function planAddedMove(
  p: PlanInput,
  ref: SessionRef,
  before: SessionChange,
): OnePlan | string {
  const a = p.action;
  if (a.kind !== "move") return "An added session can only be moved or undone.";
  const newDate = a.newDates[ref.date];
  if (!newDate) return `Pick a new date for ${day(ref.date)}.`;
  const fields: ChangeFields = { ...baseFields(p), kind: "added", newDate };
  const id = addedChangeId(p.subject.id, p.classId, newDate);
  const audit = { before, after: fields };
  if (id === before.id)
    return { writes: [{ op: "update", id, fields, before }], audit };
  return {
    writes: [
      { op: "delete", id: before.id, before },
      { op: "create", id, fields },
    ],
    audit,
  };
}

/** Postponing, moving or cancelling a pattern session, or one already postponed or cancelled (SC22). */
function planPostponeOrCancel(p: PlanInput, ref: SessionRef): OnePlan | string {
  const a = p.action;
  const before = ref.change;
  const original = originalOf(ref) as string;
  const newDate = a.kind === "move" ? (a.newDates[ref.date] ?? null) : null;
  if (a.kind === "move" && !newDate)
    return `Pick a new date for ${day(ref.date)}.`;
  if (newDate === original)
    return `${day(original)} is the session's own date. To put it back, use Undo change.`;
  const { startTime, duration, ...untimed } = baseFields(p);
  const cancel = a.kind === "cancel";
  const fields: ChangeFields = {
    ...untimed,
    ...(!cancel && startTime ? { startTime, duration } : {}),
    kind: cancel ? "cancelled" : "postponed",
    originalDate: original,
    newDate,
  };
  const id = changeId(p.subject.id, p.classId, original);
  return {
    writes: before
      ? [{ op: "update", id, fields, before }]
      : [{ op: "create", id, fields }],
    audit: { before, after: fields },
  };
}

/** The writes for one session and its audit entry, or an error. */
function planOne(p: PlanInput, ref: SessionRef): OnePlan | string {
  const before = ref.change;
  if (p.action.kind === "undo") {
    if (!before) return "This session has no change to undo.";
    return {
      writes: [{ op: "delete", id: before.id, before }],
      audit: { before, after: null },
    };
  }
  if (p.action.kind === "add") return "Add a session doesn't act on a session.";
  if (before?.kind === "added") return planAddedMove(p, ref, before);
  return planPostponeOrCancel(p, ref);
}

/** The changes of this subject and class after the writes. */
function changesAfter(
  changes: SessionChange[],
  writes: PlannedWrite[],
): SessionChange[] {
  const byId = new Map(changes.map((c) => [c.id, c]));
  for (const w of writes) {
    if (w.op === "delete") byId.delete(w.id);
    else byId.set(w.id, { id: w.id, ...w.fields });
  }
  return [...byId.values()];
}

/** A new date that is already a session of the subject and class after the save (section 9.1), or null. */
function clashError(
  p: PlanInput,
  after: SessionChange[],
  writes: PlannedWrite[],
): string | null {
  const applied = applicableChanges(p.subject, p.classId, p.calendar, after);
  const takenAway = new Set(
    applied.flatMap((c) =>
      c.kind === "added" ? [] : [c.originalDate as string],
    ),
  );
  for (const w of writes) {
    const date = w.op === "delete" ? null : w.fields.newDate;
    if (!date) continue;
    const onPattern =
      isPatternDate(date, p.subject, p.calendar) && !takenAway.has(date);
    const twice = applied.some(
      (c) => c.id !== w.id && c.kind !== "cancelled" && c.newDate === date,
    );
    if (onPattern || twice)
      return `${day(date)} is already a session of this subject and class.`;
  }
  return null;
}

/**
 * An undo brings a session back on its original date; refused while another session of the subject and class now
 * falls on that date (moved or added there once it was free), or the two would share one date and one register.
 */
function restoreError(
  p: PlanInput,
  after: SessionChange[],
  writes: PlannedWrite[],
): string | null {
  const applied = applicableChanges(p.subject, p.classId, p.calendar, after);
  for (const w of writes) {
    if (w.op !== "delete" || w.before.kind === "added") continue;
    const original = w.before.originalDate;
    if (!original || writes.some((x) => x.op !== "delete" && x.id === w.id))
      continue;
    if (applied.some((c) => c.kind !== "cancelled" && c.newDate === original))
      return `${day(original)} now holds another session of this subject and class. Move or undo that session first.`;
  }
  return null;
}

/** The class's subject-end doc after the save (section 5.2): custom mode only, when a session runs past the end. */
function planEnd(p: PlanInput, after: SessionChange[]): PlannedEnd | null {
  const id = subjectEndId(p.subject.id, p.classId, p.termId);
  const before = p.ends.find((e) => e.id === id);
  const applied = applicableChanges(
    p.subject,
    p.classId,
    p.calendar,
    after,
  ).filter((c) => c.termId === p.termId);
  const end = subjectEnd(p.calendar.termEnd, applied, p.calendarMode);
  if (end <= p.calendar.termEnd)
    return before ? { op: "delete", id, before } : null;
  const named = applied
    .filter((c) => c.kind !== "cancelled" && c.newDate === end)
    .map((c) => c.id)
    .sort()[0];
  if (before && before.endDate === end && before.changeId === named)
    return null;
  return { op: "set", id, endDate: end, changeId: named, before };
}

function reasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < 1) return "Give a reason.";
  if (trimmed.length > MAX_REASON)
    return `Keep the reason to ${MAX_REASON} characters.`;
  return null;
}

/** A start in 15-minute steps (the rules' pattern) and a length of 15 minutes to 8 hours. */
function timeError(time: SessionTime | undefined): string | null {
  if (!time) return null;
  if (!/^([01][0-9]|2[0-3]):(00|15|30|45)$/.test(time.startTime))
    return "Pick a start time in 15-minute steps.";
  const d = time.duration;
  if (!Number.isInteger(d) || d < 15 || d > 480)
    return "A session lasts from 15 minutes to 8 hours.";
  return null;
}

function inputError(p: PlanInput): string | null {
  if (p.action.kind !== "add" && p.sessions.length === 0)
    return "Choose at least one session.";
  if (p.sessions.length > MAX_SESSIONS_PER_SAVE)
    return `Choose at most ${MAX_SESSIONS_PER_SAVE} sessions per save.`;
  return reasonError(p.reason) ?? timeError(p.time);
}

/** The plan for one save, or why it can't be made. */
export function planSessionSave(p: PlanInput): SessionPlan | { error: string } {
  const bad = inputError(p);
  if (bad) return { error: bad };
  const writes: PlannedWrite[] = [];
  const audits: PlannedAudit[] = [];
  if (p.action.kind === "add") {
    if (!p.time)
      return { error: "Give the added session a start time and length." };
    const newDate = p.action.newDate;
    if (!isIsoDateString(newDate))
      return { error: "Pick a date for the added session." };
    const fields: ChangeFields = { ...baseFields(p), kind: "added", newDate };
    writes.push({
      op: "create",
      id: addedChangeId(p.subject.id, p.classId, newDate),
      fields,
    });
    audits.push({ after: fields });
  } else {
    for (const ref of p.sessions) {
      const one = planOne(p, ref);
      if (typeof one === "string") return { error: one };
      writes.push(...one.writes);
      audits.push(one.audit);
    }
  }
  const newDates = writes.flatMap((w) =>
    w.op !== "delete" && w.fields.newDate ? [w.fields.newDate] : [],
  );
  for (const date of newDates) {
    const limit = newDateLimitError(date, p.calendar, p.calendarMode);
    if (limit) return { error: limit };
  }
  if (new Set(newDates).size < newDates.length)
    return { error: "Give each session a different new date." };
  const after = changesAfter(p.changes, writes);
  const clash = clashError(p, after, writes) ?? restoreError(p, after, writes);
  if (clash) return { error: clash };
  return {
    writes,
    end: planEnd(p, after),
    audits,
    warnings: [
      ...new Set(newDates.flatMap((d) => newDateWarnings(d, p.calendar))),
    ],
  };
}
