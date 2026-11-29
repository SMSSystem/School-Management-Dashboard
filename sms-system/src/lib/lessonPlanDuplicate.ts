import type {
  LessonPlanBodyDocument,
  LessonPlanDocument,
} from "@/types/lessonPlans";
import { planFormFrom, type PlanFormValues } from "./lessonPlanForm";
import type { SectionKey } from "./lessonPlanTemplate";

// Duplicating a plan (LESSON_PLANS_FEATURE_SPEC.md section 7.6, L9): the New plan editor starts from a copy of another
// plan, and nothing is saved until the person saves. The copy keeps the title, every section and the links; it has no
// lesson dates, timetable slots or homework assignment, and only the subject and classes the person may plan for.
// Reviews, confirmations, the reflection and files are never copied. Pure.

/** The editor's starting values for a copy of this plan. */
export function duplicateFormFrom(
  plan: LessonPlanDocument,
  body: LessonPlanBodyDocument | null,
): PlanFormValues {
  // The dates, slots and homework assignment belong to the original lessons; the copy keeps the sections and links.
  return {
    ...planFormFrom(plan, body),
    lessonDates: [""],
    slotIds: [],
    homeworkAssignment: null,
  };
}

type Named = { id: string };

/**
 * The copy's subject and classes once this person's choices are known: a subject they don't plan for is cleared with
 * its classes, and classes they don't teach it to are dropped. Returns the same values when nothing changes.
 */
export function keepOfferedScope(
  values: PlanFormValues,
  subjects: readonly Named[],
  classes: readonly Named[],
): PlanFormValues {
  if (!values.subjectId) return values;
  if (!subjects.some((s) => s.id === values.subjectId))
    return { ...values, subjectId: "", classIds: [] };
  const offered = new Set(classes.map((c) => c.id));
  const classIds = values.classIds.filter((id) => offered.has(id));
  return classIds.length === values.classIds.length
    ? values
    : { ...values, classIds };
}

const typed = (list: readonly string[]) => list.some((s) => s.trim() !== "");

/** Whether the editor's values hold anything in a section, so a section the school hides still shows it. */
export function formSectionHasContent(
  v: PlanFormValues,
  key: SectionKey,
): boolean {
  switch (key) {
    case "priorKnowledge":
      return v.priorKnowledge.trim() !== "";
    case "differentiation":
      return typed(Object.values(v.differentiation));
    case "homework":
      return v.homework.trim() !== "";
    case "notes":
      return v.notes.trim() !== "";
    default:
      return true;
  }
}
