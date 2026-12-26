import { useCallback, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { useInstitutionAcademicCalendar } from "@/hooks/useInstitutionAcademicCalendar";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  activeClasses,
  activeSubjects,
  type ActiveTermScope,
  type ClassRef,
  type SubjectRef,
} from "@/lib/scopeLinking";

// The class lists of places with no Term dropdown (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL8, TL27): the Students and
// Houses class filters, Create Account, Edit Student, the homeroom on the Create Account and Teacher forms, and Backfill
// Student Classes (PR 4a); the Subject form's classes checklist, and through useActiveSubjects the Teacher form's subjects
// and the Lesson Note form (PR 4b). They quietly follow what is running now: in a custom calendar every active time block (several run
// at once), in an academic-year calendar the current term's year. A saved or chosen class stays listed (TL12). Another
// school's classes (a super admin working in it) are not narrowed: the calendar here is the signed-in school's.
// Worked out over the cached terms and calendar: no reads.

/** Narrows a class list to what is running now; pass the school the list belongs to when it can differ. */
export function useActiveClasses(listInstitutionId?: string | null) {
  const { institutionId, institution } = useAuth();
  const isCustomMode = institution?.calendarMode === "custom";
  const { activeTimeBlocks } = useInstitutionAcademicCalendar();
  const { currentTermId } = useCurrentTerm();
  const { data: terms } = useInstitutionTerms();
  const sameSchool = !listInstitutionId || listInstitutionId === institutionId;
  const scope = useMemo<ActiveTermScope>(
    () => ({
      isCustomMode,
      activeBlockIds: activeTimeBlocks.map((b) => b.term.id),
      currentTermId,
      terms: terms ?? [],
    }),
    [isCustomMode, activeTimeBlocks, currentTermId, terms],
  );
  return useCallback(
    <C extends ClassRef>(
      classes: readonly C[],
      keepIds: readonly (string | null | undefined)[] = [],
    ): C[] =>
      sameSchool ? activeClasses(classes, scope, keepIds) : [...classes],
    [sameSchool, scope],
  );
}

/**
 * Narrows a subject list to whole-institution subjects and those studied in a class running now (TL9, TL27): the
 * Teacher form's subjects and the Lesson Note form (PR 4b). The given subjects stay listed (TL12).
 */
export function useActiveSubjects(listInstitutionId?: string | null) {
  const activeOf = useActiveClasses(listInstitutionId);
  return useCallback(
    <S extends SubjectRef>(
      subjects: readonly S[],
      classes: readonly ClassRef[],
      keepIds: readonly (string | null | undefined)[] = [],
    ): S[] => activeSubjects(subjects, activeOf(classes), keepIds),
    [activeOf],
  );
}
