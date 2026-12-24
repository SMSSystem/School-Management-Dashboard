// The dashboards' week (PUBLIC_HOLIDAYS_SPEC H4, PR D): the Schedule page's week grid, read-only, for the week the
// Schedule page opens on (this week, or the next teaching week in a break), with a link to the full page. Days off
// show as they do on the Schedule page. Phones get the day chips and the day list instead of the grid.
//
// Reads (free tier): no listener. A teacher's week is useWeekTimetable's cached read, the same key as the Schedule
// page's teacher view; a child's week is useClassTimetable's cached read of the active terms, the same one the parent
// Home's month calendar (useClassDays) already makes. Session changes come from the Schedule page's cached query
// (useScheduleChanges): postponed and cancelled lessons show muted, moved and added ones on their new dates.

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { isoDate } from "@/lib/nextClass";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { useMinuteClock } from "@/hooks/useMinuteClock";
import { useWeekTimetable } from "@/hooks/useWeekTimetable";
import { useClassTimetable } from "@/hooks/useClassTimetable";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { activeTerms } from "@/lib/scheduleDay";
import { classIdsOf, type ClassMembership } from "@/lib/studentClasses";
import {
  buildWeek,
  defaultWeek,
  termsCovering,
  type WeekCell,
  type WeekRow,
} from "@/lib/schedule/weekSchedule";
import { weekTermIds } from "@/lib/schedule/scheduleCalendar";
import LessonCard, { type CardSlot } from "./LessonCard";
import ScheduleDayChips from "./ScheduleDayChips";
import ScheduleDayList from "./ScheduleDayList";
import ScheduleWeekGrid from "./ScheduleWeekGrid";
import { useAuth } from "@/lib/AuthContext";
import CardErrorBoundary from "@/components/CardErrorBoundary";
import { SCHEDULE_TEXT, weekRangeLabel } from "./scheduleLabels";
import {
  childEmptyText,
  childTermOverride,
  datesWithClasses,
  emptyWeekMessage,
} from "./schedulePageView";
import { useScheduleCalendar } from "./useSchedulePage";
import { useScheduleChanges } from "./useScheduleChanges";

type DashboardWeekOf =
  | { by: "teacher"; id: string | undefined }
  | {
      by: "student";
      membership: ClassMembership | null;
      /** The parent's children: why no week shows when the chosen child has no class, or there is none. */
      child?: { name?: string; count: number; loading: boolean };
    };

type Props = {
  of: DashboardWeekOf;
  /** Where "Open Schedule" goes; null for no link. Defaults to the user's own Schedule. */
  link?: string | null;
};

/**
 * The slots of the shown week, from the cached reads: a teacher's for the terms covering the week; a child's for the
 * active terms (the month calendar's cache), or the covering terms when they differ (a break).
 */
function useDashboardSlots(of: DashboardWeekOf, termIds: string[]) {
  const { activeTerm, activeTimeBlocks } = useInstitutionAcademicCalendar();
  const activeIds = activeTerms(activeTimeBlocks, activeTerm).map((t) => t.id);
  const teacher = useWeekTimetable(
    of.by === "teacher" && of.id ? { by: "teacher", id: of.id } : null,
    termIds,
  );
  const child = useClassTimetable(
    of.by === "student" ? of.membership : null,
    childTermOverride(termIds, activeIds),
  );
  const source = of.by === "teacher" ? teacher : child;
  return {
    slots: source.slots as CardSlot[] | undefined,
    loading: source.loading,
    error: source.error,
  };
}

const hasClass = (m: ClassMembership | null) => classIdsOf(m).length > 0;

/** The calendar and the session changes the week lays on its slots: a child's classes, or a teacher's (any). */
function useDashboardCalendar(of: DashboardWeekOf) {
  const base = useScheduleCalendar();
  const sessions = useScheduleChanges(
    base.calendar,
    of.by === "student" ? classIdsOf(of.membership) : null,
  );
  return {
    calendar: sessions.calendar,
    changes: sessions.changes,
    loading: base.loading || sessions.loading,
  };
}

