import { useCallback, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useStartOnCurrentTerm } from "@/hooks/useFormScopeLinks";
import { termsForClass, type ClassRef, type TermRef } from "@/lib/scopeLinking";

// The Term field of the Result and Feedback Comment forms (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL24): the Term follows
// the student. It lists the terms of the chosen student's class (its time block, or its school year's terms). A new
// record starts on the current term when the form offers it and nothing is chosen yet, and a term the next student's
// class is not part of is cleared; nothing is picked for the person. Editing is unchanged: the student, class and term
// are locked there, so every term stays listed. Worked out over the cached lists: no reads.

type StudentTermLinksArgs<T extends TermRef> = {
  terms: readonly T[];
  classes: readonly ClassRef[];
  /** True once the terms and classes have loaded; until then nothing is set or cleared. */
  loaded: boolean;
  /** The form's current choices (its watch()); the class is the chosen student's, or the one picked by hand. */
  values: { termId?: string; subjectId?: string; classId?: string };
  /** "create": a new record; "update": the record being edited, whose term is locked. */
  type: "create" | "update";
  setTermId: (id: string) => void;
};

/** The terms the form's Term field lists. */
export function useStudentTermLinks<T extends TermRef>({
  terms,
  classes,
  loaded,
  values,
  type,
  setTermId,
}: StudentTermLinksArgs<T>): T[] {
  const { institution } = useAuth();
  const isCustomMode = institution?.calendarMode === "custom";
  const isNew = type === "create";
  const termId = values.termId ?? "";
  const classId = values.classId ?? "";
  const classTermId = classes.find((c) => c.id === classId)?.termId;
  const options = useMemo(
    () =>
      isNew ? termsForClass(terms, classTermId, isCustomMode) : [...terms],
    [isNew, terms, classTermId, isCustomMode],
  );

  const set = useCallback(
    (_name: "termId", id: string) => setTermId(id),
    [setTermId],
  );
  useStartOnCurrentTerm(
    isNew && loaded,
    { termId, subjectId: values.subjectId ?? "", classId },
    options,
    set,
  );

  const fits = !termId || options.some((t) => t.id === termId);
  useEffect(() => {
    if (isNew && loaded && !fits) setTermId("");
  }, [isNew, loaded, fits, setTermId]);
  return options;
}
