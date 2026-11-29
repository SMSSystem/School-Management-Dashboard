import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { institutionDoc } from "@/lib/paths";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import {
  DEFAULT_TEMPLATE,
  mergeTemplate,
  type PlanTemplate,
} from "@/lib/lessonPlanTemplate";

// The school's lesson plan template (LESSON_PLANS_FEATURE_SPEC.md section 6.1): one document read, kept 10 minutes,
// shared by the list, the detail page and the editor. A school with none, or a read that fails, uses the built-in
// template, so a page never waits on it to show a plan.

const LESSON_PLAN_TEMPLATE_ROOT = "lessonPlanTemplate";

export const lessonPlanTemplateKey = (institutionId: string) => [
  LESSON_PLAN_TEMPLATE_ROOT,
  institutionId,
];

export function useLessonPlanTemplate(): {
  template: PlanTemplate;
  loading: boolean;
} {
  const { institutionId } = useAuth();
  const enabled =
    DATA_MODE === "live" && !!institutionId && institutionId !== "*";
  const { data, isLoading } = useQuery({
    queryKey: lessonPlanTemplateKey(institutionId ?? ""),
    queryFn: async () => {
      const snap = await getDoc(
        institutionDoc(
          institutionId as string,
          "lessonPlanSettings",
          "template",
        ),
      );
      return mergeTemplate(snap.exists() ? snap.data() : undefined);
    },
    enabled,
    staleTime: REFERENCE_STALE_MS,
  });
  return {
    template: data ?? DEFAULT_TEMPLATE,
    loading: enabled && isLoading,
  };
}
