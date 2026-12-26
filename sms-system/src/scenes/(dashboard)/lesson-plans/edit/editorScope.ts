import { useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  fitScopeToTerm,
  scopeOptionsFor,
  type SavedScope,
  type ScopeLists,
} from "@/lib/lessonPlanScope";
import type { PlanFormValues } from "@/lib/lessonPlanForm";
import type { PlanNames } from "@/lib/lessonPlanSave";

// The editor's choices of subject, classes and term or time block, and the names saved with a plan
// (LESSON_PLANS_FEATURE_SPEC.md section 11.4). The term narrows the subjects and classes (lib/lessonPlanScope.ts, TL20).

/** The subjects and classes this person may plan for, for the chosen subject and term, and a fit for a term change. */
export function useScopeOptions(
  subjectId: string,
  termId: string,
  saved: SavedScope | null,
) {
  const { role, user, institution } = useAuth();
  const subjectsQuery = useInstitutionSubjects();
  const classesQuery = useInstitutionClasses();
  const termsQuery = useInstitutionTerms();
  const uid = user?.uid ?? "";
  const isCustomMode = institution?.calendarMode === "custom";
  const lists = useMemo<ScopeLists>(
    () => ({
      subjects: (subjectsQuery.data ?? []) as ScopeLists["subjects"],
      classes: (classesQuery.data ?? []) as ScopeLists["classes"],
      terms: termsQuery.data ?? [],
      role,
      uid,
      isCustomMode,
    }),
    [
      subjectsQuery.data,
      classesQuery.data,
      termsQuery.data,
      role,
      uid,
      isCustomMode,
    ],
  );
  return useMemo(
    () => ({
      ...scopeOptionsFor(lists, subjectId, termId, saved),
      terms: termsQuery.data ?? [],
      fitTerm: (values: PlanFormValues) => fitScopeToTerm(values, lists, saved),
      loading:
        subjectsQuery.isLoading ||
        classesQuery.isLoading ||
        termsQuery.isLoading,
    }),
    [
      lists,
      subjectId,
      termId,
      saved,
      termsQuery.data,
      subjectsQuery.isLoading,
      classesQuery.isLoading,
      termsQuery.isLoading,
    ],
  );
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
