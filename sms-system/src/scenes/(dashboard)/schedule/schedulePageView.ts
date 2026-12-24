// The Schedule page's decisions that are not layout, kept pure so they are tested without React: the view's title,
// which empty state (if any) replaces the timetable, the note at the edge of the bounds, and the days with classes.

import type { Role } from "@/lib/firebase";
import type { ScheduleChoices } from "@/lib/schedule/scheduleChoices";
import {
  lastScheduleDate,
  type CalendarInput,
  type CalendarMode,
  type DateRange,
  type ScheduleOf,
  type ScheduleSlot,
  type WeekSchedule,
} from "@/lib/schedule/weekSchedule";
import {
  SCHEDULE_TEXT,
  dayOffLabel,
  edgeNote,
  nothingActiveLabel,
} from "./scheduleLabels";

/** The view's own title: the class, the teacher, "Your timetable" or "Jordan's timetable". */
export function viewTitle(
  of: ScheduleOf | null,
  choices: ScheduleChoices,
  role: Role | null | undefined,
  childName: string | undefined,
): string | undefined {
  if (of?.by === "class")
    return choices.classes.find((c) => c.id === of.id)?.name;
  if (of?.by === "teacher")
    return choices.teachers.find((t) => t.id === of.id)?.name;
  if (role === "parent")
    return SCHEDULE_TEXT.childTimetable(childName ?? "Your child");
  if (role === "student") return SCHEDULE_TEXT.yourTimetable;
  return undefined;
}

export type EmptyInput = {
  role: Role | null | undefined;
  of: ScheduleOf | null;
  childrenLoading: boolean;
  childCount: number;
  childName: string | undefined;
  bounds: DateRange | null;
  mode: CalendarMode;
  loading: boolean;
  /** The class and teacher lists the role uses are still loading (admin, spectator, senior teacher). */
  peopleLoading?: boolean;
  error: boolean;
};

export type EmptyState = { text: string; tone: "muted" | "error" };

const muted = (text: string): EmptyState => ({ text, tone: "muted" });

/** Why a parent sees no week: the children are loading, there are none, or the chosen child has no class. */
export function childEmptyText(
  input: Pick<EmptyInput, "childrenLoading" | "childCount" | "childName">,
): string {
  if (input.childrenLoading) return SCHEDULE_TEXT.loading;
  if (input.childCount === 0) return SCHEDULE_TEXT.noChildren;
  return SCHEDULE_TEXT.childNoClass(input.childName ?? "Your child");
}

function parentEmpty(input: EmptyInput): EmptyState {
  return muted(childEmptyText(input));
}

/**
 * The term ids a child's week reads, as useClassTimetable's override: undefined while they are the active terms (so the
 * read shares the month calendar's cache), else the terms covering the shown week (a break, when no term is active and
 * the week shown is next term's first).
 */
export function childTermOverride(
  covering: string[],
  active: string[],
): string[] | undefined {
  const a = [...new Set(covering)].sort();
  const b = [...new Set(active)].sort();
  return a.join(",") === b.join(",") ? undefined : a;
}

/** What replaces the timetable, in order of precedence; null when the week can be drawn. */
export function emptyState(input: EmptyInput): EmptyState | null {
  if (input.role === "super_admin")
    return muted(SCHEDULE_TEXT.chooseInstitution);
  if (input.role === "student" && !input.of)
    return muted(SCHEDULE_TEXT.noClassStudent);
  if (input.role === "parent" && !input.of) return parentEmpty(input);
  if (!input.bounds)
    return muted(
      input.loading ? SCHEDULE_TEXT.loading : nothingActiveLabel(input.mode),
    );
  if (!input.of)
    return muted(
      input.peopleLoading ? SCHEDULE_TEXT.loading : SCHEDULE_TEXT.nothingToShow,
    );
  if (input.error) return { text: SCHEDULE_TEXT.loadError, tone: "error" };
  if (input.loading) return muted(SCHEDULE_TEXT.loading);
  return null;
}

/** The note beside a disabled arrow, at the first or last week inside the bounds (D14). */
export function edgeNoteFor<S extends ScheduleSlot>(
  week: WeekSchedule<S>,
  bounds: DateRange | null,
): string | null {
  if (!bounds) return null;
  if (week.atStart) return edgeNote("before", bounds.start);
  if (week.atEnd) return edgeNote("after", bounds.end);
  return null;
}

/** The edge note for the page's calendar: the last week is the bounds' end, or a later moved session's week. */
export function scheduleEdgeNote<S extends ScheduleSlot>(
  week: WeekSchedule<S>,
  calendar: CalendarInput,
): string | null {
  const end = lastScheduleDate(calendar);
  return edgeNoteFor(
    week,
    calendar.bounds && end ? { ...calendar.bounds, end } : null,
  );
}

/** The dates of the week with at least one lesson that takes place (their day chips get a dot). */
export function datesWithClasses<S extends ScheduleSlot>(
  week: WeekSchedule<S>,
): Set<string> {
  return new Set(
    week.days
      .filter((d) =>
        week.rows.some(
          (r) =>
            r.kind === "lessons" &&
            week.at(d.date, r.start).some((c) => c.status?.kind !== "away"),
        ),
      )
      .map((d) => d.date),
  );
}

/**
 * The message for a week with no lessons: when every shown day is off, the reasons (a break or holidays, in order,
 * each once), so the Week view names a break as the Day view does; otherwise "Nothing is scheduled this week."
 */
export function emptyWeekMessage<S extends ScheduleSlot>(
  week: WeekSchedule<S>,
  mode: CalendarMode,
): string {
  const offs = week.days.map((d) => d.off);
  if (offs.length === 0 || offs.some((o) => o === null))
    return SCHEDULE_TEXT.nothingThisWeek;
  const reasons = [...new Set(offs.map((o) => dayOffLabel(o!, mode)))].join(
    ", ",
  );
  return `No school this week: ${reasons}.`;
}
