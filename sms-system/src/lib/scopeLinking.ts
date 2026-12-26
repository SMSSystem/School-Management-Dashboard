// How a Term, a Subject and a Class choice narrow each other, in one place for every dropdown group in the app.
// Pure, so the rules are unit-tested without Firebase; the lists come from the cached hooks (no extra reads).
//
// The data (src/types/institution.ts):
//  - a class carries one termId; in an academic-year calendar it runs for the whole year of that term (classInTerm);
//  - a subject carries no term: it is for the whole institution (classScope 'institution') or for the classes it
//    lists (classIds). A class-scoped subject that lists no class is for no class. A subject with no classScope
//    (older data) is for the whole institution, as firestore.rules reads it (sessionCleanUp's default).
// So Term narrows Class directly, Term narrows Subject through the term's classes, and Subject and Class narrow
// each other.

export type TermRef = { id: string; academicYearId?: string };
export type ClassRef = { id: string; termId?: string };
/** What says which classes a subject is for (no id needed: a form's own subject shape will do). */
export type SubjectScopeRef = { classScope?: string; classIds?: string[] };
export type SubjectRef = SubjectScopeRef & { id: string };

/** The selected term and the institution's calendar, which narrow the class list to that term. */
export type TermScope = {
  selectedTermId: string;
  terms: readonly { id: string; academicYearId?: string }[];
  /** A custom-calendar institution: each class belongs to one time block (its termId). */
  isCustomMode: boolean;
};

/**
 * Is the class part of the selected term? Every class carries the termId it was created under.
 *  - Custom calendar: only the classes of that exact time block (as the attendance registers do).
 *  - Academic-year calendar: a class runs the whole year, so every class whose term is in the same academic
 *    year as the selected term; classes of other years are left out.
 * No term chosen, or a term or class the lists do not know, keeps the class (nothing is hidden on a guess).
 */
export function classInTerm(
  classTermId: string | undefined,
  scope: TermScope,
): boolean {
  if (!scope.selectedTermId || !classTermId) return true;
  if (scope.isCustomMode) return classTermId === scope.selectedTermId;
  const yearOf = (termId: string) =>
    scope.terms.find((t) => t.id === termId)?.academicYearId;
  const selectedYear = yearOf(scope.selectedTermId);
  const classYear = yearOf(classTermId);
  return !selectedYear || !classYear || classYear === selectedYear;
}

/** Is the subject for every class: a whole-institution subject, or one with no classScope (older data)? */
export function subjectIsWholeInstitution(subject: SubjectScopeRef): boolean {
  return (subject.classScope ?? "institution") === "institution";
}

/** Is the subject studied in the class? Every class for a whole-institution subject, else only the classes it lists. */
export function subjectCoversClass(
  subject: SubjectScopeRef,
  classId: string,
): boolean {
  return (
    subjectIsWholeInstitution(subject) ||
    (subject.classIds ?? []).includes(classId)
  );
}

/** The classes of the chosen term (classInTerm). No term chosen keeps every class. */
export function classesInTerm<C extends ClassRef>(
  classes: readonly C[],
  scope: TermScope,
): C[] {
  return classes.filter((c) => classInTerm(c.termId, scope));
}

/**
 * The terms a class is part of: classInTerm read the other way, for a page where the Class comes first (TL16).
 * Custom calendar: the class's own time block. Academic-year calendar: every term of the class's year. No class,
 * or a class whose term the lists do not know, keeps every term (nothing is hidden on a guess).
 */
export function termsForClass<T extends TermRef>(
  terms: readonly T[],
  classTermId: string | undefined,
  isCustomMode: boolean,
): T[] {
  if (!classTermId || !terms.some((t) => t.id === classTermId))
    return [...terms];
  return terms.filter((t) =>
    classInTerm(classTermId, { selectedTermId: t.id, terms, isCustomMode }),
  );
}

/** What a place with no Term dropdown follows (TL8, TL27): the active time blocks, or the current term's year. */
export type ActiveTermScope = {
  isCustomMode: boolean;
  /** Custom calendar: the active time blocks' term ids (several can run at once). */
  activeBlockIds: readonly string[];
  /** Academic-year calendar: the app-wide current term; its year's classes are listed. */
  currentTermId: string;
  terms: readonly TermRef[];
};

/**
 * Is the class part of what is running now? Custom calendar: its time block is active (every active block, TL27).
 * Academic-year calendar: it is in the current term's year (classInTerm). No active block or current term, or a class
 * with no term, keeps the class (nothing is hidden on a guess).
 */
export function classInActiveTerms(
  classTermId: string | undefined,
  scope: ActiveTermScope,
): boolean {
  if (!scope.isCustomMode)
    return classInTerm(classTermId, {
      selectedTermId: scope.currentTermId,
      terms: scope.terms,
      isCustomMode: false,
    });
  return (
    !classTermId ||
    scope.activeBlockIds.length === 0 ||
    scope.activeBlockIds.includes(classTermId)
  );
}

