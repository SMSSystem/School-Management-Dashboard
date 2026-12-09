import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The student's paper review tour (EXAM_PAPER_REVIEW_SPEC.md §8.5, R28). It starts only from the review page's
// "Take a tour" button, which shows once the review is open and the student has a paper, so the heading, the score,
// the summary line with its filter, and the questions always exist. The notes show only when one applies, so they
// are explained in a centred step. Only a student reaches the page; any other role gets the heading alone.

const step = pageTourStep;

const HEADING = step(
  "Reviewing your paper",
  "Here you can look back at the exam you sat: each question, what you chose, and whether you got it right.",
  "#tour-exam-review-heading",
  "bottom-left",
);

const SCORE = step(
  "Your score",
  "Your score, out of the exam's total, with the percentage and your teacher's comment if they left one.",
  "#tour-exam-review-score",
  "bottom-left",
);

const NOTES = step(
  "Notes about your score",
  "Sometimes a note sits above the questions: your teacher marked the exam by hand, changed your score, or gave part marks for some incorrect answers. These explain why a score may differ from counting the questions.",
);

const SUMMARY = step(
  "Your results at a glance",
  "How many questions you got correct, incorrect or did not answer. Tick Show only incorrect and not answered to see just the questions to look at again.",
  "#tour-exam-review-summary",
  "bottom-left",
);

const QUESTIONS = step(
  "Each question",
  "Each question shows its text and any picture, with Your answer beside the options you chose and a word for how it went: Correct, Incorrect, Not answered, or Not marked. The correct answers and the points are not shown.",
  "#tour-exam-review-questions",
  "top-left",
);

/** The steps for this person's role. */
export function examReviewTourSteps(role: Role | null | undefined): Step[] {
  return role === "student"
    ? [HEADING, SCORE, NOTES, SUMMARY, QUESTIONS]
    : [HEADING];
}
