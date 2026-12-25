// Pure logic behind the student dashboard's "next class" card. Timetable slots
// are weekly-recurring (days + startTime + duration), so the next occurrence has
// to be computed from them, limited to each slot's term and skipping
// non-school days.

import { inRangeIso } from './isoDate';
import type { SlotChanges } from './sessions/slotChanges';

/** Session changes laid on the slots (sessions/slotChanges.ts): lessons taken away, and moved or added meetings. */
export type HomeChanges = SlotChanges<SlotLite>;

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export type SlotLite = {
  id: string;
  termId: string;
  // Denormalised term / time-block name, for labelling cards when several blocks show at once.
  termName?: string;
  subjectName: string;
  // Which class and subject the slot is for, so a student's additional classes can be limited to the
  // subjects they take (lib/studentClasses.ts). Absent on slots cached before these were stored.
  classId?: string;
  subjectId?: string;
  teacherName?: string;
  room?: string;
  days: string[];
  startTime: string; // "HH:mm"
  duration: number; // minutes
};

// Inclusive ISO "YYYY-MM-DD" bounds.
export type DateRange = { start: string; end: string };

export type UpcomingClass = {
  slotId: string;
  subjectName: string;
  teacherName?: string;
  room?: string;
  start: Date;
  end: Date;
  inProgress: boolean;
  // "Today" | "Tomorrow" | e.g. "Mon, Oct 6"
  dayLabel: string;
};

// The date in a Date's LOCAL fields. The Schedule's clock is Jamaica's wall clock (useMinuteClock), so this gives
// Jamaica's date there; for an instant or a noon-UTC date use isoDate.ts instead.
export function isoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function dayLabel(date: Date, now: Date): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatClassTime(start: Date, end: Date): string {
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  return `${start.toLocaleTimeString(undefined, opts)} – ${end.toLocaleTimeString(undefined, opts)}`;
}

type SlotOccurrence = { day: Date; iso: string; slot: SlotLite; start: Date; end: Date };

function occurrenceAt(day: Date, iso: string, slot: SlotLite, startTime: string, duration: number): SlotOccurrence | null {
  const [h, m] = startTime.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  return { day, iso, slot, start, end: new Date(start.getTime() + duration * 60_000) };
}

/** Whether a slot's weekly lesson takes place on a date: its day, inside its term, not taken away by a change. */
function meetsOn(
  slot: SlotLite,
  day: Date,
  iso: string,
  termRanges: Record<string, DateRange>,
  changes?: HomeChanges,
): boolean {
  const term = termRanges[slot.termId];
  return (
    slot.days.includes(DAY_KEYS[day.getDay()]) &&
    (!term || inRangeIso(iso, term.start, term.end)) &&
    !changes?.awayOn(slot, iso)
  );
}

/** The moved and added meetings from `first` to `last`, except where the same slot already meets that day. */
function* movedOccurrences(
  changes: HomeChanges | undefined,
  first: string,
  last: string,
  met: Set<string>,
): Generator<SlotOccurrence> {
  for (const m of changes?.meetings ?? []) {
    if (m.date < first || m.date > last || met.has(`${m.slot.id}|${m.date}`)) continue;
    const occurrence = occurrenceAt(parseIso(m.date), m.date, m.slot, m.startTime, m.duration);
    if (occurrence) yield occurrence;
  }
}

// Every class occurrence from `firstDay` to `lastDay` (both local dates, inclusive), day by day in slot order: a slot
// meets on its weekly days, inside its term's dates, never on a non-school day, and only with a valid start time.
// With session changes (SESSION_CHANGES_SPEC.md, section 7), a postponed or cancelled lesson is skipped and the moved
// and added meetings follow (not where the same slot already meets that day). The one date loop behind
// upcomingClasses ("what is next?") and classDatesInRange ("which dates?").
function* slotOccurrences(
  slots: SlotLite[],
  termRanges: Record<string, DateRange>,
  nonSchoolDays: DateRange[],
  firstDay: Date,
  lastDay: Date,
  changes?: HomeChanges,
): Generator<SlotOccurrence> {
  const last = lastDay.getTime();
  const met = new Set<string>();
  for (let day = firstDay; day.getTime() <= last; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const iso = isoDate(day);
    if (nonSchoolDays.some((r) => inRangeIso(iso, r.start, r.end))) continue;
    for (const slot of slots) {
      if (!meetsOn(slot, day, iso, termRanges, changes)) continue;
      const occurrence = occurrenceAt(day, iso, slot, slot.startTime, slot.duration);
      if (!occurrence) continue;
      met.add(`${slot.id}|${iso}`);
      yield occurrence;
    }
  }
  yield* movedOccurrences(changes, isoDate(firstDay), isoDate(lastDay), met);
}

// The next `limit` class occurrences at or after `now` (a class already under
// way counts, flagged inProgress). Looks `horizonDays` ahead, which comfortably
// covers a week plus a holiday gap.
export function upcomingClasses(
  slots: SlotLite[],
  termRanges: Record<string, DateRange>,
  nonSchoolDays: DateRange[],
  now: Date,
  limit = 4,
  horizonDays = 14,
  changes?: HomeChanges,
): UpcomingClass[] {
  const found: UpcomingClass[] = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lastDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + horizonDays);

  for (const { slot, start, end } of slotOccurrences(slots, termRanges, nonSchoolDays, today, lastDay, changes)) {
    if (end.getTime() <= now.getTime()) continue; // already over
    found.push({
      slotId: slot.id,
      subjectName: slot.subjectName,
      teacherName: slot.teacherName,
      room: slot.room,
      start,
      end,
      inProgress: start.getTime() <= now.getTime(),
      dayLabel: dayLabel(start, now),
    });
  }

  return found.sort((a, b) => a.start.getTime() - b.start.getTime()).slice(0, limit);
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Every ISO date in [startIso, endIso] (inclusive) on which at least one slot
// has a class: the same rules as upcomingClasses, but answering "which dates?"
// instead of "what is next?". Used to mark class days on the dashboard calendar.
export function classDatesInRange(
  slots: SlotLite[],
  termRanges: Record<string, DateRange>,
  nonSchoolDays: DateRange[],
  startIso: string,
  endIso: string,
  changes?: HomeChanges,
): Set<string> {
  const found = new Set<string>();
  if (slots.length === 0) return found;
  for (const { iso } of slotOccurrences(slots, termRanges, nonSchoolDays, parseIso(startIso), parseIso(endIso), changes)) {
    found.add(iso);
  }
  return found;
}
