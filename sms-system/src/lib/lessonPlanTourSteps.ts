import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The Lesson Plans list's tour (LESSON_PLANS_FEATURE_SPEC.md section 12). It is started by the list's "Take a tour"
// button, never by itself, and it never opens a dialog, changes page or asks anyone to act. It spotlights only what is
// always on the list once it has loaded (the button shows only then); what lives on a plan's own page (Submit, Mark
// reviewed, Duplicate, the reflection) or shows only sometimes (the outdated warning) is explained in a centred step.
// The steps come from the role alone, because useTourSteps builds every tour from the role.

const step = pageTourStep;

const HEADING = step(
  "Lesson Plans",
  "A lesson plan is your roadmap for one lesson: what students will learn, the activities and their minutes, resources, how learning is checked, and homework. Each plan has a status that moves from Draft to Reviewed.",
  "#tour-lesson-plans-heading",
  "bottom-left",
);

// The whole heading row, which spans the screen, so the card fits a phone, where the buttons wrap under the heading.
const ACTIONS = {
  author: step(
    "Writing a plan",
    "New plan opens the editor. The editor has its own Take a tour button that walks through the form.",
    "#tour-lesson-plans-actions",
    "bottom-left",
  ),
  admin: step(
    "Writing a plan and the school's settings",
    "New plan opens the editor, which has its own Take a tour. School template renames the sections of every plan and hides the optional ones. Outdated plans checks one term or time block at a time, so you can confirm the plans that are still current.",
    "#tour-lesson-plans-actions",
    "bottom-left",
  ),
};

const TABS = {
  admin: step(
    "Which plans",
    "My plans holds your own. To review lists the plans waiting for a review, and its count shows here, in the sidebar and on Home. All plans shows every plan in the school.",
    "#tour-lesson-plans-tabs",
    "bottom-left",
  ),
  senior: step(
    "Which plans",
    "My plans holds your own. To review lists your department's plans waiting for a review, and its count shows here, in the sidebar and on Home. My department shows your regular teachers' plans.",
    "#tour-lesson-plans-tabs",
    "bottom-left",
  ),
};

const FILTERS = step(
  "Finding a plan",
  "Search by title, subject, class or teacher, and filter by term, week, subject, class and status. The list keeps your search and filters while you open plans.",
  "#tour-lesson-plans-filters",
  "bottom-left",
);

const LIST = step(
  "The list",
  "Each plan shows its subject, classes, first lesson date and week, with a status chip. An Outdated label means its term has ended, it was written with an older template, or it hasn't been updated for a year. Open a plan to read, print or change it.",
  "#tour-lesson-plans-list",
  "bottom-left",
);

// Who reviews: a regular teacher's plan goes to their head of department or an administrator; a senior teacher's own
// plan only to an administrator (firestore.rules' seniorTeacherMayActOnLessonPlanData covers regular teachers' plans).
const STATUSES_TEXT = (reviewer: string) =>
  `On a plan's page, Save and submit for review sends a draft to ${reviewer}, and a submitted plan is locked. Withdraw takes it back before it is reviewed. A returned plan shows the reviewer's comment; edit it and submit it again.`;

const STATUSES = {
  regular: step(
    "From draft to reviewed",
    STATUSES_TEXT("your head of department or an administrator"),
  ),
  senior: step("From draft to reviewed", STATUSES_TEXT("an administrator")),
};

const READY = step(
  "Your own plans",
  "An administrator's own plan needs no review: Save and mark ready finishes it.",
);

const PLAN_PAGE = step(
  "On a plan's page",
  "Duplicate starts a new plan from any plan you can open, without its dates, timetable slots or homework assignment. Print prints only the plan, in light colours. A PDF's or photo's name opens it here to read; Download saves a file to your device, one at a time or all together. A linked assignment opens its own page; linked lesson notes, rubrics and exams open their lists.",
);

const REFLECTION = step(
  "The reflection",
  "From the first lesson date, write a reflection at the end of the plan's page: what worked and what to change next time. Reviewers and administrators can read it.",
);

const REVIEWING = step(
  "Reviewing",
  "Open a plan under To review and choose Mark reviewed, with an optional note, or Return with comment, which needs a comment telling the author what to change.",
);

const OUTDATED = step(
  "Outdated plans",
  "When plans in the list may be outdated, a warning appears above it with a link to Outdated plans. Confirming a plan there clears the label; nothing else about the plan changes.",
);

const READ_ONLY = step(
  "Reading plans",
  "Open any plan to read its sections, links and reflection, or print it. A PDF's or photo's name opens it to read on the page. Nothing here can be changed from your account.",
);

/** The steps for this person's role. */
export function lessonPlanTourSteps(role: Role | null | undefined): Step[] {
  switch (role) {
    case "institution_admin":
      return [
        HEADING,
        ACTIONS.admin,
        TABS.admin,
        FILTERS,
        LIST,
        READY,
        REVIEWING,
        OUTDATED,
        PLAN_PAGE,
        REFLECTION,
      ];
    case "senior_teacher":
      return [
        HEADING,
        ACTIONS.author,
        TABS.senior,
        FILTERS,
        LIST,
        STATUSES.senior,
        REVIEWING,
        PLAN_PAGE,
        REFLECTION,
      ];
    case "regular_teacher":
      return [
        HEADING,
        ACTIONS.author,
        FILTERS,
        LIST,
        STATUSES.regular,
        PLAN_PAGE,
        REFLECTION,
      ];
    case "spectator":
      return [HEADING, FILTERS, LIST, READ_ONLY];
    default:
      return [HEADING];
  }
}
