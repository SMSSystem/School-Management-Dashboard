import type { Role } from "@/types/people";
import type { SubjectDoc } from "@/lib/gradebookLogic";
import { classInTerm, type TermScope } from "@/lib/scopeLinking";
import { subjectTeachesAllClasses } from "@/lib/teacherScope";

// Which classes and subjects a role may pick on the Student Groups page (GROUP_WORK_SPEC.md section 3, GW6). The same
// people the rules let manage a set: an admin every subject, a senior teacher the subjects of their department (and
// any they teach), a regular teacher the subjects they teach. The spectator sees every subject, read only.

export type ScopeUser = {
  role: Role | null;
  uid: string;
  departmentId: string | null;
};

/** May this person manage sets for the subject? Mirrors mayManageGroupSet in firestore.rules. */
export function managesSubject(subject: SubjectDoc, user: ScopeUser): boolean {
  if (user.role === "institution_admin" || user.role === "super_admin")
    return true;
  const teaches = subject.teacherIds?.includes(user.uid) ?? false;
  if (user.role === "regular_teacher") return teaches;
  if (user.role === "senior_teacher")
    return (
      teaches ||
      (!!user.departmentId && subject.departmentId === user.departmentId)
    );
  return false;
}

/** The subjects the person may open: every one for the spectator and admins, their managed ones for teachers. */
function openableSubjects(
  subjects: readonly SubjectDoc[],
  user: ScopeUser,
): SubjectDoc[] {
  if (user.role === "spectator") return [...subjects];
  return subjects.filter((s) => managesSubject(s, user));
}

/** The classes of the term that have at least one subject the person may open. */
export function groupClassesFor<C extends { id: string; termId?: string }>(
  classes: readonly C[],
  subjects: readonly SubjectDoc[],
  user: ScopeUser,
  termScope: TermScope,
): C[] {
  const inTerm = classes.filter((c) => classInTerm(c.termId, termScope));
  const open = openableSubjects(subjects, user);
  if (open.some(subjectTeachesAllClasses)) return inTerm;
  const ids = new Set(open.flatMap((s) => s.classIds ?? []));
  return inTerm.filter((c) => ids.has(c.id));
}

/** The subjects the person may open for the chosen class. */
export function groupSubjectsFor(
  subjects: readonly SubjectDoc[],
  classId: string,
  user: ScopeUser,
): SubjectDoc[] {
  if (!classId) return [];
  return openableSubjects(subjects, user).filter(
    (s) => subjectTeachesAllClasses(s) || (s.classIds ?? []).includes(classId),
  );
}

/** The classes of another term a set for this subject can be copied to (Copy to next term, PR W1b). */
export function copyClassesFor<C extends { id: string; termId?: string }>(
  classes: readonly C[],
  subjects: readonly SubjectDoc[],
  subject: SubjectDoc,
  user: ScopeUser,
  termScope: TermScope,
): C[] {
  return groupClassesFor(classes, subjects, user, termScope).filter(
    (c) =>
      subjectTeachesAllClasses(subject) ||
      (subject.classIds ?? []).includes(c.id),
  );
}
