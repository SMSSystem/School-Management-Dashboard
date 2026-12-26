import { useCallback, useEffect, useRef } from "react";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import { useLinkedScope } from "@/hooks/useLinkedScope";
import { useAllInstitutionSubjects } from "@/hooks/useInstitutionSubjects";
import type { InstitutionSubject } from "@/lib/subjectsQuery";
import {
  keepSaved,
  newFormTerm,
  savedOnTerm,
  type ClassRef,
  type SubjectRef,
} from "@/lib/scopeLinking";

// The Term, Subject and Class fields of a form that asks them in that order: the Assignment, Exam and Timetable Slot
// forms (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL23). A new record starts on the current term when the form offers it and
// nothing is chosen yet. The term narrows the Subject and Class lists, and the Subject leads the Class (TL16). A choice
// that no longer fits is cleared; nothing is picked for the person. A record being edited keeps its own subject and
// class listed while its own term is chosen (TL12). A locked place (a group assignment, an online exam in the
// Gradebook) is never changed. Everything is worked out over the cached lists: no reads.

type Field = "termId" | "subjectId" | "classId";
type Choice = Record<Field, string>;
type Settable = Field | "teacherId";

type FormScopeLinksArgs<C extends ClassRef, S extends SubjectRef> = {
  /** The form's lists: the classes and subjects this person may pick, and the terms the form offers. */
  lists: {
    classes: readonly C[];
    subjects: readonly S[];
    terms: readonly { id: string }[];
    loaded: boolean;
  };
  /** The form's current choices (its watch()). */
  values: Partial<Record<Field, string | undefined>>;
  /** "create": a new record, which starts on the current term; "update": `record` is the one being edited. */
  type: "create" | "update";
  /** The form's record (its stored fields); read only for an "update". A create's prefill is in `values`. */
  record?: Partial<Record<Field, unknown>>;
  /** The place is locked: its fields cannot change, so nothing is cleared. */
  locked: boolean;
  /** Sets one of the form's fields (react-hook-form's setValue). */
  set: (name: Settable, value: string) => void;
  /**
   * True when the Teacher choice does not hang on the subject: a teacher signed in (the field is their own name), or
   * the Timetable Slot form's staff list. Otherwise it is cleared with a subject that no longer fits, as choosing
   * another subject does (TermSubjectClassTeacherFields).
   */
  keepTeacher: boolean;
  /** The record's subject when the person's own list lacks it (useSavedSubject), listed on its own term. */
  savedSubject?: S;
};

export function useFormScopeLinks<C extends ClassRef, S extends SubjectRef>({
  lists,
  values,
  type,
  record,
  locked,
  set,
  keepTeacher,
  savedSubject,
}: FormScopeLinksArgs<C, S>): { classes: C[]; subjects: S[] } {
  const chosen: Choice = {
    termId: values.termId ?? "",
    subjectId: values.subjectId ?? "",
    classId: values.classId ?? "",
  };
  const isNew = type === "create";
  useStartOnCurrentTerm(isNew && lists.loaded, chosen, lists.terms, set);

  const own = isNew ? undefined : savedOnTerm(record, chosen.termId);
  const setClassId = useCallback((id: string) => set("classId", id), [set]);
  const setSubjectId = useCallback(
    (id: string) => {
      set("subjectId", id);
      if (!keepTeacher) set("teacherId", "");
    },
    [set, keepTeacher],
  );
  const linked = useLinkedScope({
    classes: lists.classes,
    subjects: lists.subjects,
    termId: chosen.termId,
    classId: chosen.classId,
    setClassId,
    subjectId: chosen.subjectId,
    setSubjectId,
    ready: lists.loaded && !locked,
    saved: { classId: idOf(own?.classId), subjectId: idOf(own?.subjectId) },
    lead: "subject",
    autoPick: false,
  });
  // Only on its own term, so a subject the person no longer teaches is never offered for another one.
  const subjects = keepSaved(
    linked.subjectOptions,
    idOf(own?.subjectId),
    savedSubject ? [savedSubject] : [],
  );
  return { classes: linked.classOptions, subjects };
}

/**
 * The subject of a record being edited, from the whole school's list when the person's own lacks it: a regular
 * teacher who no longer teaches it (TL12, TL23). That list is read only then (one cached read of the subjects); for
 * everyone else it is the list already loaded. `find` looks a subject up in the person's list, then this one, so the
 * form's teachers and the saved subject name come from it too.
 */
export function useSavedSubject(
  subjects: readonly InstitutionSubject[],
  type: "create" | "update",
  record: Partial<Record<Field, unknown>> | undefined,
  loaded: boolean,
) {
  const savedId = type === "update" ? idOf(record?.subjectId) : undefined;
  const missing =
    loaded && !!savedId && !subjects.some((s) => s.id === savedId);
  const { data: all = [] } = useAllInstitutionSubjects({ enabled: missing });
  const savedSubject = missing ? all.find((s) => s.id === savedId) : undefined;
  const find = (id: string | undefined) =>
    keepSaved(
      subjects,
      savedSubject?.id,
      savedSubject ? [savedSubject] : [],
    ).find((s) => s.id === id);
  return { savedSubject, find };
}

const idOf = (value: unknown) =>
  typeof value === "string" ? value : undefined;

/**
 * Picks the current term once, for a new record with nothing chosen yet, when the form offers it (TL10). A record
 * opened with its place filled in (a duplicate, a homework draft from the Gradebook) keeps it. The Result and Feedback
 * Comment forms use it too (hooks/useStudentTermLinks.ts).
 */
export function useStartOnCurrentTerm(
  enabled: boolean,
  chosen: Choice,
  terms: readonly { id: string }[],
  set: (name: "termId", value: string) => void,
) {
  const { currentTermId } = useCurrentTerm();
  const done = useRef(false);
  const start = newFormTerm(
    chosen,
    terms.map((t) => t.id),
    currentTermId,
  );
  const touched = !!(chosen.termId || chosen.subjectId || chosen.classId);
  useEffect(() => {
    if (done.current || !enabled) return;
    if (start) set("termId", start);
    // Once a term is set, or the person chose something first, the form is theirs.
    if (start || touched) done.current = true;
  }, [enabled, start, touched, set]);
}
