import { DAY_KEYS, type DayKey } from "./scheduleDay";

// Warnings about a lesson plan's dates and timing (LESSON_PLANS_FEATURE_SPEC.md section 5, L5), in both calendar modes.
// They inform and never block saving: a date outside the chosen term or time block, on a weekday it doesn't meet, on
// one of its non-school days, or on a day none of the chosen timetable slots meets; and activities that run longer
// than the slot. Pure; dates are the app's 'YYYY-MM-DD' strings.

/** The chosen term's or time block's facts (lib/schedule's ScheduleTerm, or a term with no calendar yet). */
export type PlanTermDays = {
  start: string;
  end: string;
  /** Mon = 1 … Sat = 6. */
  schoolWeekDays: readonly number[];
  nonSchool: readonly { start: string; end: string; reason: string }[];
};

export type PlanSlotDays = { days: readonly DayKey[]; duration: number };

export type DateWarning =
  | { kind: "outside" }
  | { kind: "notMeeting" }
  | { kind: "nonSchool"; reason: string }
  | { kind: "notSlotDay" };

/** Mon = 1 … Sun = 0, read at noon UTC so no time zone moves the day. */
const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

const dayKeyOf = (iso: string): DayKey | null => {
  const day = weekdayOf(iso);
  return day >= 1 && day <= 6 ? DAY_KEYS[day - 1] : null;
};

/** The warnings for one date; empty when it fits. */
export function dateWarnings(
  iso: string,
  term: PlanTermDays | undefined,
  slots: readonly PlanSlotDays[],
): DateWarning[] {
  const warnings: DateWarning[] = [];
  if (term) {
    if (iso < term.start || iso > term.end) warnings.push({ kind: "outside" });
    else if (!term.schoolWeekDays.includes(weekdayOf(iso)))
      warnings.push({ kind: "notMeeting" });
    else {
      const off = term.nonSchool.find((r) => r.start <= iso && iso <= r.end);
      if (off) warnings.push({ kind: "nonSchool", reason: off.reason });
    }
  }
  if (slots.length > 0) {
    const key = dayKeyOf(iso);
    if (!key || !slots.some((s) => s.days.includes(key)))
      warnings.push({ kind: "notSlotDay" });
  }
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
      return w.reason ? `Not a school day: ${w.reason}.` : "Not a school day.";
    case "notSlotDay":
      return "None of the chosen timetable slots is on this day.";
  }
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
