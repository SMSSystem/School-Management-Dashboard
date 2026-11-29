import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  classOptionsFor,
  classesTaughtBy,
  subjectsTaughtBy,
} from "@/lib/teacherScope";
import type { PlanFormValues } from "@/lib/lessonPlanForm";
import type { PlanNames } from "@/lib/lessonPlanSave";

// The editor's choices of subject, classes and term or time block, and the names saved with a plan
// (LESSON_PLANS_FEATURE_SPEC.md section 11.4).

type Named = { id: string; name: string };
const isTeacherRole = (role: string | null) =>
  role === "regular_teacher" || role === "senior_teacher";

/** The subjects and classes this person may plan for: a teacher's own, or all of the school's for an admin. */
export function useScopeOptions(subjectId: string) {
  const { role, user } = useAuth();
  const subjectsQuery = useInstitutionSubjects();
  const classesQuery = useInstitutionClasses();
  const termsQuery = useInstitutionTerms();
  const uid = user?.uid ?? "";
  return useMemo(() => {
    const all = subjectsQuery.data ?? [];
    const subjects = isTeacherRole(role) ? subjectsTaughtBy(all, uid) : all;
    const allClasses = (classesQuery.data ?? []) as Named[];
    const taught = isTeacherRole(role)
      ? classesTaughtBy(allClasses, all, uid)
      : allClasses;
    // No classes until a subject is chosen: the list is the classes that take that subject.
    const subject = all.find((s) => s.id === subjectId);
    const classes = subject ? classOptionsFor(subject, taught) : [];
    const terms = termsQuery.data ?? [];
    return {
      subjects: subjects as Named[],
      classes,
      terms,
      loading:
        subjectsQuery.isLoading ||
        classesQuery.isLoading ||
        termsQuery.isLoading,
    };
  }, [
    subjectsQuery.data,
    subjectsQuery.isLoading,
    classesQuery.data,
    classesQuery.isLoading,
    termsQuery.data,
    termsQuery.isLoading,
    role,
    uid,
    subjectId,
  ]);
}

/** The names saved with the plan: from the lists loaded, or the plan's own when a list no longer holds the record. */
export function namesFor(
  values: PlanFormValues,
  options: ReturnType<typeof useScopeOptions>,
  saved: {
    subjectName?: string;
    classIds?: string[];
    classNames?: string[];
    termName?: string;
  } | null,
  templateVersion: number,
): PlanNames {
  const term = options.terms.find((t) => t.id === values.termId);
  const classNames: Record<string, string> = {};
  saved?.classIds?.forEach(
    (id, i) => (classNames[id] = saved.classNames?.[i] ?? id),
  );
  for (const c of options.classes) classNames[c.id] = c.name;
  return {
    subjectName:
      options.subjects.find((s) => s.id === values.subjectId)?.name ??
      saved?.subjectName ??
      "",
    classNames,
    termName: term?.name ?? saved?.termName ?? "",
    termStartDate: term?.startDate,
    templateVersion,
  };
}
