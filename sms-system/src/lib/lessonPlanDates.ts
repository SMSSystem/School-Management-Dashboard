import { DAY_KEYS, type DayKey } from "./scheduleDay";
import { weekdayOfIso } from "./isoDate";
import { shortDate } from "./blockDates";
import type { SessionChange } from "./sessions";
import {
  nonSchoolLabel,
  nonSchoolRangeOn,
  type NonSchoolRange,
} from "./nonSchoolDays";

// Warnings about a lesson plan's dates and timing (LESSON_PLANS_FEATURE_SPEC.md section 5, L5), in both calendar modes.
// They inform and never block saving: a date outside the chosen term or time block, on a weekday it doesn't meet, on
// one of its non-school days, or on a day none of the chosen timetable slots meets; and activities that run longer
// than the slot. Since session changes PR SC-D3 (SESSION_CHANGES_SPEC.md section 7), a date that is a moved or added
// session of a chosen class counts as a session, and a postponed or cancelled one warns, naming the class. Pure; dates
// are the app's 'YYYY-MM-DD' strings.

/** The chosen term's or time block's facts (lib/schedule's ScheduleTerm, or a term with no calendar yet). */
export type PlanTermDays = {
  start: string;
  end: string;
  /** Mon = 1 … Sat = 6. */
  schoolWeekDays: readonly number[];
  nonSchool: readonly NonSchoolRange[];
};

export type PlanSlotDays = { days: readonly DayKey[]; duration: number };

/** A chosen class's session taken away from a date: postponed (newDate null while TBD) or cancelled. */
export type ChangedSession = {
  className: string;
  change: "postponed" | "cancelled";
  newDate: string | null;
};

/** The plan's session changes, by date: where a chosen class has a moved or added session, and where one was taken away. */
export type PlanSessionDays = {
  held: ReadonlySet<string>;
  changed: ReadonlyMap<string, readonly ChangedSession[]>;
};

export type DateWarning =
  | { kind: "outside" }
  | { kind: "notMeeting" }
  | { kind: "nonSchool"; range: NonSchoolRange }
  | { kind: "notSlotDay" }
  | ({ kind: "changed" } & ChangedSession);

/**
 * The session changes of the plan's subject and chosen classes, by date. A moved (postponed with a new date) or added
 * session holds its new date; a postponed or cancelled one marks its original date. A class missing from `classes`
 * (no longer offered) is named "a class".
 */
export function planSessionDays(
  changes: readonly SessionChange[],
  subjectId: string,
  classes: readonly { id: string; name: string }[],
): PlanSessionDays {
  const names = new Map(classes.map((c) => [c.id, c.name]));
  const held = new Set<string>();
  const changed = new Map<string, ChangedSession[]>();
  for (const c of changes) {
    if (c.subjectId !== subjectId || !names.has(c.classId)) continue;
    if (c.newDate && c.kind !== "cancelled") held.add(c.newDate);
    if (c.kind === "added" || !c.originalDate) continue;
    const list = changed.get(c.originalDate) ?? [];
    list.push({
      className: names.get(c.classId) || "a class",
      change: c.kind,
      newDate: c.kind === "postponed" ? c.newDate : null,
    });
    changed.set(c.originalDate, list);
  }
  return { held, changed };
}

const dayKeyOf = (iso: string): DayKey | null => {
  const day = weekdayOfIso(iso);
  return day >= 1 && day <= 6 ? DAY_KEYS[day - 1] : null;
};

/** The term's warning for a date: outside it, on a day it doesn't meet, or a day off. A held date gets only the last. */
function termWarning(
  iso: string,
  term: PlanTermDays,
  held: boolean,
): DateWarning | null {
  if (!held && (iso < term.start || iso > term.end)) return { kind: "outside" };
  if (!held && !term.schoolWeekDays.includes(weekdayOfIso(iso)))
    return { kind: "notMeeting" };
  const range = nonSchoolRangeOn(iso, term.nonSchool);
  return range ? { kind: "nonSchool", range } : null;
}

