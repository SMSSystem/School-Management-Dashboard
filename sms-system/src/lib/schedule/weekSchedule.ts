// The Schedule page's week (docs/miscellaneous-specs/SCHEDULE_PAGE_REDESIGN_SPEC.md). Pure: no React, no Firestore.
//
// Words (D1): the TIMETABLE is the recurring weekly pattern, the `timetable_slots` documents (days, a start time and
// a length, tied to one term). The SCHEDULE is that pattern laid on real dates, which is what this module builds.
// A lesson is one slot on one date; it is computed here and never stored.
//
// Rows (D4): there are no periods in this app, so the rows are the start times actually used in the week. A future
// bell schedule (BACKLOG) would replace `rowsOf` below with the school's periods and breaks.
//
// Terms (D5, D14): the week decides the term. A lesson shows on a date only when its slot's term teaches that day.
// The calendar loaded covers only the active academic year (academic mode) or the active time blocks (custom mode),
// so the page never goes outside `bounds`.
//
// Custom mode (D16-D18): time blocks can run at the same time, each with its own school days and non-school days.
// A day is off only when no running term or block teaches; otherwise each lesson follows its own block, and the
// blocks that are off that day are listed in `notes`.

import { isoDate } from "@/lib/nextClass";
import {
  addDaysIso,
  inRangeIso,
  mondayOfIso,
  weekdayOfIso,
} from "@/lib/isoDate";
import { nonSchoolRangeOn, type NonSchoolRange } from "@/lib/nonSchoolDays";
import { DAY_KEYS, type DayKey } from "@/lib/scheduleDay";
import {
  slotChanges,
  type ExtraMeeting,
  type SlotChanges,
} from "@/lib/sessions/slotChanges";
import type { SessionChange } from "@/lib/sessions/types";

/** Whose week: a class's, a teacher's, or a student's merged week (students and parents only, D15). */
export type ScheduleOf = { by: "class" | "teacher" | "student"; id: string };

export type CalendarMode = "academic" | "custom";

export type DateRange = { start: string; end: string };

/** A term (academic mode) or a time block (custom mode), with its own year's school days and non-school days. */
export type ScheduleTerm = {
  id: string;
  name: string;
  start: string;
  end: string;
  /** Mon = 1 … Sat = 6 (Sunday is never a school day here). */
  schoolWeekDays: number[];
  nonSchool: (DateRange & { reason: string })[];
};

export type CalendarInput = {
  mode: CalendarMode;
  terms: ScheduleTerm[];
  /** The first and last date the page may show (D14); null when no term or block is active. */
  bounds: DateRange | null;
  /**
   * The latest moved or added session past `bounds.end` (SESSION_CHANGES_SPEC.md, section 7): the week arrows reach
   * it. Its days read as outside the terms unless they hold a moved or added lesson.
   */
  movedUntil?: string;
};

/** Why a whole day has no lessons. */
export type DayOff =
  | { kind: "weekday" } // no running term meets on this weekday
  | { kind: "nonSchool"; reason: string; range?: NonSchoolRange } // a holiday or break of the term (range: its kind, for the shared label)
  | { kind: "between" } // between terms or blocks
  | { kind: "outside" }; // before the first or after the last active term or block

export type WeekDay = {
  date: string;
  /** Sunday shows only in a week with a moved or added session that day (SESSION_CHANGES_SPEC.md, section 7). */
  key: DayKey | "sun";
  /** "Mon". */
  weekday: string;
  /** "23 Nov". */
  label: string;
  today: boolean;
  /** The terms or blocks that teach on this date. */
  teachingTermIds: string[];
  /** Set when no term or block teaches on this date. */
  off: DayOff | null;
  /** Terms or blocks that are off on a day others teach (custom mode, D16). */
  notes: { termName: string; reason: string }[];
};

export type WeekRow = { kind: "lessons" | "gap"; start: string; end: string };

export type ScheduleSlot = {
  id: string;
  termId: string;
  /** Which subject and class: how session changes find the slot. */
  subjectId?: string;
  classId?: string;
  subjectName: string;
  days?: string[];
  startTime?: string;
  duration: number;
};

