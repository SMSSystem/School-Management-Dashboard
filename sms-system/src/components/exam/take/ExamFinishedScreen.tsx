import { Link } from "react-router-dom";
import type { scoreView } from "@/lib/examStudentLogic";
import { formatExamDateTime } from "@/lib/examDateTime";
import { reviewHref, type ReviewEntry } from "@/lib/examReview";
import ExamScoreBox from "./ExamScoreBox";

export type FinishedKind =
  | "submitted"
  | "timeout"
  | "late"
  | "missed"
  | "closed";

// The outcomes that come from the clock running out; each says so in a heading while no score is released.
const TIME_BASED: readonly FinishedKind[] = ["timeout", "late", "missed"];

const MESSAGES: Record<FinishedKind, string> = {
  submitted:
    "Submitted. Your result will be shown here when your teacher releases it.",
  timeout:
    "Your answers were submitted. Your result will be shown here when your teacher releases it.",
  late: "Your time ran out before your answers could be sent. The answers saved at your last save are kept. Tell your teacher.",
  missed:
    "Your time for this exam has ended. The answers saved before then are kept, and your teacher will mark the exam.",
  closed: "This exam has closed, and you did not start it.",
};

// After the attempt (EXAMS_FEATURE_SPEC.md §4.5): what happened, and once a score has been released the score, the
// percentage and the teacher's comment. Never the questions, the answers or the key here: once the review is open
// (EXAM_PAPER_REVIEW_SPEC.md §6, §8.4) a link leads to the student's review, and before that it says when it opens.
export default function ExamFinishedScreen({
  kind,
  title,
  subtitle,
  score,
  examId,
  review = null,
}: {
  kind: FinishedKind;
  title: string;
  subtitle: string;
  score: ReturnType<typeof scoreView>;
  examId?: string;
  /** The student's review of their paper: open, opening later, or none (review off, or no release time). */
  review?: ReviewEntry;
}) {
  return (
    <div className="m-4 flex max-w-2xl flex-col gap-4 rounded-md bg-white p-5 dark:bg-gray-800">
      <Link
        to="/dashboard/list/exams"
        className="text-sm text-sky-700 hover:underline dark:text-sky-300"
      >
        ← Back to exams
      </Link>
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
      </div>
      {score ? (
        <ExamScoreBox score={score} announce>
          {review && examId && (
            review.open ? (
              <Link
                to={reviewHref(examId)}
                className="mt-2 inline-flex min-h-11 w-fit items-center rounded-md bg-white px-3 text-sm font-medium text-green-900 underline ring-1 ring-green-300 hover:bg-green-100 md:min-h-0 md:py-1.5 dark:bg-gray-900 dark:text-green-100"
              >
                Review your paper
              </Link>
            ) : (
              <p className="mt-1 text-sm text-green-900 dark:text-green-100">
                You can review your paper from {formatExamDateTime(review.opensAtMs)}.
              </p>
            )
          )}
        </ExamScoreBox>
      ) : (
        // "Time's up!" is a real heading, so a screen reader announces it as one; the box still reads both out.
        <div
          role="status"
          className="rounded-md bg-sky-50 p-4 text-sm text-sky-900 dark:bg-sky-900/20 dark:text-sky-100"
        >
          {TIME_BASED.includes(kind) && (
            <h2 className="text-lg font-semibold">Time&apos;s up!</h2>
          )}
          <p>{MESSAGES[kind]}</p>
        </div>
      )}
    </div>
  );
}
