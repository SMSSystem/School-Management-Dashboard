// Who may change a subject's sessions (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, SC2 and section 8): the
// school's admins (super admins any school), and the subject's teachers, regular or senior. Students, parents and
// spectators only see changes. The rules check the same (`maySetSessions`). No Firebase import.

export function mayChangeSessions(
  role: string | null | undefined,
  uid: string | null | undefined,
  teacherIds: readonly string[] | undefined,
): boolean {
  if (!uid) return false;
  if (role === "super_admin" || role === "institution_admin") return true;
  return (
    (role === "regular_teacher" || role === "senior_teacher") &&
    (teacherIds ?? []).includes(uid)
  );
}