/**
 * A session change on a card: "away" is the slot's lesson on a postponed or cancelled date, shown muted in place;
 * "moved" and "added" are meetings the change put on this date.
 */
export type CellStatus =
  | { kind: "away"; change: SessionChange }
  | { kind: "moved" | "added"; change: SessionChange };

export type WeekCell<S extends ScheduleSlot> = {
  /** Unique within its date and row (a list key). */
  key: string;
  slot: S;
  /** Null for a lesson of the timetable as it stands. */
  status: CellStatus | null;
  /** "HH:mm" end of this lesson (it can differ from its row's end). */
  end: string;
  now: boolean;
  /** Overlaps another lesson on the same date. */
  clash: boolean;
};

export type WeekSchedule<S extends ScheduleSlot> = {
  weekStart: string;
  days: WeekDay[];
  rows: WeekRow[];
  /** The lessons starting at `rowStart` on `date`, ordered by subject. */
  at: (date: string, rowStart: string) => WeekCell<S>[];
  /** Lessons that overlap another lesson (a postponed or cancelled one never does). */
  clashes: number;
  /** The lessons that take place: postponed and cancelled ones are not counted. */
  lessonCount: number;
  /** Name the term or block on each card: true when lessons of two or more are shown (D17). */
  showTermNames: boolean;
  /** The first week inside the bounds: the "previous week" arrow is disabled. */
  atStart: boolean;
  /** The last week inside the bounds: the "next week" arrow is disabled. */
  atEnd: boolean;
};

/** A free stretch at least this long between rows gets its own "Free time" row. */
export const GAP_ROW_MINUTES = 15;
/** How far ahead the opening week looks for a teaching day. */
const DEFAULT_WEEK_LOOKAHEAD_DAYS = 26 * 7;

const WEEKDAY_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;
const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

// ── Dates (local "YYYY-MM-DD" strings, never toISOString, which shifts the day in the Americas) ──────────────────

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isoDate(parseIso(value)) === value;
}

const inRange = (iso: string, r: DateRange): boolean =>
  inRangeIso(iso, r.start, r.end);

