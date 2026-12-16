import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The exam results page's tour (EXAM_PAPER_REVIEW_SPEC.md §8.5, R28). It starts only from the page's "Take a tour"
// button, which shows once the results and the class list have loaded, so the heading, the summary, the toolbar and the
// table always exist. What shows only sometimes or on another page (View paper on a row with a paper, Turn on review,
// a student's paper and its Download PDF) is explained in a centred step. Nothing hidden on a phone is a target: the
// whole toolbar is, with its More menu. The steps come from the role alone, as useTourSteps builds every tour.

const step = pageTourStep;

const HEADING = step(
  "Exam results",
  "The exam's title, class and subject, with its status. Everything about how the class did, and each student's paper, starts here.",
  "#tour-exam-results-heading",
  "bottom-left",
);

const SUMMARY = step(
  "The summary",
  "How many students started, submitted and were graded, how many scores are released or still waiting, the average, lowest and highest score, and how many writes the grading still needs against the free plan's daily limit.",
  "#tour-exam-results-summary",
  "bottom-left",
);

const TOOLBAR = {
  staff: step(
    "What you can do",
    "Grade now marks the submitted attempts, Release shows the graded scores to students, Export CSV downloads the results, Download all papers (PDF) saves every student's paper in one file, and Finalize exam closes the exam for good. Which buttons show depends on the exam's stage; after Finalize only the exports and Refresh are left. On a phone most of these are under More.",
    "#tour-exam-results-toolbar",
    "bottom-left",
  ),
  spectator: step(
    "What you can do",
    "Export CSV downloads the results, Show question difficulty shows how many students got each question right, and Refresh reads the latest results. You can view everything here but not change it.",
    "#tour-exam-results-toolbar",
    "bottom-left",
  ),
};

// Centred: the button shows only to those who run the exam, and not once its term is completed
// (EXAMS_IN_GRADEBOOK_SPEC.md, PR EG-D).
const GRADEBOOK = step(
  "The Gradebook",
  "Put in Gradebook, beside the status, sends this exam's released scores to a Gradebook column: an empty column, its own column, or the Exams column that averages the class's exams. Once it's in one, Change Gradebook choice moves the scores or takes them out, and says first what will change. It closes when the term is completed. For an exam in the Exams column, a student who never started can be marked Excused, so the exam doesn't count in their average.",
);

const TABLE = {
  staff: step(
    "Each student",
    "Each row shows where a student stands and their score. From a row you can enter or change a score, give extra time, re-grade, see when they left the exam page, and View paper.",
    "#tour-exam-results-table",
    "top-left",
  ),
  spectator: step(
    "Each student",
    "Each row shows where a student stands, their score and when they left the exam page. View paper opens their paper.",
    "#tour-exam-results-table",
    "top-left",
  ),
};

const PAPER = {
  staff: step(
    "A student's paper",
    "View paper shows each question, the options the student chose, the correct answer and the points. Previous student and Next student go through the class. Download PDF saves that paper, and every download is recorded in the audit log.",
  ),
  spectator: step(
    "A student's paper",
    "View paper shows each question, the options the student chose, the correct answer and the points. Previous student and Next student go through the class.",
  ),
};

const REVIEW = step(
  "Students reviewing their paper",
  "New online exams let each student review their own paper once their score is released and the exam closed two hours ago: their choices and whether each was correct, never the correct answers. For an older exam, Turn on review switches it on; it can't be turned off, and it is greyed out when the exam was finalized before papers were kept.",
);

/** The steps for this person's role. */
export function examResultsTourSteps(role: Role | null | undefined): Step[] {
  switch (role) {
    case "institution_admin":
    case "senior_teacher":
    case "regular_teacher":
      return [
        HEADING,
        SUMMARY,
        TOOLBAR.staff,
        GRADEBOOK,
        TABLE.staff,
        PAPER.staff,
        REVIEW,
      ];
    case "spectator":
      return [
        HEADING,
        SUMMARY,
        TOOLBAR.spectator,
        TABLE.spectator,
        PAPER.spectator,
      ];
    default:
      return [HEADING];
  }
}
