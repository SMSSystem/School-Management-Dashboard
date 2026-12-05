import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import {
  fetchAwaitingSignInCounts,
  fetchPasswordRequestsCount,
  fetchPendingRegistrationsCount,
  fetchRoleCount,
  fetchStudentGenderCounts,
} from "@/lib/dashboardCounts";
import {
  dashboardCountsKey,
  type DashboardCountKind,
} from "@/lib/dashboardCountsLogic";
import { COUNT_STALE_MS } from "@/lib/queryPolicies";

// Counts need not be live: five minutes of staleness (and a refetch on mount
// after that, or right after a user is saved/deleted — FormModal and
// deleteUserExecutor invalidate the `dashboardCounts` root) is plenty for a
// head-count card, and keeps a dashboard visit to a handful of reads.

function useEnabledInstitution(): string | null {
  const { institutionId } = useAuth();
  return DATA_MODE === "live" && institutionId && institutionId !== "*"
    ? institutionId
    : null;
}

export function useRoleCount(kind: DashboardCountKind) {
  const institutionId = useEnabledInstitution();
  return useQuery({
    queryKey: dashboardCountsKey(institutionId ?? "", kind),
    queryFn: () => fetchRoleCount(institutionId as string, kind),
    enabled: !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}

export function useStudentGenderCounts() {
  const institutionId = useEnabledInstitution();
  return useQuery({
    queryKey: dashboardCountsKey(institutionId ?? "", "studentGender"),
    queryFn: () => fetchStudentGenderCounts(institutionId as string),
    enabled: !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}

export function useAwaitingSignInCounts() {
  const institutionId = useEnabledInstitution();
  return useQuery({
    queryKey: dashboardCountsKey(institutionId ?? "", "awaitingSignIn"),
    queryFn: () => fetchAwaitingSignInCounts(institutionId as string),
    enabled: !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}

export function usePendingRegistrationsCount() {
  const institutionId = useEnabledInstitution();
  return useQuery({
    queryKey: dashboardCountsKey(institutionId ?? "", "pendingRegistrations"),
    queryFn: () => fetchPendingRegistrationsCount(institutionId as string),
    enabled: !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}

/** Waiting password requests. The home page shows the card only while the school's switch is open, so closed schools
 *  read nothing. */
export function usePasswordRequestsCount() {
  const institutionId = useEnabledInstitution();
  return useQuery({
    queryKey: dashboardCountsKey(institutionId ?? "", "passwordRequests"),
    queryFn: () => fetchPasswordRequestsCount(institutionId as string),
    enabled: !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}
