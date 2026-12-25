import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useSubjectEnds } from "@/lib/sessionChangesQuery";
import { useLessonPlanTemplate } from "@/hooks/useLessonPlanTemplate";
import {
  outdatedReasons,
  recentlyEndedTermIds,
  schoolYearStart,
  type OutdatedFacts,
  type OutdatedReason,
  type OutdatedTerm,
} from "@/lib/lessonPlanOutdated";
import { todayIso } from "@/lib/isoDate";

// The "possibly outdated" check for the pages (LESSON_PLANS_FEATURE_SPEC.md section 6.2), from the school's terms and
// template, both cached reference reads already used elsewhere; nothing is written. In custom mode it also reads the
// subject ends of blocks that ended in the last 120 days (SC-D3; nothing when none did), so a run-past subject's plans
// aren't "term ended" until its last session. Returns a function giving a plan's reasons, empty when it is current.
export function useLessonPlanOutdated(): (
  plan: OutdatedFacts,
) => OutdatedReason[] {
  const { institutionId, institution } = useAuth();
  const { data: terms } = useInstitutionTerms();
  const { template } = useLessonPlanTemplate();
  const recentlyEnded = useMemo(
    () =>
      recentlyEndedTermIds(
        (terms ?? []) as OutdatedTerm[],
        todayIso(new Date()),
      ),
    [terms],
  );
  const { data: subjectEnds } = useSubjectEnds(
    institutionId,
    recentlyEnded,
    institution?.calendarMode === "custom",
  );
  return useMemo(() => {
    const list = (terms ?? []) as OutdatedTerm[];
    const byId = new Map(list.map((t) => [t.id, t]));
    const now = Date.now();
    const today = todayIso(new Date(now));
    const yearStart = schoolYearStart(list, today, now);
    return (plan: OutdatedFacts) =>
      outdatedReasons(plan, {
        term: byId.get(plan.termId),
        templateVersion: template.version,
        templateUpdatedAt: template.updatedAtMs,
        today,
        now,
        yearStart,
        subjectEnds,
      });
  }, [terms, template.version, template.updatedAtMs, subjectEnds]);
}
