import { useCallback } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { classesInTerms, type ClassRef } from "@/lib/scopeLinking";

// The classes of the terms a week falls in, for the Schedule's "Show a class" menu (TERM_SUBJECT_CLASS_LINKING_SPEC.md
// TL28): a custom calendar's time blocks, or an academic-year calendar's terms with their year's classes. Worked out
// over the cached terms and classes: no reads.

/** Returns the ids of the classes in the given terms, or null (nothing narrowed) for a week in no term. */
export function useWeekClassIds(classes: readonly ClassRef[]) {
  const { institution } = useAuth();
  const isCustomMode = institution?.calendarMode === "custom";
  const { data: terms } = useInstitutionTerms();
  return useCallback(
    (termIds: readonly string[]): ReadonlySet<string> | null =>
      termIds.length === 0
        ? null
        : new Set(
            classesInTerms(classes, termIds, {
              terms: terms ?? [],
              isCustomMode,
            }).map((c) => c.id),
          ),
    [classes, terms, isCustomMode],
  );
}
