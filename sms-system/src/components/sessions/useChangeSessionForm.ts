import { useState } from "react";
import { addDaysIso, todayIso } from "@/lib/isoDate";
import {
  planSessionSave,
  sessionDatesFor,
  type EngineSubject,
  type SessionAction,
  type SessionCalendar,
  type SessionChange,
  type SessionRef,
  type SessionTime,
} from "@/lib/sessions";
import { SessionSaveError, saveSessionChanges } from "@/lib/sessionChangeSave";

// The Change session dialog's state and its save (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, 9.1). The plan is
// made on every render from what is loaded, so warnings show as the person types; the save plans again from a fresh
// read and runs the plan in a transaction (lib/sessionChangeSave.ts).

/** Who saves, and the subject, class and block the dialog works in. */
export type ChangeSessionContext = {
  institutionId: string;
  uid: string;
  name: string;
  subject: EngineSubject & { name: string };
  classId: string;
  className: string;
  termId: string;
  calendar: SessionCalendar;
  calendarMode: string | undefined;
  /** The loaded changes of this subject and class in the block. */
  changes: SessionChange[];
  /** An admin, who may read and move every assignment of the class, not only their own (SC7). */
  allAssignments: boolean;
};

/** A session from the register (with its change, when it has one), or Add a session. */
export type ChangeSessionTarget =
  | { kind: "change"; ref: SessionRef }
  | { kind: "add" };

export type ActionChoice = "move" | "tbd" | "cancel" | "undo";

/** What can happen to a session (SC22: postponed and cancelled switch; an added session stays added). */
export function actionsFor(change: SessionChange | undefined): ActionChoice[] {
  if (!change) return ["move", "tbd", "cancel"];
  if (change.kind === "added") return ["move", "undo"];
  if (change.kind === "cancelled") return ["move", "tbd", "undo"];
  return ["move", "tbd", "cancel", "undo"];
}

const SAVED_MESSAGE: Record<ActionChoice | "add", string> = {
  move: "Session moved.",
  tbd: "Session postponed, new date to be determined.",
  cancel: "Session cancelled.",
  undo: "Change undone.",
  add: "Session added.",
};

function timeOf(change: SessionChange | undefined): SessionTime | null {
  return change?.startTime && change.duration
    ? { startTime: change.startTime, duration: change.duration }
    : null;
}

/** The later sessions of the pattern, after today and the chosen date, to the block's end: none has a saved register. */
function laterSessionDates(
  ctx: ChangeSessionContext,
  chosen: string,
): string[] {
  const today = todayIso();
  const after = chosen > today ? chosen : today;
  return sessionDatesFor(
    ctx.subject,
    ctx.classId,
    ctx.calendar,
    ctx.changes,
    addDaysIso(after, 1),
    ctx.calendar.termEnd,
  )
    .filter((d) => d.origin === "pattern")
    .map((d) => d.date);
}

type FormValues = {
  action: ActionChoice;
  selected: string[];
  newDates: Record<string, string>;
  addDate: string;
  time: SessionTime | null;
  reason: string;
};

/** What the form asks the planner for. An undo deletes the change, so it asks for no reason: its audit entry says "… undone". */
function requestOf(
  target: ChangeSessionTarget,
  ref: SessionRef | null,
  v: FormValues,
): {
  sessions: SessionRef[];
  action: SessionAction;
  time?: SessionTime;
  reason: string;
} {
  if (target.kind === "add")
    return {
      sessions: [],
      action: { kind: "add", newDate: v.addDate },
      time: v.time ?? undefined,
      reason: v.reason,
    };
  const sessions = v.selected.map((date) =>
    date === ref?.date ? ref : { date },
  );
  if (v.action === "move")
    return {
      sessions,
      action: { kind: "move", newDates: v.newDates },
      time: v.time ?? undefined,
      reason: v.reason,
    };
  return {
    sessions,
    action: { kind: v.action },
    reason: v.action === "undo" ? "Undone" : v.reason,
  };
}

export function useChangeSessionForm(
  ctx: ChangeSessionContext,
  target: ChangeSessionTarget,
  online: boolean,
  onSaved: (message: string) => void,
) {
  const ref = target.kind === "change" ? target.ref : null;
  const change = ref?.change;
  const choices = actionsFor(change);
  const [action, setAction] = useState<ActionChoice>(choices[0]);
  const [selected, setSelected] = useState<string[]>(ref ? [ref.date] : []);
  const [newDates, setNewDates] = useState<Record<string, string>>(
    ref && change?.newDate ? { [ref.date]: change.newDate } : {},
  );
  const [addDate, setAddDate] = useState("");
  const [time, setTime] = useState<SessionTime | null>(timeOf(change));
  const [reason, setReason] = useState(change?.reason ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const laterDates = ref && !change ? laterSessionDates(ctx, ref.date) : [];
  const request = requestOf(target, ref, {
    action,
    selected,
    newDates,
    addDate,
    time,
    reason,
  });
  const preview = planSessionSave({ ...ctx, ends: [], ...request });

  function toggle(date: string) {
    setSelected((prev) =>
      prev.includes(date)
        ? prev.filter((d) => d !== date)
        : [...prev, date].sort(),
    );
  }

  async function save() {
    if (!online || saving) return;
    if ("error" in preview) {
      setError(preview.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSessionChanges({
        ...ctx,
        subjectName: ctx.subject.name,
        ...request,
      });
      const message = SAVED_MESSAGE[target.kind === "add" ? "add" : action];
      onSaved(
        saved.assignmentNote ? `${message} ${saved.assignmentNote}` : message,
      );
    } catch (e) {
      setError(
        e instanceof SessionSaveError
          ? e.message
          : "Save failed. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  return {
    ref,
    change,
    choices,
    action,
    setAction,
    selected,
    toggle,
    laterDates,
    newDates,
    setNewDate: (date: string, value: string) =>
      setNewDates((prev) => ({ ...prev, [date]: value })),
    addDate,
    setAddDate,
    time,
    setTime,
    reason,
    setReason,
    saving,
    error,
    warnings: "error" in preview ? [] : preview.warnings,
    save,
  };
}
