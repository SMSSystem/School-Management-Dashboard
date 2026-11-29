import type {
  LessonPlanActivity,
  LessonPlanActivityPhase,
  LessonPlanAssessment,
  LessonPlanBodyDocument,
  LessonPlanDocument,
  LessonPlanLink,
  LessonPlanLinkedRecord,
} from "@/types/lessonPlans";
import { LESSON_PLAN_LIMITS as L, MIN_OBJECTIVES } from "./lessonPlanLimits";
import { lessonPlanWeek } from "./lessonPlanWeek";
import { isIsoDate } from "./schedule/weekSchedule";
import { validateLessonNoteUrl } from "./lessonNoteLinks";

// The lesson plan editor's values and rules (LESSON_PLANS_FEATURE_SPEC.md sections 3 and 11.4): the editor keeps text as
// typed, and these turn it into the plan and body documents, check it, and say what is wrong. Pure.

export type ActivityRow = {
  phase: LessonPlanActivityPhase;
  title: string;
  minutes: string;
  description: string;
};

export type PlanFormValues = {
  title: string;
  subjectId: string;
  classIds: string[];
  termId: string;
  lessonDates: string[];
  objectives: string[];
  keyConcepts: string[];
  priorKnowledge: string;
  activities: ActivityRow[];
  materials: string[];
  links: { url: string; label: string }[];
  assessment: LessonPlanAssessment[];
  successCriteria: string;
  differentiation: { ready: string; nearReady: string; notReady: string };
  homework: string;
  /** The assignment the homework is, if any. */
  homeworkAssignment: { id: string; title: string } | null;
  linked: LessonPlanLinkedRecord[];
  slotIds: string[];
  notes: string;
};

export const ACTIVITY_PHASES: {
  value: LessonPlanActivityPhase;
  label: string;
}[] = [
  { value: "introduction", label: "Introduction" },
  { value: "development", label: "Development" },
  { value: "closure", label: "Closure" },
  { value: "other", label: "Other" },
];

export const emptyActivity = (): ActivityRow => ({
  phase: "development",
  title: "",
  minutes: "",
  description: "",
});

export function emptyPlanForm(): PlanFormValues {
  return {
    title: "",
    subjectId: "",
    classIds: [],
    termId: "",
    lessonDates: [""],
    objectives: [""],
    keyConcepts: [""],
    priorKnowledge: "",
    activities: [emptyActivity()],
    materials: [""],
    links: [{ url: "", label: "" }],
    assessment: [{ method: "", description: "" }],
    successCriteria: "",
    differentiation: { ready: "", nearReady: "", notReady: "" },
    homework: "",
    homeworkAssignment: null,
    linked: [],
    slotIds: [],
    notes: "",
  };
}

/** A draft or a copy saved before a field existed gains it, blank, so older tab drafts still open. */
export const withFormDefaults = (
  v: Partial<PlanFormValues>,
): PlanFormValues => ({
  ...emptyPlanForm(),
  ...v,
});

const orBlank = <T>(list: readonly T[] | undefined, blank: T): T[] =>
  list && list.length > 0 ? [...list] : [blank];

/** The editor's values for a saved plan. */
export function planFormFrom(
  plan: LessonPlanDocument,
  body: LessonPlanBodyDocument | null,
): PlanFormValues {
  return {
    title: plan.title,
    subjectId: plan.subjectId,
    classIds: [...plan.classIds],
    termId: plan.termId,
    lessonDates: orBlank(plan.lessonDates, ""),
    objectives: orBlank(body?.objectives, ""),
    keyConcepts: orBlank(body?.keyConcepts, ""),
    priorKnowledge: body?.priorKnowledge ?? "",
    activities: orBlank(
      body?.activities.map((a) => ({
        ...a,
        minutes: a.minutes ? String(a.minutes) : "",
      })),
      emptyActivity(),
    ),
    materials: orBlank(body?.materials, ""),
    links: orBlank(
      body?.links.map((l) => ({ url: l.url, label: l.label ?? "" })),
      { url: "", label: "" },
    ),
    assessment: orBlank(body?.assessment, { method: "", description: "" }),
    successCriteria: body?.successCriteria ?? "",
    differentiation: body?.differentiation ?? {
      ready: "",
      nearReady: "",
      notReady: "",
    },
    homework: body?.homework.text ?? "",
    homeworkAssignment: body?.homework.assignmentId
      ? {
          id: body.homework.assignmentId,
          title: body.homework.assignmentTitle ?? "",
        }
      : null,
    linked: [...(body?.linked ?? [])],
    slotIds: [...(plan.slotIds ?? [])],
    notes: body?.notes ?? "",
  };
}

