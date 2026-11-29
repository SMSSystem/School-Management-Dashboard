import { useEffect, useState } from "react";
import { getDocs, limit, orderBy, query, where } from "firebase/firestore";
import type { LessonPlanDocument } from "@/lib/firebase";
import { institutionCollection } from "@/lib/paths";
import { useAuth } from "@/lib/AuthContext";
import { LESSON_PLANS_PAGE, type LessonPlan } from "@/hooks/useLessonPlans";

// One term's or time block's lesson plans, for the admin's outdated check (LESSON_PLANS_FEATURE_SPEC.md section 6.4):
// read once (no listener), newest first, LESSON_PLANS_PAGE at a time, with the termId + firstLessonDate index. Opening
// a term costs at most that many reads; `reload` reads again after confirming.
export function useTermPlans(termId: string, pages: number) {
  const { institutionId } = useAuth();
  const [plans, setPlans] = useState<LessonPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const max = LESSON_PLANS_PAGE * Math.max(1, pages);

  useEffect(() => {
    if (!termId || !institutionId || institutionId === "*") {
      setPlans([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    getDocs(
      query(
        institutionCollection(institutionId, "lessonPlans"),
        where("termId", "==", termId),
        orderBy("firstLessonDate", "desc"),
        limit(max),
      ),
    )
      .then((snap) => {
        if (cancelled) return;
        setPlans(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as LessonPlanDocument),
          })),
        );
      })
      .catch(() => !cancelled && setFailed(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [institutionId, termId, max, attempt]);

  return {
    plans,
    loading,
    failed,
    capped: plans.length >= max,
    reload: () => setAttempt((n) => n + 1),
  };
}
