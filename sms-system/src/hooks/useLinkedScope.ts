import { useEffect, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import {
  linkScope,
  type ClassRef,
  type LinkedScope,
  type SubjectRef,
} from "@/lib/scopeLinking";

// A page's Term, Subject and Class dropdowns, linked (docs/miscellaneous-specs/TERM_SUBJECT_CLASS_LINKING_SPEC.md).
// The page keeps its own choices (remembered, from a link, or fixed for a role); this hook works out the options that
// fit them (lib/scopeLinking.ts linkScope) and, once the lists have loaded, replaces a choice that no longer fits:
// cleared, or the only option left. The terms and the calendar mode come from the cached lists: no extra reads.

// A page that picks a class only passes no subjects; one fixed empty list keeps the linked options stable.
const NO_SUBJECTS: readonly never[] = [];

type LinkedScopeArgs<C extends ClassRef, S extends SubjectRef> = {
  /** The classes and subjects this person may pick, already narrowed for their role (no subjects: Class only). */
  classes: readonly C[];
  subjects?: readonly S[];
  /** The term in force: the page's Term dropdown, or the term it follows. "" links only Subject and Class. */
  termId: string;
  classId: string;
  setClassId: (id: string) => void;
  subjectId?: string;
  setSubjectId?: (id: string) => void;
  /**
   * True once the lists and the term are known. Until then nothing is replaced, so a remembered choice is not
   * cleared against a list that has not loaded yet.
   */
  ready: boolean;
  /** The record being edited: its own class and subject stay listed (TL12). */
  saved?: { classId?: string; subjectId?: string };
  /** The menu the page asks first; the other follows it (TL16, linkScope's `lead`). */
  lead?: "class" | "subject";
  /** False: a lone option is not picked for the person (linkScope's `autoPick`, on by default). */
  autoPick?: boolean;
};

export function useLinkedScope<C extends ClassRef, S extends SubjectRef>({
  classes,
  subjects = NO_SUBJECTS,
  termId,
  classId,
  setClassId,
  subjectId = "",
  setSubjectId,
  ready,
  saved,
  lead,
  autoPick,
}: LinkedScopeArgs<C, S>): LinkedScope<C, S> {
  const { institution } = useAuth();
  const { data: terms = [] } = useInstitutionTerms();
  const isCustomMode = institution?.calendarMode === "custom";
  const savedClassId = saved?.classId;
  const savedSubjectId = saved?.subjectId;

  const linked = useMemo(
    () =>
      linkScope({
        terms,
        classes,
        subjects,
        isCustomMode,
        termId,
        classId,
        subjectId,
        saved: { classId: savedClassId, subjectId: savedSubjectId },
        lead,
        autoPick,
      }),
    [
      terms,
      classes,
      subjects,
      isCustomMode,
      termId,
      classId,
      subjectId,
      savedClassId,
      savedSubjectId,
      lead,
      autoPick,
    ],
  );

  useEffect(() => {
    if (!ready) return;
    if (linked.classId !== classId) setClassId(linked.classId);
    if (setSubjectId && linked.subjectId !== subjectId) {
      setSubjectId(linked.subjectId);
    }
  }, [
    ready,
    linked.classId,
    linked.subjectId,
    classId,
    subjectId,
    setClassId,
    setSubjectId,
  ]);

  return linked;
}