/** The classes a place with no Term dropdown lists, keeping the given ones (a saved or chosen class, TL12). */
export function activeClasses<C extends ClassRef>(
  classes: readonly C[],
  scope: ActiveTermScope,
  keepIds: readonly (string | null | undefined)[] = [],
): C[] {
  return classes.filter(
    (c) => keepIds.includes(c.id) || classInActiveTerms(c.termId, scope),
  );
}

/** The classes of the terms a shown week falls in (the Schedule's class menu, TL28); no term keeps every class. */
export function classesInTerms<C extends ClassRef>(
  classes: readonly C[],
  termIds: readonly string[],
  scope: Omit<TermScope, "selectedTermId">,
): C[] {
  if (termIds.length === 0) return [...classes];
  return classes.filter((c) =>
    termIds.some((t) => classInTerm(c.termId, { ...scope, selectedTermId: t })),
  );
}

/**
 * The subjects a place with no Term dropdown lists (TL9, TL27): whole-institution subjects, and those studied in a
 * class running now, keeping the given ones (a saved or ticked subject, TL12). No running class known keeps every
 * subject (nothing is hidden on a guess).
 */
export function activeSubjects<S extends SubjectRef>(
  subjects: readonly S[],
  runningClasses: readonly ClassRef[],
  keepIds: readonly (string | null | undefined)[] = [],
): S[] {
  if (runningClasses.length === 0) return [...subjects];
  return subjects.filter(
    (s) =>
      keepIds.includes(s.id) ||
      runningClasses.some((c) => subjectCoversClass(s, c.id)),
  );
}

/** The subjects studied in at least one of the given classes: whole-institution subjects always count. */
export function subjectsInClasses<S extends SubjectRef>(
  subjects: readonly S[],
  classes: readonly ClassRef[],
): S[] {
  return subjects.filter((s) =>
    classes.some((c) => subjectCoversClass(s, c.id)),
  );
}

/** The classes a subject is studied in. No subject chosen keeps every class. */
export function classesForSubject<C extends ClassRef>(
  subject: SubjectScopeRef | undefined,
  classes: readonly C[],
): C[] {
  return subject
    ? classes.filter((c) => subjectCoversClass(subject, c.id))
    : [...classes];
}

/** The subjects studied in a class. No class chosen keeps every subject. */
export function subjectsForClassId<S extends SubjectRef>(
  subjects: readonly S[],
  classId: string,
): S[] {
  return classId
    ? subjects.filter((s) => subjectCoversClass(s, classId))
    : [...subjects];
}

/**
 * The students who study a subject: everyone for a whole-institution subject, else the students of the classes it
 * lists, so a class-scoped subject that lists no class has none (TL5, TL13). No subject chosen keeps every student.
 */
export function studentsForSubject<P extends { classId?: string }>(
  students: readonly P[],
  subject: SubjectScopeRef | null | undefined,
): P[] {
  return subject
    ? students.filter((s) => subjectCoversClass(subject, s.classId ?? ""))
    : [...students];
}

/**
 * A saved record's own choices while its own term is chosen (TL12); on another term its subject and classes are
 * offered only if they fit, like anyone else's.
 */
export function savedOnTerm<T extends { termId?: unknown }>(
  saved: T | null | undefined,
  termId: string,
): T | undefined {
  return saved && saved.termId === termId ? saved : undefined;
}

/**
 * The term a new record's form starts on (TL10, TL23): the current term while nothing is chosen yet, if the form
 * offers it; otherwise "", which leaves the form as it is.
 */
export function newFormTerm(
  chosen: { termId: string; subjectId: string; classId: string },
  termIds: readonly string[],
  currentTermId: string,
): string {
  const empty = !chosen.termId && !chosen.subjectId && !chosen.classId;
  return empty && currentTermId && termIds.includes(currentTermId)
    ? currentTermId
    : "";
}

/**
 * The term a page with its own Term dropdown shows (TL10): the one picked on the page, else the app-wide current term,
 * else the first offered; only ever one of `options`, and undefined when there are none. Reads the current term and
 * never writes it, so a pick here changes only this page.
 */
export function startingChoice<T extends { id: string }>(
  options: readonly T[],
  pickedId: string,
  currentId: string,
): T | undefined {
  return (
    options.find((o) => o.id === pickedId) ??
    options.find((o) => o.id === currentId) ??
    options[0]
  );
}

/**
 * The options, plus a saved record's own choice when the narrowing dropped it, so editing a record never blanks
 * or silently changes it (found in `all`; nothing is added when it is gone from the lists altogether).
 */
export function keepSaved<T extends { id: string }>(
  options: readonly T[],
  savedId: string | undefined,
  all: readonly T[],
): T[] {
  if (!savedId || options.some((o) => o.id === savedId)) return [...options];
  const saved = all.find((o) => o.id === savedId);
  return saved ? [...options, saved] : [...options];
}

/** The choice kept when it is still offered, else the only option, else none (a page whose first menu leads, TL16). */
export function fitChoice(
  id: string,
  options: readonly { id: string }[],
): string {
  if (id && options.some((o) => o.id === id)) return id;
  return options.length === 1 ? options[0].id : "";
}