const filled = (list: readonly string[]) =>
  list.map((s) => s.trim()).filter(Boolean);

/** The lesson dates as saved: real dates only, sorted, each once. */
export const cleanDates = (dates: readonly string[]) =>
  [...new Set(dates.filter(isIsoDate))].sort();

const cleanActivities = (rows: readonly ActivityRow[]): LessonPlanActivity[] =>
  rows
    .filter((r) => r.title.trim() || r.description.trim() || r.minutes.trim())
    .map((r) => ({
      phase: r.phase,
      title: r.title.trim(),
      minutes: Number(r.minutes) || 0,
      description: r.description.trim(),
    }));

const cleanLinks = (
  rows: readonly { url: string; label: string }[],
): LessonPlanLink[] =>
  rows
    .map((r) => ({ url: r.url.trim(), label: r.label.trim() }))
    .filter((r) => r.url || r.label)
    .map((r) => (r.label ? { url: r.url, label: r.label } : { url: r.url }));

const cleanAssessment = (rows: readonly LessonPlanAssessment[]) =>
  rows
    .map((r) => ({
      method: r.method.trim(),
      description: r.description.trim(),
    }))
    .filter((r) => r.method || r.description);

/** The activities' minutes added up, against the lesson's length. */
export const totalMinutes = (rows: readonly ActivityRow[]) =>
  rows.reduce(
    (sum, r) => sum + (Number(r.minutes) > 0 ? Number(r.minutes) : 0),
    0,
  );

export type PlanFormErrors = Partial<Record<keyof PlanFormValues, string>>;

const tooLong = (list: readonly string[], max: number) =>
  list.some((s) => s.trim().length > max);

function checkScope(v: PlanFormValues, e: PlanFormErrors) {
  if (!v.title.trim()) e.title = "Enter a title.";
  else if (v.title.trim().length > L.title)
    e.title = `A title can be at most ${L.title} characters.`;
  if (!v.subjectId) e.subjectId = "Choose a subject.";
  if (v.classIds.length === 0) e.classIds = "Choose at least one class.";
  else if (v.classIds.length > L.classes)
    e.classIds = `Choose at most ${L.classes} classes.`;
  if (!v.termId) e.termId = "Choose when it is taught.";
  const dates = cleanDates(v.lessonDates);
  if (dates.length === 0) e.lessonDates = "Add at least one lesson date.";
  else if (dates.length > L.lessonDates)
    e.lessonDates = `A plan can have at most ${L.lessonDates} lesson dates.`;
}

type ListField = "objectives" | "keyConcepts" | "materials";

/** A list's count and item length; the first problem only. */
function listProblem(
  list: readonly string[],
  max: number,
  noun: string,
): string | undefined {
  const items = filled(list);
  if (items.length > max) return `At most ${max} ${noun}s.`;
  if (tooLong(items, L.itemText))
    return `Each ${noun} can be at most ${L.itemText} characters.`;
  return undefined;
}

function checkLists(v: PlanFormValues, e: PlanFormErrors) {
  if (filled(v.objectives).length < MIN_OBJECTIVES)
    e.objectives = "Add at least one learning objective.";
  const lists: [ListField, number, string][] = [
    ["objectives", L.objectives, "objective"],
    ["keyConcepts", L.keyConcepts, "key concept"],
    ["materials", L.materials, "material"],
  ];
  for (const [key, max, noun] of lists) {
    const problem = e[key] ? undefined : listProblem(v[key], max, noun);
    if (problem) e[key] = problem;
  }
}

