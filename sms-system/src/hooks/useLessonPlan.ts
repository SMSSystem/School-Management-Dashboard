import { useCallback, useEffect, useState } from "react";
import { getDoc } from "firebase/firestore";
import type {
  LessonPlanBodyDocument,
  LessonPlanDocument,
} from "@/lib/firebase";
import { institutionDoc, institutionSubdoc } from "@/lib/paths";
import { useAuth } from "@/lib/AuthContext";
import type { LessonPlan } from "./useLessonPlans";

// One lesson plan and its sections (LESSON_PLANS_FEATURE_SPEC.md section 10): two reads when it is opened, never a
// listener, since the body can be tens of KB and changes only when someone saves. `reload` reads them again.
export function useLessonPlan(planId: string | undefined): {
  plan: LessonPlan | null;
  body: LessonPlanBodyDocument | null;
  loading: boolean;
  /** "missing" when the plan doesn't exist or this person may not read it (the rules give the same answer for both). */
  error: "missing" | "failed" | null;
  reload: () => void;
} {
  const { institutionId } = useAuth();
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const [body, setBody] = useState<LessonPlanBodyDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"missing" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!planId || !institutionId || institutionId === "*") {
      setLoading(false);
      setError("missing");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      getDoc(institutionDoc(institutionId, "lessonPlans", planId)),
      getDoc(
        institutionSubdoc(
          institutionId,
          "lessonPlans",
          planId,
          "body",
          "current",
        ),
      ),
    ])
      .then(([planSnap, bodySnap]) => {
        if (cancelled) return;
        if (!planSnap.exists()) {
          setError("missing");
          setPlan(null);
        } else {
          setPlan({
            id: planSnap.id,
            ...(planSnap.data() as LessonPlanDocument),
          });
          setBody(
            bodySnap.exists()
              ? (bodySnap.data() as LessonPlanBodyDocument)
              : null,
          );
        }
        setLoading(false);
      })
      .catch((err: { code?: string }) => {
        if (cancelled) return;
        setError(err?.code === "permission-denied" ? "missing" : "failed");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [planId, institutionId, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { plan, body, loading, error, reload };
}
