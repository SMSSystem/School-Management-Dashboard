// Pure logic behind the student dashboard's "next class" card. Timetable slots
// are weekly-recurring (days + startTime + duration), so the next occurrence has
// to be computed from them, limited to each slot's term and skipping
// non-school days.

import { inRangeIso } from './isoDate';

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

// Every class occurrence from `firstDay` to `lastDay` (both local dates, inclusive), day by day in slot order: a slot
// meets on its weekly days, inside its term's dates, never on a non-school day, and only with a valid start time.
// The one date loop behind upcomingClasses ("what is next?") and classDatesInRange ("which dates?").
function* slotOccurrences(
  slots: SlotLite[],
  termRanges: Record<string, DateRange>,
  nonSchoolDays: DateRange[],
  firstDay: Date,
  lastDay: Date,
): Generator<SlotOccurrence> {
  const last = lastDay.getTime();
  for (let day = firstDay; day.getTime() <= last; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
    const iso = isoDate(day);
    if (nonSchoolDays.some((r) => inRangeIso(iso, r.start, r.end))) continue;
    const key = DAY_KEYS[day.getDay()];
    for (const slot of slots) {
      if (!slot.days.includes(key)) continue;
      const term = termRanges[slot.termId];
      if (term && !inRangeIso(iso, term.start, term.end)) continue;
      const [h, m] = slot.startTime.split(':').map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) continue;
      const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      yield { day, iso, slot, start, end: new Date(start.getTime() + slot.duration * 60_000) };
    }
  }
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
): UpcomingClass[] {
  const found: UpcomingClass[] = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const lastDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + horizonDays);

  for (const { slot, start, end } of slotOccurrences(slots, termRanges, nonSchoolDays, today, lastDay)) {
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
): Set<string> {
  const found = new Set<string>();
  if (slots.length === 0) return found;
  for (const { iso } of slotOccurrences(slots, termRanges, nonSchoolDays, parseIso(startIso), parseIso(endIso))) {
    found.add(iso);
  }
  return found;
}
