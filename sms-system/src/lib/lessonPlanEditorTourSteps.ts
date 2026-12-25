import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The lesson plan editor's tour (LESSON_PLANS_FEATURE_SPEC.md section 12, owner's LP4 choice of a second tour). It is
// started by the editor's "Take a tour" button, never by itself, and it never fills in, saves or leaves the form. It
// spotlights only the parts the editor always draws; the timetable slots (shown once a subject and term are chosen)
// and the homework assignment (inside Homework, which a school template can hide) are explained in centred steps.
// Only authors open the editor, so the steps differ by role only in how a plan is finished.

const step = pageTourStep;

const SCOPE = step(
  "What the plan is for",
  "Give the plan a title, then choose the subject first: the classes offered are the ones you teach it to (up to 5). Then choose the term or time block.",
  "#tour-plan-editor-scope",
  "bottom-left",
);

const DATES = step(
  "Lesson dates",
  "Add the dates the lesson is taught (up to 10); the week is worked out from the first. A warning appears under a date that is outside the term or time block, on a holiday or on a day it doesn't meet, or where a class's session was moved, postponed or cancelled. A date a session was moved to, or added on, counts as a lesson day. Warnings never stop you saving.",
  "#tour-plan-editor-dates",
  "bottom-left",
);

const SLOTS = step(
  "Timetable slots",
  "Once the subject and term are chosen, your timetable slots for them are offered under the dates. Ticking them is optional: the editor then also warns when a date isn't on a slot's day. A slot no longer in the timetable stays listed so you can untick it.",
);

const ACTIVITIES = step(
  "Activities and minutes",
  "Add each activity with its phase and minutes. The total shows below, with a note when it runs longer than the chosen slot.",
  "#tour-plan-editor-activities",
  "bottom-left",
);

const RESOURCES = step(
  "Resources",
  "List materials and web links, add files (up to 12, 15 MB in all, kept on this page until you save), and link your lesson notes, assignments, rubrics or exams.",
  "#tour-plan-editor-resources",
  "bottom-left",
);

const HOMEWORK = step(
  "Homework",
  "Under Homework you can also choose the assignment it is. Your school's template may rename or hide some sections.",
);

// A regular teacher's plan is reviewed by their head of department or an administrator; a senior teacher's own plan
// only by an administrator.
const SUBMIT_TEXT = (reviewer: string) =>
  `Save draft keeps working on it; Save and submit for review sends it to ${reviewer}. Saving needs the internet, and your typing is kept on this tab if the page reloads.`;

const SAVE = {
  regular: step(
    "Saving",
    SUBMIT_TEXT("your head of department or an administrator"),
    "#tour-plan-editor-save",
    "top-left",
  ),
  senior: step(
    "Saving",
    SUBMIT_TEXT("an administrator"),
    "#tour-plan-editor-save",
    "top-left",
  ),
  admin: step(
    "Saving",
    "Save draft keeps working on it; Save and mark ready finishes your plan, with no review. Saving needs the internet, and your typing is kept on this tab if the page reloads.",
    "#tour-plan-editor-save",
    "top-left",
  ),
};

/** The steps for this person's role. */
export function lessonPlanEditorTourSteps(
  role: Role | null | undefined,
): Step[] {
  const save =
    role === "institution_admin"
      ? SAVE.admin
      : role === "senior_teacher"
        ? SAVE.senior
        : SAVE.regular;
  return [SCOPE, DATES, SLOTS, ACTIVITIES, RESOURCES, HOMEWORK, save];
}
