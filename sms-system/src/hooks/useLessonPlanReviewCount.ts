import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCountFromServer, query } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionCollection } from "@/lib/paths";
import { COUNT_STALE_MS } from "@/lib/queryPolicies";
import { reviewFilters, type PlanQueryWho } from "@/lib/lessonPlanQueries";

// How many lesson plans wait for this person's review (LESSON_PLANS_FEATURE_SPEC.md O6), for the sidebar badge, the To
// review tab and the Home quick action. One aggregation query (billed one read per 1,000 plans), with the same filters
// as the To review list (lib/lessonPlanQueries.ts), kept five minutes and refreshed after a review. Not persisted
// across reloads (queryPersistence keeps only its listed roots).

const LESSON_PLAN_REVIEW_COUNT_ROOT = "lessonPlanReviewCount";

async function countWaiting(institutionId: string, who: PlanQueryWho) {
  const col = institutionCollection(institutionId, "lessonPlans");
  const [filters] = reviewFilters(who);
  const snap = await getCountFromServer(query(col, ...filters));
  return snap.data().count;
}

/** The count, or 0 for anyone who reviews nothing (including a senior teacher with no department). */
export function useLessonPlanReviewCount(): number {
  const { institutionId, role, user, departmentId } = useAuth();
  const who: PlanQueryWho = { role, uid: user?.uid ?? "", departmentId };
  const enabled =
    DATA_MODE === "live" &&
    !!institutionId &&
    institutionId !== "*" &&
    reviewFilters(who).length > 0;
  const { data } = useQuery({
    queryKey: [
      LESSON_PLAN_REVIEW_COUNT_ROOT,
      institutionId,
      role,
      departmentId,
    ],
    queryFn: () => countWaiting(institutionId as string, who),
    enabled,
    staleTime: COUNT_STALE_MS,
  });
  return enabled ? (data ?? 0) : 0;
}

/** Refreshes the count after a review or a submission changes it. */
export function useRefreshLessonPlanReviewCount(): () => void {
  const client = useQueryClient();
  return () =>
    void client.invalidateQueries({
      queryKey: [LESSON_PLAN_REVIEW_COUNT_ROOT],
    });
}
