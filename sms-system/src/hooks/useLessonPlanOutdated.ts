import { useMemo } from "react";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useLessonPlanTemplate } from "@/hooks/useLessonPlanTemplate";
import { toISO } from "@/lib/academicCalendarLogic";
import {
  outdatedReasons,
  schoolYearStart,
  type OutdatedFacts,
  type OutdatedReason,
  type OutdatedTerm,
} from "@/lib/lessonPlanOutdated";

// The "possibly outdated" check for the pages (LESSON_PLANS_FEATURE_SPEC.md section 6.2), from the school's terms and
// template, both cached reference reads already used elsewhere; nothing is written. Returns a function giving a plan's
// reasons, empty when it is current.
export function useLessonPlanOutdated(): (
  plan: OutdatedFacts,
) => OutdatedReason[] {
  const { data: terms } = useInstitutionTerms();
  const { template } = useLessonPlanTemplate();
  return useMemo(() => {
    const list = (terms ?? []) as OutdatedTerm[];
    const byId = new Map(list.map((t) => [t.id, t]));
    const now = Date.now();
    const today = toISO(new Date(now));
    const yearStart = schoolYearStart(list, today, now);
    return (plan: OutdatedFacts) =>
      outdatedReasons(plan, {
        term: byId.get(plan.termId),
        templateVersion: template.version,
        templateUpdatedAt: template.updatedAtMs,
        today,
        now,
        yearStart,
      });
  }, [terms, template.version, template.updatedAtMs]);
}