function activitiesProblem(v: PlanFormValues): string | undefined {
  const activities = cleanActivities(v.activities);
  if (activities.length > L.activities)
    return `At most ${L.activities} activities.`;
  if (activities.some((a) => !a.title)) return "Give each activity a title.";
  if (activities.some((a) => a.minutes < 0 || a.minutes > L.activityMinutes))
    return `Minutes must be between 0 and ${L.activityMinutes}.`;
  return undefined;
}

function linksProblem(v: PlanFormValues): string | undefined {
  const links = cleanLinks(v.links);
  if (links.length > L.links) return `At most ${L.links} links.`;
  for (const link of links) {
    const problem = validateLessonNoteUrl(link.url);
    if (problem) return `${link.url || "Link"}: ${problem}`;
  }
  if (links.some((link) => (link.label?.length ?? 0) > L.linkLabel))
    return `Link labels must be ${L.linkLabel} characters or less.`;
  return undefined;
}

const LONG_TEXT: (keyof PlanFormValues)[] = [
  "priorKnowledge",
  "successCriteria",
  "homework",
  "notes",
];

function checkSections(v: PlanFormValues, e: PlanFormErrors) {
  checkLists(v, e);
  const activities = activitiesProblem(v);
  if (activities) e.activities = activities;
  if (cleanAssessment(v.assessment).length > L.assessment)
    e.assessment = `At most ${L.assessment} assessments.`;
  const links = linksProblem(v);
  if (links) e.links = links;
  for (const key of LONG_TEXT) {
    if ((v[key] as string).trim().length > L.longText)
      e[key] = `At most ${L.longText} characters.`;
  }
}

/** What is wrong with the values, by field; empty when the plan can be saved. */
export function validatePlanForm(v: PlanFormValues): PlanFormErrors {
  const e: PlanFormErrors = {};
  checkScope(v, e);
  checkSections(v, e);
  return e;
}

/** The plan document's scope fields for these values (the caller adds owner, status and time fields). */
export function planScopeFields(
  v: PlanFormValues,
  names: {
    subjectName: string;
    classNames: Record<string, string>;
    termName: string;
    termStartDate?: string;
    /** The school template's version now; a plan saved with it is no longer outdated by an older template (O8). */
    templateVersion?: number;
    /** Each chosen slot's label by id, from the timetable read in the editor. */
    slotLabels?: Record<string, string>;
  },
) {
  const lessonDates = cleanDates(v.lessonDates);
  const firstLessonDate = lessonDates[0] ?? "";
  return {
    title: v.title.trim(),
    subjectId: v.subjectId,
    subjectName: names.subjectName,
    classIds: [...v.classIds],
    classNames: v.classIds.map((id) => names.classNames[id] ?? id),
    termId: v.termId,
    termName: names.termName,
    lessonDates,
    firstLessonDate,
    week: lessonPlanWeek(firstLessonDate, names.termStartDate) ?? 0,
    templateVersion: names.templateVersion ?? 0,
    slotIds: [...v.slotIds],
    slotLabels: v.slotIds.map(
      (id) => names.slotLabels?.[id] ?? "Timetable slot",
    ),
  };
}

/** The body document for these values (the caller adds updatedAt). */
export function planBodyFields(
  v: PlanFormValues,
): Omit<LessonPlanBodyDocument, "updatedAt"> {
  return {
    objectives: filled(v.objectives),
    keyConcepts: filled(v.keyConcepts),
    priorKnowledge: v.priorKnowledge.trim(),
    activities: cleanActivities(v.activities),
    materials: filled(v.materials),
    links: cleanLinks(v.links),
    linked: [...v.linked],
    assessment: cleanAssessment(v.assessment),
    successCriteria: v.successCriteria.trim(),
    differentiation: {
      ready: v.differentiation.ready.trim(),
      nearReady: v.differentiation.nearReady.trim(),
      notReady: v.differentiation.notReady.trim(),
    },
    homework: {
      text: v.homework.trim(),
      ...(v.homeworkAssignment
        ? {
            assignmentId: v.homeworkAssignment.id,
            assignmentTitle: v.homeworkAssignment.title,
          }
        : {}),
    },
    notes: v.notes.trim(),
  };
}

/** Whether two sets of values differ, for the unsaved-changes guard. */
export const formsDiffer = (a: PlanFormValues, b: PlanFormValues) =>
  JSON.stringify(a) !== JSON.stringify(b);
