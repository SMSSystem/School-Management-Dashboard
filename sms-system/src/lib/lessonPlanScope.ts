import {
  classOptionsFor,
  classesTaughtBy,
  subjectsTaughtBy,
  type TeachableSubject,
} from "@/lib/teacherScope";
import {
  classesInTerm,
  keepSaved,
  subjectsInClasses,
  type TermRef,
} from "@/lib/scopeLinking";
import type { PlanFormValues } from "@/lib/lessonPlanForm";
import { keepOfferedScope } from "@/lib/lessonPlanDuplicate";

// The Lesson Plan editor's subject and class choices for a term (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL20): only subjects
// studied in a class of the term, and only that term's classes of the subject; a teacher's own, or all of the school's
// for an admin. A saved plan keeps its own subject and classes listed while its own term is chosen (TL12). Pure; the
// editor's hook (scenes/(dashboard)/lesson-plans/edit/editorScope.ts) passes the cached lists.

type Named = { id: string; name: string };
const isTeacherRole = (role: string | null) =>
  role === "regular_teacher" || role === "senior_teacher";

type ScopeClass = Named & { termId?: string };
type ScopeSubject = Named & TeachableSubject;

/** The lists the choices come from, and who is choosing. */
export type ScopeLists = {
  subjects: readonly ScopeSubject[];
  classes: readonly ScopeClass[];
  terms: readonly TermRef[];
  role: string | null;
  uid: string;
  isCustomMode: boolean;
};

/** The subject, classes and term a saved plan holds (TL12). */
export type SavedScope = {
  subjectId: string;
  classIds: string[];
  termId: string;
};

/**
 * The subjects and classes offered for this subject and term: a teacher's own, or all of the school's for an admin,
 * narrowed by the term. No classes until a subject is chosen: the list is the classes that take that subject.
 */
export function scopeOptionsFor(
  lists: ScopeLists,
  subjectId: string,
  termId: string,
  saved: SavedScope | null,
): { subjects: Named[]; classes: Named[] } {
  const teacher = isTeacherRole(lists.role);
  const all = [...lists.subjects];
  const allClasses = [...lists.classes];
  const mine = teacher ? subjectsTaughtBy(all, lists.uid) : all;
  const scope = {
    selectedTermId: termId,
    terms: lists.terms,
    isCustomMode: lists.isCustomMode,
  };
  const termClasses = classesInTerm(allClasses, scope);
  const own = saved && saved.termId === termId ? saved : null;
  // The saved subject comes from the school's list: its author may no longer teach it (TL12).
  const subjects = keepSaved(
    termId ? subjectsInClasses(mine, termClasses) : mine,
    own?.subjectId,
    all,
  );
  const taught = teacher
    ? classesTaughtBy(allClasses, all, lists.uid)
    : allClasses;
  const subject = all.find((s) => s.id === subjectId);
  let classes = subject
    ? classOptionsFor(subject, classesInTerm(taught, scope))
    : [];
  if (own && own.subjectId === subjectId)
    for (const id of own.classIds) classes = keepSaved(classes, id, allClasses);
  return { subjects, classes };
}

/**
 * The values after the term changed: a subject the term no longer offers is cleared with its classes, and classes
 * outside the term are unticked. Returns the same values when nothing changes.
 */
export function fitScopeToTerm(
  values: PlanFormValues,
  lists: ScopeLists,
  saved: SavedScope | null,
): PlanFormValues {
  // The same narrowing as a copy's (lessonPlanDuplicate.keepOfferedScope), over the new term's options.
  const { subjects, classes } = scopeOptionsFor(
    lists,
    values.subjectId,
    values.termId,
    saved,
  );
  return keepOfferedScope(values, subjects, classes);
}
