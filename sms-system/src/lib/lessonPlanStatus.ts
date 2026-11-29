import type { LessonPlanStatus } from "@/types/lessonPlans";

// Who may do what to a lesson plan, by role and status (LESSON_PLANS_FEATURE_SPEC.md section 4). It mirrors
// firestore.rules, which enforce the same; the pages use it to show only the actions that would be allowed. Pure.

export const STATUS_LABEL: Record<LessonPlanStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  returned: "Returned",
  reviewed: "Reviewed",
  ready: "Ready",
};

/** Chip colours per status, readable in both themes; the label always says the status too, so colour is never alone. */
export const STATUS_CHIP_CLS: Record<LessonPlanStatus, string> = {
  draft: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-100",
  submitted: "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200",
  returned:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  reviewed:
    "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200",
  ready:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
};

export type PlanViewer = {
  uid: string;
  role: string | null;
  departmentId: string | null;
};

export type PlanFacts = {
  status: LessonPlanStatus;
  teacherId: string;
  teacherRole: string;
  departmentId?: string;
};

const isAdmin = (role: string | null) =>
  role === "institution_admin" || role === "super_admin";
const isTeacher = (role: string | null) =>
  role === "regular_teacher" || role === "senior_teacher";
const isOwner = (plan: PlanFacts, actor: PlanViewer) =>
  plan.teacherId === actor.uid;
const isAuthorRole = (role: string | null) => isAdmin(role) || isTeacher(role);

/** A senior teacher may review a regular teacher's plan in their own department (L3, the narrow rule). */
const seniorTeacherMayReview = (plan: PlanFacts, actor: PlanViewer) =>
  actor.role === "senior_teacher" &&
  !!actor.departmentId &&
  plan.departmentId === actor.departmentId &&
  plan.teacherRole === "regular_teacher";

export type PlanActions = {
  edit: boolean;
  submit: boolean;
  withdraw: boolean;
  markReady: boolean;
  review: boolean;
  duplicate: boolean;
  delete: boolean;
};

/** The actions this person has on this plan now. */
export function planActions(plan: PlanFacts, actor: PlanViewer): PlanActions {
  const owner = isOwner(plan, actor) && isAuthorRole(actor.role);
  const open = plan.status === "draft" || plan.status === "returned";
  return {
    edit: owner && open,
    submit: owner && open && isTeacher(actor.role),
    withdraw: owner && plan.status === "submitted",
    markReady: owner && open && isAdmin(actor.role),
    review:
      plan.status === "submitted" &&
      !isOwner(plan, actor) &&
      (isAdmin(actor.role) || seniorTeacherMayReview(plan, actor)),
    duplicate: isAuthorRole(actor.role) && actor.role !== "super_admin",
    delete:
      isAdmin(actor.role) ||
      (owner && plan.status !== "reviewed" && plan.status !== "ready"),
  };
}

/** Whether this role can write plans at all (the spectator, students and parents cannot). */
export const canAuthorPlans = (role: string | null) =>
  isAuthorRole(role) && role !== "super_admin";

/** Whether this role reviews plans and has the To review tab and badge: an admin, or a senior teacher (L3). */
export const canReviewPlans = (role: string | null) =>
  role === "institution_admin" || role === "senior_teacher";

/** Whether this role edits the school template and confirms outdated plans: an institution admin (O5, O8). */
export const canManagePlans = (role: string | null) =>
  role === "institution_admin";
