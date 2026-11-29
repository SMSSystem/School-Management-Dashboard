import { actorName, staffFallback } from "@/lib/auditLog";
import type { PlanActor } from "@/lib/lessonPlanSave";
import type { LessonPlanAuthorRole } from "@/types/lessonPlans";

const AUTHOR_ROLES: readonly string[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
];

/** The signed-in author, as lessonPlanSave.ts writes them, or null when they can't write plans. */
export function planActorFrom(auth: {
  institutionId: string | null;
  role: string | null;
  user: { uid: string; email: string | null } | null;
  displayName: string | null;
  departmentId: string | null;
}): PlanActor | null {
  const { institutionId, role, user } = auth;
  if (
    !institutionId ||
    institutionId === "*" ||
    !user ||
    !role ||
    !AUTHOR_ROLES.includes(role)
  )
    return null;
  return {
    institutionId,
    uid: user.uid,
    role: role as LessonPlanAuthorRole,
    name: actorName(auth.displayName, user.email, staffFallback(role)),
    departmentId: auth.departmentId,
  };
}
