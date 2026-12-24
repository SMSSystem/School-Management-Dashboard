import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { fetchScopeDays } from "@/lib/nonSchoolDaysSave";
import {
  addsDays,
  daysOffOutside,
  inRange,
  type DateRange,
} from "@/lib/blockDates";
import type { ActiveTimeBlock } from "@/hooks/useInstitutionAcademicCalendar";
import { useBlockHolidayReview } from "./useHolidayReview";

/**
 * The days off Edit dates shows for a block's new range (SESSION_CHANGES_SPEC.md 6.1), from the block's stored days
 * off (the Days off list's query, so no extra read when it was opened):
 * - `added`: the public holidays of the days a longer range adds. The block's own dates were reviewed when it was made,
 *   and a date already stored (kept from an earlier shrink, or turned off) is not offered again. A holiday the admin
 *   adds in the list is always kept;
 * - `outside`: the stored days off a shorter range leaves outside, split into deletable and kept.
 */
export function useBlockDatesDays(
  institutionId: string,
  block: ActiveTimeBlock,
  range: DateRange,
) {
  const daysQuery = useQuery({
    queryKey: ["nonSchoolDays", institutionId, "all", block.year.id],
    queryFn: () => fetchScopeDays(institutionId, block.year.id),
    staleTime: REFERENCE_STALE_MS,
  });
  const days = useMemo(() => daysQuery.data ?? [], [daysQuery.data]);
  const { review, ready } = useBlockHolidayReview(
    range.startDate,
    range.endDate,
  );
  const covered = {
    startDate: block.year.startDate,
    endDate: block.year.endDate,
  };
  const grows = addsDays(covered, range);
  const storedDates = new Set(days.map((d) => d.date ?? d.startDate));
  const added = grows
    ? review.holidays.filter(
        (h) =>
          // A holiday the admin adds here (no rule key) stays, whatever its date.
          !h.key ||
          (!inRange(h.isoDate, covered) && !storedDates.has(h.isoDate)),
      )
    : [];
  // An unfinished date leaves nothing outside yet.
  const complete = !!range.startDate && !!range.endDate;
  return {
    loading: daysQuery.isLoading,
    added,
    addedReview: { ...review, holidays: added },
    ready,
    outside: daysOffOutside(complete ? days : [], range),
  };
}
