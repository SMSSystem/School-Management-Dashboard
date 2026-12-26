import {
  subjectCoversClass,
  subjectsForClassId,
  termsForClass,
} from "@/lib/scopeLinking";

// The Import page's Gradebook step (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL21): the class leads. The Class menu lists the
// classes that study at least one subject the person may import for; the Subject menu the class's subjects; the Term
// menu the terms the class is part of (its time block, or its year's terms). A choice that no longer fits is cleared,
// and a lone option is picked. Pure; the lists come from fetchGradebookSetupOptions.

/** A class, subject or term as the step reads it: its name and the fields the menus are linked by. */
export type GradebookScopeOption = {
  id: string;
  name: string;
  /** A class's term. */
  termId?: string;
  /** A term's academic year. */
  academicYearId?: string;
  /** A subject's scope and classes. */
  classScope?: string;
  classIds?: string[];
};

type StepLists = {
  classes: readonly GradebookScopeOption[];
  subjects: readonly GradebookScopeOption[];
  terms: readonly GradebookScopeOption[];
  isCustomMode: boolean;
};

/** The three menus' options for the chosen class. No class chosen keeps every subject and term. */
export function gradebookStepOptions(lists: StepLists, classId: string) {
  const classes = lists.classes.filter((c) =>
    lists.subjects.some((s) => subjectCoversClass(s, c.id)),
  );
  const classTermId = lists.classes.find((c) => c.id === classId)?.termId;
  return {
    classes,
    subjects: subjectsForClassId(lists.subjects, classId),
    terms: classId
      ? termsForClass(lists.terms, classTermId, lists.isCustomMode)
      : [...lists.terms],
  };
}

/** The choice kept when it is still offered, else the only option, else none. */
export function fitChoice(
  id: string,
  options: readonly { id: string }[],
): string {
  if (id && options.some((o) => o.id === id)) return id;
  return options.length === 1 ? options[0].id : "";
}
