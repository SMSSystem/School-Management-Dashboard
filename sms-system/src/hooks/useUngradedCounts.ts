import { useQueries, useQueryClient } from "@tanstack/react-query";
import { getCountFromServer, query, where } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionSubcollection } from "@/lib/paths";
import { COUNT_STALE_MS } from "@/lib/queryPolicies";
import { UNGRADED_STATUSES } from "@/lib/ungradedReminder";

// How many submissions of each assignment wait for a grade (SUBMISSION_FILES_SPEC.md S28, section 8.1), for the
// Assignments list's badges and its "Has ungraded work" filter. One count() per assignment (billed one read per
// 1,000 matches), kept five minutes and refreshed after a grade or a Return. The caller passes only assignments whose
// term is in its last 14 days, so nothing is read at any other time. Not persisted across reloads (queryPersistence
// keeps only its listed roots). A group assignment (GROUP_WORK_SPEC.md GW22, PR W2a) also counts its groups' work, one
// count() more, each group's submission once however many members it has.

const UNGRADED_COUNT_ROOT = "ungradedCount";
/** The admins' school-wide count per term on Home (useHomeUngraded, PR E4b). */
export const UNGRADED_SCHOOL_COUNT_ROOT = "ungradedSchoolCount";

async function countIn(
  institutionId: string,
  assignmentId: string,
  name: "submissions" | "groupSubmissions",
): Promise<number> {
  const col = institutionSubcollection(
    institutionId,
    "assignments",
    assignmentId,
    name,
  );
  const snap = await getCountFromServer(
    query(col, where("status", "in", [...UNGRADED_STATUSES])),
  );
  return snap.data().count;
}

async function countUngraded(
  institutionId: string,
  assignmentId: string,
  group: boolean,
): Promise<number> {
  const counts = await Promise.all([
    countIn(institutionId, assignmentId, "submissions"),
    group ? countIn(institutionId, assignmentId, "groupSubmissions") : 0,
  ]);
  return counts[0] + counts[1];
}

/** Each listed assignment's ungraded count, or undefined while it loads. groupIds are the group assignments among them. */
export function useUngradedCounts(
  assignmentIds: string[],
  groupIds: readonly string[] = [],
): Record<string, number | undefined> {
  const { institutionId } = useAuth();
  const enabled =
    DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const results = useQueries({
    queries: assignmentIds.map((id) => ({
      queryKey: [UNGRADED_COUNT_ROOT, institutionId, id, groupIds.includes(id)],
      queryFn: () =>
        countUngraded(institutionId as string, id, groupIds.includes(id)),
      enabled,
      staleTime: COUNT_STALE_MS,
    })),
  });
  const counts: Record<string, number | undefined> = {};
  assignmentIds.forEach((id, i) => {
    counts[id] = enabled ? results[i]?.data : undefined;
  });
  return counts;
}

/** Refreshes the counts, the list's and Home's, after a grade or a Return changes them. */
export function useRefreshUngradedCounts(): () => void {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: [UNGRADED_COUNT_ROOT] });
    void client.invalidateQueries({ queryKey: [UNGRADED_SCHOOL_COUNT_ROOT] });
  };
}