function minutesOf(hhmm: string | undefined): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function hhmmOf(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

// ── Terms and days ──────────────────────────────────────────────────────────────────────────────────────────────

/** The ids of the terms or blocks whose dates overlap the week starting on Monday `weekStart`. */
export function termsCovering(
  weekStart: string,
  calendar: CalendarInput,
): string[] {
  const week = { start: weekStart, end: addDaysIso(weekStart, 5) };
  return calendar.terms
    .filter((t) => t.start <= week.end && t.end >= week.start)
    .map((t) => t.id);
}

type DayInfo = Pick<WeekDay, "teachingTermIds" | "off" | "notes">;

function nonSchoolReason(term: ScheduleTerm, iso: string): string | null {
  return nonSchoolRangeOn(iso, term.nonSchool)?.reason ?? null;
}

/** Which terms teach on `iso`, and if none, why the day is off. */
export function dayInfo(iso: string, calendar: CalendarInput): DayInfo {
  const weekday = weekdayOfIso(iso);
  const covering = calendar.terms.filter((t) => inRange(iso, t));
  const meeting = covering.filter((t) => t.schoolWeekDays.includes(weekday));
  const teaching = meeting.filter((t) => nonSchoolReason(t, iso) === null);
  const offMeeting = meeting.filter((t) => nonSchoolReason(t, iso) !== null);

  if (teaching.length > 0) {
    return {
      teachingTermIds: teaching.map((t) => t.id),
      off: null,
      notes: offMeeting.map((t) => ({
        termName: t.name,
        reason: nonSchoolReason(t, iso) ?? "",
      })),
    };
  }
  let off: DayOff;
  if (offMeeting.length > 0)
    off = {
      kind: "nonSchool",
      reason: nonSchoolReason(offMeeting[0], iso) ?? "",
      range: nonSchoolRangeOn(iso, offMeeting[0].nonSchool) ?? undefined,
    };
  else if (covering.length > 0) off = { kind: "weekday" };
  else if (calendar.bounds && inRange(iso, calendar.bounds))
    off = { kind: "between" };
  else off = { kind: "outside" };
  return { teachingTermIds: [], off, notes: [] };
}

/** Is anything taught on `iso`? */
export function isTeachingDate(iso: string, calendar: CalendarInput): boolean {
  return dayInfo(iso, calendar).teachingTermIds.length > 0;
}

/** The last date the page may show: the bounds' end, or a later moved or added session's date. */
export function lastScheduleDate(calendar: CalendarInput): string | null {
  const end = calendar.bounds?.end ?? null;
  const moved = calendar.movedUntil;
  return end && moved && moved > end ? moved : end;
}

/** `weekStart`'s Monday, kept inside the bounds. */
export function clampWeek(weekStart: string, calendar: CalendarInput): string {
  const monday = mondayOfIso(weekStart);
  if (!calendar.bounds) return monday;
  const first = mondayOfIso(calendar.bounds.start);
  const last = mondayOfIso(lastScheduleDate(calendar) ?? calendar.bounds.end);
  if (monday < first) return first;
  if (monday > last) return last;
  return monday;
}

/**
 * The week the page opens on and "Today" returns to: this week, or the next week with a teaching day when none is
 * left this week (a weekend, a break), kept inside the bounds.
 */
export function defaultWeek(today: string, calendar: CalendarInput): string {
  let iso =
    calendar.bounds && today < calendar.bounds.start
      ? calendar.bounds.start
      : today;
  for (
    let i = 0;
    i < DEFAULT_WEEK_LOOKAHEAD_DAYS;
    i++, iso = addDaysIso(iso, 1)
  ) {
    if (calendar.bounds && iso > calendar.bounds.end) break;
    if (isTeachingDate(iso, calendar)) return clampWeek(iso, calendar);
  }
  return clampWeek(today, calendar);
}

// ── The week ────────────────────────────────────────────────────────────────────────────────────────────────────

type Lesson<S extends ScheduleSlot> = {
  key: string;
  slot: S;
  date: string;
  start: number;
  end: number;
  status: CellStatus | null;
};

const WEEK_KEYS = [...DAY_KEYS, "sun"] as const;

/** The days shown, as offsets from Monday: Monday to Friday, then Saturday and Sunday when asked for. */
function weekDays(
  weekStart: string,
  offsets: number[],
  calendar: CalendarInput,
  today: string,
): WeekDay[] {
  return offsets.map((i) => {
    const date = addDaysIso(weekStart, i);
    const d = parseIso(date);
    return {
      date,
      key: WEEK_KEYS[i],
      weekday: WEEKDAY_SHORT[d.getDay()],
      label: `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`,
      today: date === today,
      ...dayInfo(date, calendar),
    };
  });
}

/** A row's displayed end: its lessons' most common end, the earlier on a tie. */
function commonEnd(ends: number[]): number {
  const counts = new Map<number, number>();
  for (const e of ends) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

/**
 * The rows: one per distinct start time, ending at its lessons' most common end. A "Free time" row is added only when
 * no lesson of the week is still running: the gap starts at the latest end of every lesson started so far (`busyUntil`),
 * so a double lesson on one day never shows as free time (rows are shared by every day of the week).
 */
function rowsOf<S extends ScheduleSlot>(lessons: Lesson<S>[]): WeekRow[] {
  const endsByStart = new Map<number, number[]>();
  for (const l of lessons)
    endsByStart.set(l.start, [...(endsByStart.get(l.start) ?? []), l.end]);
  const starts = [...endsByStart.keys()].sort((a, b) => a - b);
  const rows: WeekRow[] = [];
  let busyUntil = -1;
  starts.forEach((start, i) => {
    const ends = endsByStart.get(start) ?? [];
    busyUntil = Math.max(busyUntil, ...ends);
    rows.push({
      kind: "lessons",
      start: hhmmOf(start),
      end: hhmmOf(commonEnd(ends)),
    });
    const next = starts[i + 1];
    if (next !== undefined && next - busyUntil >= GAP_ROW_MINUTES) {
      rows.push({ kind: "gap", start: hhmmOf(busyUntil), end: hhmmOf(next) });
    }
  });
  return rows;
}

/** Does the slot have a lesson on this day: its term teaches that date, and it meets on that weekday? */
function meetsOn(slot: ScheduleSlot, day: WeekDay): boolean {
  return (
    day.teachingTermIds.includes(slot.termId) &&
    (slot.days ?? []).includes(day.key)
  );
}

/** Each slot on each day it meets, skipping slots without a usable start time; a lesson taken away is "away". */
function patternLessons<S extends ScheduleSlot>(
  slots: S[],
  days: WeekDay[],
  awayOn: SlotChanges<S>["awayOn"],
): Lesson<S>[] {
  return days.flatMap((day) =>
    slots.flatMap((slot): Lesson<S>[] => {
      const start = minutesOf(slot.startTime);
      if (start === null || !meetsOn(slot, day)) return [];
      const away = awayOn(slot, day.date);
      return [
        {
          key: slot.id,
          slot,
          date: day.date,
          start,
          end: start + slot.duration,
          status: away ? { kind: "away", change: away } : null,
        },
      ];
    }),
  );
}

/**
 * The week's lessons: the timetable's, a lesson a postponement or cancellation took away staying in place, marked
 * "away"; then the moved and added meetings, on any day shown (a day off or past the block's end included), unless
 * the slot already meets that day.
 */
function lessonsOf<S extends ScheduleSlot>(
  slots: S[],
  days: WeekDay[],
  changes: SessionChange[],
): Lesson<S>[] {
  const dates = days.map((d) => d.date);
  const { awayOn, meetings } = slotChanges(
    slots,
    changes,
    dates[0] ?? "",
    dates[dates.length - 1] ?? "",
  );
  const lessons = patternLessons(slots, days, awayOn);
  const shown = new Set(dates);
  const taken = new Set(
    lessons.filter((l) => !l.status).map((l) => `${l.slot.id}|${l.date}`),
  );
  const extra = meetings
    .filter((m) => shown.has(m.date) && !taken.has(`${m.slot.id}|${m.date}`))
    .map(extraLesson);
  return [...lessons, ...extra];
}

/**
 * A day that holds a moved or added lesson is not "No classes" or outside the terms any more: that label goes. A
 * holiday keeps its name, so a lesson moved onto one shows where it falls.
 */
function withMovedLessons<S extends ScheduleSlot>(
  days: WeekDay[],
  lessons: Lesson<S>[],
): WeekDay[] {
  const moved = new Set(
    lessons
      .filter((l) => l.status && l.status.kind !== "away")
      .map((l) => l.date),
  );
  return days.map((d) =>
    moved.has(d.date) && d.off && d.off.kind !== "nonSchool"
      ? { ...d, off: null }
      : d,
  );
}

function extraLesson<S extends ScheduleSlot>(m: ExtraMeeting<S>): Lesson<S> {
  const start = minutesOf(m.startTime) ?? 0;
  return {
    key: `${m.slot.id}:${m.change.id}`,
    slot: m.slot,
    date: m.date,
    start,
    end: start + m.duration,
    status: { kind: m.kind, change: m.change },
  };
}

/** Lessons whose times overlap another lesson's on the same date (touching end to start is not a clash). */
function clashingOf<S extends ScheduleSlot>(
  lessons: Lesson<S>[],
): Set<Lesson<S>> {
  const clashing = new Set<Lesson<S>>();
  const held = lessons.filter((l) => l.status?.kind !== "away");
  held.forEach((a, i) => {
    for (const b of held.slice(i + 1)) {
      if (a.date === b.date && a.start < b.end && b.start < a.end) {
        clashing.add(a);
        clashing.add(b);
      }
    }
  });
  return clashing;
}

/** The cells, keyed by "date|HH:mm" of their row's start, each ordered by subject. */
function cellsOf<S extends ScheduleSlot>(
  lessons: Lesson<S>[],
  now: Date,
): Map<string, WeekCell<S>[]> {
  const today = isoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const clashing = clashingOf(lessons);
  const cells = new Map<string, WeekCell<S>[]>();
  for (const l of lessons) {
    const key = `${l.date}|${hhmmOf(l.start)}`;
    const running =
      l.status?.kind !== "away" &&
      l.date === today &&
      l.start <= nowMinutes &&
      nowMinutes < l.end;
    cells.set(key, [
      ...(cells.get(key) ?? []),
      {
        key: l.key,
        slot: l.slot,
        status: l.status,
        end: hhmmOf(l.end),
        now: running,
        clash: clashing.has(l),
      },
    ]);
  }
  for (const list of cells.values())
    list.sort((a, b) => a.slot.subjectName.localeCompare(b.slot.subjectName));
  return cells;
}

/** Saturday shows when a term meets on Saturdays or a slot uses it; Sunday never does. */
function showsSaturday(
  slots: ScheduleSlot[],
  calendar: CalendarInput,
): boolean {
  return (
    calendar.terms.some((t) => t.schoolWeekDays.includes(6)) ||
    slots.some((s) => (s.days ?? []).includes("sat"))
  );
}

/**
 * Monday to Friday, Saturday as above, and a Saturday or Sunday that a moved or added session of this week falls on
 * (SESSION_CHANGES_SPEC.md, section 7).
 */
function dayOffsets<S extends ScheduleSlot>(
  slots: S[],
  monday: string,
  calendar: CalendarInput,
  changes: SessionChange[],
): number[] {
  const { meetings } = slotChanges(
    slots,
    changes,
    monday,
    addDaysIso(monday, 6),
  );
  const moved = new Set(meetings.map((m) => m.date));
  const offsets = [0, 1, 2, 3, 4];
  if (showsSaturday(slots, calendar) || moved.has(addDaysIso(monday, 5)))
    offsets.push(5);
  if (moved.has(addDaysIso(monday, 6))) offsets.push(6);
  return offsets;
}

/** One line of the day view: a time row with that day's lessons, or a free stretch between them. */
export type DayItem<S extends ScheduleSlot> =
  | { kind: "lessons"; row: WeekRow; cells: WeekCell<S>[] }
  | { kind: "gap"; start: string; end: string };

/**
 * The day view of one date: only the rows that have lessons on that day, with "Free time" between them when no
 * lesson of that day is still running (the same rule as the week's gap rows, applied to one day).
 */
export function dayItems<S extends ScheduleSlot>(
  week: WeekSchedule<S>,
  date: string,
): DayItem<S>[] {
  const items: DayItem<S>[] = [];
  let busyUntil: number | null = null;
  for (const row of week.rows) {
    if (row.kind !== "lessons") continue;
    const cells = week.at(date, row.start);
    if (cells.length === 0) continue;
    const start = minutesOf(row.start) ?? 0;
    if (busyUntil !== null && start - busyUntil >= GAP_ROW_MINUTES)
      items.push({ kind: "gap", start: hhmmOf(busyUntil), end: row.start });
    const ends = cells.map((c) => minutesOf(c.end) ?? start);
    busyUntil = Math.max(busyUntil ?? start, ...ends);
    items.push({ kind: "lessons", row, cells });
  }
  return items;
}

/**
 * Build one week of a timetable. `slots` are the slots of the viewed class, teacher or student; `changes` the
 * session changes of their terms (SESSION_CHANGES_SPEC.md, section 7).
 */
export function buildWeek<S extends ScheduleSlot>(
  slots: S[],
  weekStart: string,
  calendar: CalendarInput,
  now: Date,
  changes: SessionChange[] = [],
): WeekSchedule<S> {
  const monday = mondayOfIso(weekStart);
  const days = weekDays(
    monday,
    dayOffsets(slots, monday, calendar, changes),
    calendar,
    isoDate(now),
  );
  const lessons = lessonsOf(slots, days, changes);
  const cells = cellsOf(lessons, now);
  const bounds = calendar.bounds;
  return {
    weekStart: monday,
    days: withMovedLessons(days, lessons),
    rows: rowsOf(lessons),
    at: (date, rowStart) => cells.get(`${date}|${rowStart}`) ?? [],
    clashes: [...cells.values()].flat().filter((c) => c.clash).length,
    lessonCount: lessons.filter((l) => l.status?.kind !== "away").length,
    showTermNames: new Set(lessons.map((l) => l.slot.termId)).size > 1,
    atStart: !bounds || monday <= mondayOfIso(bounds.start),
    atEnd:
      !bounds ||
      monday >= mondayOfIso(lastScheduleDate(calendar) ?? bounds.end),
  };
}
