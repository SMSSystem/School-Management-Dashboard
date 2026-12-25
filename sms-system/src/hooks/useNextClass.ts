import { useMemo } from "react";
import { useMinuteClock } from "@/hooks/useMinuteClock";
import { useOwnClasses } from "@/hooks/useOwnClasses";
import { useClassTimetable } from "@/hooks/useClassTimetable";
import { useHomeSessionChanges } from "@/hooks/useHomeSessionChanges";
import { isoDate, upcomingClasses, type UpcomingClass } from "@/lib/nextClass";

const HORIZON_DAYS = 14;

// The signed-in student's next few classes, for the dashboard card. The class's
// timetable comes from useClassTimetable (one cached read, no live listener);
// occurrences are computed client-side, with the class's session changes
// (useHomeSessionChanges): a postponed or cancelled lesson drops out, a moved or
// added one shows on its new date.
export function useNextClass(limit = 4): {
  classes: UpcomingClass[];
  loading: boolean;
  error: boolean;
} {
  const own = useOwnClasses();
  const { slots, termRanges, nonSchoolRanges, loading, error } =
    useClassTimetable(own);

  // Re-evaluate "next" as time passes (a class ends, the next one starts).
  const now = useMinuteClock();
  const start = isoDate(now);
  const end = isoDate(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + HORIZON_DAYS),
  );
  const window = useMemo(() => ({ start, end }), [start, end]);
  const { changes } = useHomeSessionChanges(own, slots, termRanges, window);

  const classes = useMemo(
    () =>
      slots
        ? upcomingClasses(
            slots,
            termRanges,
            nonSchoolRanges,
            now,
            limit,
            HORIZON_DAYS,
            changes,
          )
        : [],
    [slots, termRanges, nonSchoolRanges, now, limit, changes],
  );

  return { classes, loading, error };
}
