import { useMemo } from "react";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";

/**
 * The terms (by name), subjects and classes the Assignment and Exam forms offer, from the shared cached lists, and
 * whether all three have loaded (useFormScopeLinks clears nothing before then).
 */
export function useAssignmentFormLists() {
  const { data: rawTerms = [], isSuccess: termsLoaded } = useInstitutionTerms();
  const terms = useMemo(
    () => [...rawTerms].sort((a, b) => a.name.localeCompare(b.name)),
    [rawTerms],
  );
  const { data: subjects = [], isSuccess: subjectsLoaded } =
    useInstitutionSubjects();
  const { data: classes = [], isSuccess: classesLoaded } =
    useInstitutionClasses();
  return {
    terms,
    subjects,
    classes,
    loaded: termsLoaded && subjectsLoaded && classesLoaded,
  };
}
