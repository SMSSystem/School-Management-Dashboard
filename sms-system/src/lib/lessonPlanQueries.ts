import {
  limit,
  orderBy,
  query,
  where,
  type CollectionReference,
  type Query,
  type QueryConstraint,
} from "firebase/firestore";
import type { Role } from "@/types/people";
import { hasAdminView } from "./roleCapabilities";

// The lesson plan queries each role may run (LESSON_PLANS_FEATURE_SPEC.md section 9). A query is refused in full
// unless its filters prove every plan it could return is readable (firestore.rules' lessonPlans block), so each role
// has its own shapes; the list's listeners and the review count use the same filters, so they can't drift apart.

export type PlanListScope = "main" | "review";

export type PlanQueryWho = {
  role: Role | null;
  uid: string;
  departmentId: string | null;
};

const WAITING = where("status", "==", "submitted");

/**
 * The filters of the plans waiting for this person's review: every submitted plan for an admin; a senior teacher's
 * own department's regular teachers' submitted plans. None for anyone else, or a senior teacher with no department.
 */
export function reviewFilters(who: PlanQueryWho): QueryConstraint[][] {
  if (who.role === "institution_admin") return [[WAITING]];
  if (who.role === "senior_teacher" && who.departmentId)
    return [
      [
        WAITING,
        where("departmentId", "==", who.departmentId),
        where("teacherRole", "==", "regular_teacher"),
      ],
    ];
  return [];
}

/** The filters of the main list: the whole collection (admin, spectator), or the person's own and department's plans. */
function mainFilters(who: PlanQueryWho): QueryConstraint[][] {
  if (hasAdminView(who.role)) return [[]];
  const own = [where("teacherId", "==", who.uid)];
  if (who.role === "regular_teacher") return [own];
  if (who.role !== "senior_teacher") return [];
  // Two queries, merged: one departmentId == query would also match another senior teacher's plans, which the narrow
  // rule refuses, failing the whole query.
  return who.departmentId
    ? [
        own,
        [
          where("departmentId", "==", who.departmentId),
          where("teacherRole", "==", "regular_teacher"),
        ],
      ]
    : [own];
}

/** The list's queries for this person and scope, newest first lesson first, `max` plans each. */
export function lessonPlanListQueries(
  col: CollectionReference,
  who: PlanQueryWho,
  scope: PlanListScope,
  max: number,
): Query[] {
  const filters = scope === "review" ? reviewFilters(who) : mainFilters(who);
  return filters.map((f) =>
    query(col, ...f, orderBy("firstLessonDate", "desc"), limit(max)),
  );
}