export type LinkScopeInput<C extends ClassRef, S extends SubjectRef> = {
  terms: readonly TermRef[];
  /** The classes and subjects this person may pick, already narrowed for their role. */
  classes: readonly C[];
  subjects: readonly S[];
  isCustomMode: boolean;
  termId: string;
  classId: string;
  subjectId: string;
  /** The record being edited: its own class and subject stay listed and valid. */
  saved?: { classId?: string; subjectId?: string };
  /** Pick a class or subject on its own when it is the only option left. Default true. */
  autoPick?: boolean;
  /**
   * The menu the page asks first (TL16). It is narrowed by the term only, and the other menu follows it: narrowed by
   * the lead, and the one cleared when the two do not fit. Without a lead, Class and Subject narrow each other, which
   * suits only pages where both menus stay visible.
   */
  lead?: "class" | "subject";
};

export type LinkedScope<C, S> = {
  classOptions: C[];
  subjectOptions: S[];
  /** The class and subject to show: the current ones if they still fit, else "" (or the only option left). */
  classId: string;
  subjectId: string;
};

type TermLists<C, S> = { classes: C[]; subjects: S[] };
type Choice = { classId: string; subjectId: string };
type Saved = NonNullable<LinkScopeInput<ClassRef, SubjectRef>["saved"]>;
type Lead = LinkScopeInput<ClassRef, SubjectRef>["lead"];

/**
 * Steps 1 and 2 of linkScope: keep a choice that fits the term, and drop the class (the subject when the class
 * leads) when the two do not fit. A saved record's own choice, and its own class-and-subject pair, always stand.
 */
function fittingChoice<C extends ClassRef, S extends SubjectRef>(
  chosen: Choice,
  inTerm: TermLists<C, S>,
  allSubjects: readonly S[],
  saved: Saved,
  lead: Lead,
): Choice {
  const keeps = (
    id: string,
    savedId: string | undefined,
    list: { id: string }[],
  ) => id !== "" && (id === savedId || list.some((x) => x.id === id));
  const classId = keeps(chosen.classId, saved.classId, inTerm.classes)
    ? chosen.classId
    : "";
  const subjectId = keeps(chosen.subjectId, saved.subjectId, inTerm.subjects)
    ? chosen.subjectId
    : "";
  const subject = allSubjects.find((s) => s.id === subjectId);
  const isSavedPair =
    classId === saved.classId && subjectId === saved.subjectId;
  const clashes =
    !!classId &&
    !!subject &&
    !subjectCoversClass(subject, classId) &&
    !isSavedPair;
  if (!clashes) return { classId, subjectId };
  return lead === "class"
    ? { classId, subjectId: "" }
    : { classId: "", subjectId };
}

/**
 * Narrows the Class and Subject options to the chosen term and to each other, and says which current choices
 * still fit:
 *  1. a class or subject outside the term becomes "" (a saved record's own choice always stays);
 *  2. a class and subject that each fit the term but not each other: the class gives way, since the subject is
 *     the wider choice (it can span several classes), unless the class leads;
 *  3. with autoPick, a lone remaining option is chosen. Choosing one can leave a single option in the other list,
 *     so the options are worked out again afterwards.
 */
export function linkScope<C extends ClassRef, S extends SubjectRef>(
  input: LinkScopeInput<C, S>,
): LinkedScope<C, S> {
  const {
    terms,
    classes,
    subjects,
    isCustomMode,
    termId,
    saved = {},
    autoPick = true,
    lead,
  } = input;
  const termClasses = classesInTerm(classes, {
    selectedTermId: termId,
    terms,
    isCustomMode,
  });
  const inTerm: TermLists<C, S> = {
    classes: termClasses,
    subjects: termId ? subjectsInClasses(subjects, termClasses) : [...subjects],
  };
  const optionsFor = ({ classId, subjectId }: Choice) => ({
    // A leading menu is narrowed by the term only, so a choice made for it can always be changed.
    classOptions: keepSaved(
      classesForSubject(
        lead === "class" ? undefined : subjects.find((s) => s.id === subjectId),
        termClasses,
      ),
      saved.classId,
      classes,
    ),
    subjectOptions: keepSaved(
      subjectsForClassId(inTerm.subjects, lead === "subject" ? "" : classId),
      saved.subjectId,
      subjects,
    ),
  });

  const choice = fittingChoice(
    { classId: input.classId, subjectId: input.subjectId },
    inTerm,
    subjects,
    saved,
    lead,
  );
  // One pick per pass, each from options already narrowed by the other choice, so a picked pair always fits.
  let options = optionsFor(choice);
  for (let pass = 0; autoPick && pass < 2; pass++) {
    if (!choice.classId && options.classOptions.length === 1)
      choice.classId = options.classOptions[0].id;
    else if (!choice.subjectId && options.subjectOptions.length === 1)
      choice.subjectId = options.subjectOptions[0].id;
    else break;
    options = optionsFor(choice);
  }
  return { ...options, ...choice };
}
