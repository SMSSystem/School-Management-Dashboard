import type { LessonPlanLinkedRecord } from "@/types/lessonPlans";
import { LESSON_PLAN_LIMITS as L } from "./lessonPlanLimits";

// A lesson plan's links to records the school already has (LESSON_PLANS_FEATURE_SPEC.md sections 3.2 and 7.2, L7):
// lesson notes, assignments, rubrics and exams, each saved with its title so the plan shows it without reading the
// record. Pure.

export type LinkKind = LessonPlanLinkedRecord["kind"];

export const LINK_KINDS: readonly LinkKind[] = [
  "lessonNote",
  "assignment",
  "rubric",
  "exam",
];

export const KIND_LABEL: Record<LinkKind, string> = {
  lessonNote: "Lesson note",
  assignment: "Assignment",
  rubric: "Rubric",
  exam: "Exam",
};

export const KIND_PLURAL: Record<LinkKind, string> = {
  lessonNote: "Lesson notes",
  assignment: "Assignments",
  rubric: "Rubrics",
  exam: "Exams",
};

/**
 * Where a linked record opens: its own page for an assignment; the list for a lesson note, a rubric or an exam (an
 * exam's only page for every exam is its list; the student preview is for online exams and reads their questions).
 */
export function linkHref(kind: LinkKind, id: string): string {
  switch (kind) {
    case "assignment":
      return `/dashboard/list/assignments/${id}`;
    case "exam":
      return "/dashboard/list/exams";
    case "lessonNote":
      return "/dashboard/list/lesson-notes";
    case "rubric":
      return "/dashboard/list/rubrics";
  }
}

const sameRecord = (
  a: LessonPlanLinkedRecord,
  b: { kind: LinkKind; id: string },
) => a.kind === b.kind && a.id === b.id;

export const isLinked = (
  links: readonly LessonPlanLinkedRecord[],
  record: { kind: LinkKind; id: string },
) => links.some((l) => sameRecord(l, record));

/** The links with this record added: once only, and never past the cap. Returns the same list when nothing changes. */
export function addLink(
  links: readonly LessonPlanLinkedRecord[],
  record: LessonPlanLinkedRecord,
): readonly LessonPlanLinkedRecord[] {
  if (isLinked(links, record) || links.length >= L.linked) return links;
  return [...links, { ...record, title: record.title.trim().slice(0, 200) }];
}

export const removeLink = (
  links: readonly LessonPlanLinkedRecord[],
  record: { kind: LinkKind; id: string },
) => links.filter((l) => !sameRecord(l, record));

/** A record the picker can offer: its id, title, and the subjects and classes it is for, when it has them. */
export type PickableRecord = {
  id: string;
  title: string;
  subjectIds?: readonly string[];
  classIds?: readonly string[];
};

/**
 * The records to offer for this plan: those for its subject and one of its classes, when the record says which (a
 * rubric says neither), matching the search by title, in the order given.
 */
export function pickableFor(
  records: readonly PickableRecord[],
  scope: { subjectId: string; classIds: readonly string[] },
  search: string,
): PickableRecord[] {
  const q = search.trim().toLowerCase();
  return records.filter(
    (r) =>
      (!r.subjectIds?.length ||
        !scope.subjectId ||
        r.subjectIds.includes(scope.subjectId)) &&
      (!r.classIds?.length ||
        scope.classIds.length === 0 ||
        r.classIds.some((c) => scope.classIds.includes(c))) &&
      (!q || r.title.toLowerCase().includes(q)),
  );
}
