import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { fetchNonSchoolDays } from '@/hooks/useInstitutionAcademicCalendar';
import { REFERENCE_STALE_MS } from '@/lib/queryPolicies';
import type { NonSchoolDayDocument } from '@/lib/firebase';

const NONE: (NonSchoolDayDocument & { id: string })[] = [];

/**
 * The active days off of the year (or time block) a term belongs to, for the Attendance Summary Register, which can
 * show past terms (PUBLIC_HOLIDAYS_SPEC.md 8, V-5). Same query and key as the calendar hook's academic mode, so the
 * active year costs no extra read; a past year is one small read, kept like other reference data. A term saved
 * without an `academicYearId` (older Terms form) has none, so nothing is hidden for it. `failed` is true when the
 * read failed (the app's query error message has already told the user), so the page shows no counts that would
 * wrongly include registers on a day off.
 */
export function useTermDaysOff(academicYearId: string | undefined): {
  days: (NonSchoolDayDocument & { id: string })[];
  loading: boolean;
  failed: boolean;
} {
  const { institutionId } = useAuth();
  const enabled = !!institutionId && !!academicYearId;
  const q = useQuery({
    queryKey: ['nonSchoolDays', institutionId ?? '', academicYearId ?? ''],
    queryFn: () => fetchNonSchoolDays(institutionId as string, academicYearId as string),
    staleTime: REFERENCE_STALE_MS,
    enabled,
  });
  return { days: q.data ?? NONE, loading: enabled && q.isPending, failed: enabled && q.isError };
}
