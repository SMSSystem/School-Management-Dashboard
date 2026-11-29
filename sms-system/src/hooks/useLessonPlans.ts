import { useEffect, useState } from "react";
import {
  limit,
  orderBy,
  query,
  where,
  type Query,
  type Unsubscribe,
} from "firebase/firestore";
import type { LessonPlanDocument } from "@/lib/firebase";
import { institutionCollection } from "@/lib/paths";
import { subscribeSnapshot } from "@/lib/sharedSnapshot";
import { useAuth } from "@/lib/AuthContext";
import { USE_MOCK } from "@/lib/data";
import { hasAdminView } from "@/lib/roleCapabilities";

export type LessonPlan = LessonPlanDocument & { id: string };

/** How many plans one listener reads at first, and how many more each "Load more" adds (free-tier guard). */
export const LESSON_PLANS_PAGE = 100;

const CLIENT_ERROR = "Could not load lesson plans. Please try again.";

const byDateDesc = (a: LessonPlan, b: LessonPlan) =>
  b.firstLessonDate.localeCompare(a.firstLessonDate) ||
  a.title.localeCompare(b.title);

// Subscribes to several queries and emits their merged, de-duplicated union, newest lesson first. Each role's read rule
// admits only a query whose filters prove every plan is readable, so each role gets its own query shapes.
function subscribeMerged(
  queries: Query[],
  max: number,
  emit: (plans: LessonPlan[], capped: boolean) => void,
  fail: () => void,
): Unsubscribe {
  const results = queries.map(() => new Map<string, LessonPlan>());
  const ready = queries.map(() => false);
  const unsubs = queries.map((q, i) =>
    subscribeSnapshot(
      `lessonPlans:${i}:${max}`,
      q,
      (snap) => {
        results[i] = new Map(
          snap.docs.map((d) => [
            d.id,
            { id: d.id, ...(d.data() as LessonPlanDocument) },
          ]),
        );
        ready[i] = true;
        if (!ready.every(Boolean)) return;
        const merged = new Map<string, LessonPlan>();
        for (const r of results)
          for (const [id, plan] of r) merged.set(id, plan);
        emit(
          [...merged.values()].sort(byDateDesc).slice(0, max),
          results.some((r) => r.size >= max),
        );
      },
      fail,
    ),
  );
  return () => unsubs.forEach((u) => u());
}

// Role-aware read of institutions/{id}/lessonPlans (LESSON_PLANS_FEATURE_SPEC.md section 9):
//   institution_admin, spectator   the whole collection
//   regular_teacher                their own plans
//   senior_teacher                 their own, and their department's regular teachers' plans
// Students and parents never read plans. `pages` grows with "Load more", each page adding LESSON_PLANS_PAGE plans.
export function useLessonPlans(pages = 1): {
  plans: LessonPlan[];
  loading: boolean;
  error: string | null;
  capped: boolean;
} {
  const { role, institutionId, user, departmentId } = useAuth();
  const [plans, setPlans] = useState<LessonPlan[]>([]);
  const [loading, setLoading] = useState(!USE_MOCK);
  const [error, setError] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const max = LESSON_PLANS_PAGE * Math.max(1, pages);

  useEffect(() => {
    if (USE_MOCK || !institutionId || institutionId === "*" || !user || !role) {
      setPlans([]);
      setLoading(false);
      return;
    }
    const col = institutionCollection(institutionId, "lessonPlans");
    const newest = [orderBy("firstLessonDate", "desc"), limit(max)] as const;
    const own = query(col, where("teacherId", "==", user.uid), ...newest);
    let queries: Query[] = [];
    if (hasAdminView(role)) queries = [query(col, ...newest)];
    else if (role === "regular_teacher") queries = [own];
    else if (role === "senior_teacher") {
      // Two queries, merged: one departmentId == query would also match another senior teacher's plans, which the
      // narrow rule refuses, failing the whole query.
      queries = [own];
      if (departmentId) {
        queries.push(
          query(
            col,
            where("departmentId", "==", departmentId),
            where("teacherRole", "==", "regular_teacher"),
            ...newest,
          ),
        );
      }
    }
    if (queries.length === 0) {
      setPlans([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const unsub = subscribeMerged(
      queries,
      max,
      (next, isCapped) => {
        if (cancelled) return;
        setError(null);
        setPlans(next);
        setCapped(isCapped);
        setLoading(false);
      },
      () => {
        if (cancelled) return;
        setError(CLIENT_ERROR);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [institutionId, user, role, departmentId, max]);

  return { plans, loading, error, capped };
}
