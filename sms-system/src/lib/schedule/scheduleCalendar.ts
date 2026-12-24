// Turns useInstitutionAcademicCalendar's output into the Schedule page's CalendarInput (lib/schedule/weekSchedule.ts).
// Pure, so both calendar modes are tested without React.
//
// Academic mode: the active year's terms, all sharing that year's school days and non-school days.
// Custom mode: each active time block is a term with ITS OWN year's school days and non-school days (blocks can run at
// the same time and differ, decision D16). Only what the calendar hook loads is used, which is why the page is
// bounded to these dates (D14).

import { isIsoDateString } from "@/lib/isoDate";
import {
  nonSchoolRangeOf,
  type NonSchoolDayLike,
  type NonSchoolRange,
} from "@/lib/nonSchoolDays";
import { addDaysIso } from "@/lib/isoDate";
import type { SessionChange } from "@/lib/sessions/types";
import { latestMovedDate } from "@/lib/sessions/slotChanges";
import type { CalendarInput, ScheduleTerm } from "./weekSchedule";

type TermLike = {
  id: string;
  name?: string;
  startDate: string;
  endDate: string;
};
type YearLike = { schoolWeekDays?: number[] };
export type CalendarSource = {
  isCustomMode: boolean;
  /** Academic mode: the active year (its school days), or null when none is active. */
  activeYear: YearLike | null;
  /** Academic mode: the active year's terms. */
  terms: TermLike[];
  /** Academic mode: the active year's non-school days. */
  nonSchoolDays: NonSchoolDayLike[];
  /** Custom mode: the active time blocks, each with its year. */
  activeTimeBlocks: { year: YearLike; term: TermLike }[];
  /** Custom mode: each block's non-school days, by the block's term id. */
  nonSchoolDaysByTermId: Record<string, NonSchoolDayLike[]>;
};

/** The default school week when a year has none recorded: Monday to Friday. */
const MON_TO_FRI = [1, 2, 3, 4, 5];

function termOf(
  term: TermLike,
  year: YearLike | null,
  nonSchool: NonSchoolDayLike[],
): ScheduleTerm {
  return {
    id: term.id,
    name: term.name ?? "",
    start: term.startDate,
    end: term.endDate,
    schoolWeekDays: year?.schoolWeekDays?.length
      ? year.schoolWeekDays
      : MON_TO_FRI,
    nonSchool: nonSchool
      .map(nonSchoolRangeOf)
      .filter((r): r is NonSchoolRange => r !== null),
  };
}

export function calendarInputFrom(source: CalendarSource): CalendarInput {
  const terms = source.isCustomMode
    ? source.activeTimeBlocks.map((b) =>
        termOf(b.term, b.year, source.nonSchoolDaysByTermId[b.term.id] ?? []),
      )
    : source.activeYear
      ? source.terms.map((t) =>
          termOf(t, source.activeYear, source.nonSchoolDays),
        )
      : [];
  const valid = terms.filter(
    (t) =>
      isIsoDateString(t.start) && isIsoDateString(t.end) && t.start <= t.end,
  );
  const bounds = valid.length
    ? {
        start: valid.reduce(
          (min, t) => (t.start < min ? t.start : min),
          valid[0].start,
        ),
        end: valid.reduce(
          (max, t) => (t.end > max ? t.end : max),
          valid[0].end,
        ),
      }
    : null;
  return {
    mode: source.isCustomMode ? "custom" : "academic",
    terms: valid,
    bounds,
  };
}

/**
 * The calendar with `movedUntil` set from the session changes of the classes shown (SESSION_CHANGES_SPEC.md, section
 * 7), so the week arrows reach a session moved or added past the last block's end. Unchanged when there is none.
 */
export function withMovedSessions(
  calendar: CalendarInput,
  changes: SessionChange[],
): CalendarInput {
  const latest = latestMovedDate(changes);
  if (!calendar.bounds || !latest || latest <= calendar.bounds.end)
    return calendar;
  return { ...calendar, movedUntil: latest };
}

/**
 * The terms a week's slots are read for: the terms covering the week, and the terms of sessions moved or added into
 * it (a week past its block's end has no covering term).
 */
export function weekTermIds(
  covering: string[],
  monday: string,
  changes: SessionChange[],
): string[] {
  const sunday = addDaysIso(monday, 6);
  const moved = changes
    .filter(
      (c) =>
        (c.kind === "postponed" || c.kind === "added") &&
        !!c.newDate &&
        c.newDate >= monday &&
        c.newDate <= sunday,
    )
    .map((c) => c.termId);
  return [...new Set([...covering, ...moved])];
}