export default function DashboardWeek({
  of,
  link = "/dashboard/schedule",
}: Props) {
  const isPhone = useMediaQuery(MOBILE_QUERY);
  const now = useMinuteClock();
  const today = isoDate(now);
  const {
    calendar,
    changes,
    loading: calendarLoading,
  } = useDashboardCalendar(of);
  const weekStart = defaultWeek(today, calendar);
  const termIds = useMemo(
    () => weekTermIds(termsCovering(weekStart, calendar), weekStart, changes),
    [weekStart, calendar, changes],
  );
  const shown = useDashboardSlots(of, termIds);
  const week = useMemo(
    () => buildWeek(shown.slots ?? [], weekStart, calendar, now, changes),
    [shown.slots, weekStart, calendar, now, changes],
  );
  const [chosenDay, setChosenDay] = useState<string | null>(null);

  const lastDay = week.days[week.days.length - 1]?.date ?? weekStart;
  const rangeLabel = weekRangeLabel(weekStart, lastDay);
  const viewBy = of.by;

  const renderCard = (cell: WeekCell<CardSlot>, row: WeekRow) => (
    <LessonCard
      key={cell.key}
      cell={cell}
      start={row.start}
      rowEnd={row.end}
      viewBy={viewBy}
      showClash={viewBy === "teacher"}
      showTermName={week.showTermNames}
    />
  );

  let main;
  if (calendarLoading || shown.loading) {
    main = (
      <div
        role="status"
        aria-label={SCHEDULE_TEXT.loading}
        className="h-48 animate-pulse rounded-md bg-gray-100 motion-reduce:animate-none dark:bg-gray-700"
      />
    );
  } else if (of.by === "student" && of.child && !hasClass(of.membership)) {
    main = (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {childEmptyText({
          childrenLoading: of.child.loading,
          childCount: of.child.count,
          childName: of.child.name,
        })}
      </p>
    );
  } else if (shown.error) {
    main = (
      <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {SCHEDULE_TEXT.loadError}
      </p>
    );
  } else if (isPhone) {
    const day =
      week.days.find((d) => d.date === chosenDay) ??
      week.days.find((d) => d.today) ??
      week.days[0];
    main = day ? (
      <>
        <ScheduleDayChips
          days={week.days}
          selected={day.date}
          withClasses={datesWithClasses(week)}
          mode={calendar.mode}
          onSelect={setChosenDay}
        />
        <ScheduleDayList
          week={week}
          day={day}
          mode={calendar.mode}
          renderCard={renderCard}
        />
      </>
    ) : null;
  } else if (week.lessonCount === 0) {
    main = (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {emptyWeekMessage(week, calendar.mode)}
      </p>
    );
  } else {
    main = (
      <ScheduleWeekGrid
        week={week}
        mode={calendar.mode}
        caption={`${SCHEDULE_TEXT.heading}, week of ${rangeLabel}`}
        renderCard={renderCard}
      />
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-gray-600 dark:text-gray-300">
          {SCHEDULE_TEXT.weekOf(rangeLabel)}
        </p>
        {link && (
          <Link
            to={link}
            className="inline-flex min-h-11 items-center font-medium text-sky-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-sky-400"
          >
            {SCHEDULE_TEXT.openSchedule}
          </Link>
        )}
      </div>
      {main}
    </div>
  );
}

/** The teacher Homes' full-width "Schedule" card: the signed-in teacher's own week. */
export function MyWeekCard() {
  const { user } = useAuth();
  return (
    <div className="col-span-12">
      <div className="bg-white dark:bg-gray-800 p-4 rounded-md h-[stretch] min-h-min">
        <h1 className="text-xl font-semibold">{SCHEDULE_TEXT.heading}</h1>
        <CardErrorBoundary>
          <DashboardWeek of={{ by: "teacher", id: user?.uid }} />
        </CardErrorBoundary>
      </div>
    </div>
  );
}
