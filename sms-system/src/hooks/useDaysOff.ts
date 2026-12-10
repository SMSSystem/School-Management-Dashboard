import { useMemo } from "react";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { activeDaysOff, type NonSchoolRange } from "@/lib/nonSchoolDays";

// The school's active days off as ranges, for the month calendar (PUBLIC_HOLIDAYS_SPEC.md 8, PR C1): the active
// year's in academic mode, every active time block's in custom mode. Read from the calendar hook's cached query, which
// every dashboard already mounts, so this adds no read.
export function useDaysOff(): NonSchoolRange[] {
  const { nonSchoolDays, nonSchoolDaysByTermId } = useInstitutionAcademicCalendar();
  return useMemo(
    () => activeDaysOff(nonSchoolDays, nonSchoolDaysByTermId),
    [nonSchoolDays, nonSchoolDaysByTermId],
  );
}