/** Whether none of the chosen slots meets on that day of the week. */
function offSlotDays(iso: string, slots: readonly PlanSlotDays[]): boolean {
  const key = dayKeyOf(iso);
  return !key || !slots.some((s) => s.days.includes(key));
}

/** The warnings for one date; empty when it fits. A held date (a moved or added session) is checked only for days off. */
export function dateWarnings(
  iso: string,
  term: PlanTermDays | undefined,
  slots: readonly PlanSlotDays[],
  sessions?: PlanSessionDays,
): DateWarning[] {
  const held = !!sessions?.held.has(iso);
  const warnings: DateWarning[] = [];
  const fromTerm = term ? termWarning(iso, term, held) : null;
  if (fromTerm) warnings.push(fromTerm);
  for (const c of sessions?.changed.get(iso) ?? [])
    warnings.push({ kind: "changed", ...c });
  if (!held && slots.length > 0 && offSlotDays(iso, slots))
    warnings.push({ kind: "notSlotDay" });
  return warnings;
}

/** A warning in words; "Term" or "Time block" by the school's calendar. */
export function dateWarningText(w: DateWarning, termLabel: string): string {
  const term = termLabel.toLowerCase();
  switch (w.kind) {
    case "outside":
      return `This date is outside the chosen ${term}.`;
    case "notMeeting":
      return `The ${term} doesn't meet on this day of the week.`;
    case "nonSchool":
      return `Not a school day. ${nonSchoolLabel(w.range)}.`;
    case "notSlotDay":
      return "None of the chosen timetable slots is on this day.";
    case "changed":
      return changedText(w);
  }
}

/** "1A's session on this date was moved to 19 Jan 2027." The text is plain, so "TBD" is spelled out (spec 9.3). */
function changedText(c: ChangedSession): string {
  const what =
    c.change === "cancelled"
      ? "was cancelled"
      : c.newDate
        ? `was moved to ${shortDate(c.newDate)}`
        : "was postponed; its new date is to be determined";
  return `${c.className}'s session on this date ${what}.`;
}

/** A note when the activities run longer than the longest chosen slot; null when they fit or no slot is chosen. */
export function minutesWarning(
  totalMinutes: number,
  slots: readonly PlanSlotDays[],
): string | null {
  if (slots.length === 0 || totalMinutes <= 0) return null;
  const length = Math.max(...slots.map((s) => s.duration));
  return totalMinutes > length
    ? `The activities take ${totalMinutes} minutes; the lesson is ${length} minutes long.`
    : null;
}

/** One row of the editor's slot choices; `missing` when the plan has it but the timetable no longer offers it. */
export type SlotChoiceRow = { id: string; label: string; missing: boolean };

/**
 * The slots offered, then any chosen slot they no longer include (another term, subject or class, or a slot since
 * removed from the timetable), with its saved label, so it can still be unticked.
 */
export function slotChoiceRows(
  options: readonly { id: string; label: string }[],
  chosenIds: readonly string[],
  savedLabels: Readonly<Record<string, string>>,
): SlotChoiceRow[] {
  const offered = new Set(options.map((o) => o.id));
  return [
    ...options.map((o) => ({ id: o.id, label: o.label, missing: false })),
    ...chosenIds
      .filter((id) => !offered.has(id))
      .map((id) => ({
        id,
        label: savedLabels[id] || "Timetable slot",
        missing: true,
      })),
  ];
}

const DAY_SHORT: Record<DayKey, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
};

/** "Mon, Wed 09:00–09:45 · 5A": a slot as the editor lists it and the plan stores it (at most 80 characters). */
export function slotLabel(slot: {
  days: readonly DayKey[];
  startTime: string;
  duration: number;
  className?: string;
}): string {
  const [h, m] = slot.startTime.split(":").map(Number);
  const endMinutes = (h || 0) * 60 + (m || 0) + slot.duration;
  const end = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
  const days = slot.days.map((d) => DAY_SHORT[d]).join(", ");
  const label = `${days} ${slot.startTime}–${end}${slot.className ? ` · ${slot.className}` : ""}`;
  return label.slice(0, 80);
}
