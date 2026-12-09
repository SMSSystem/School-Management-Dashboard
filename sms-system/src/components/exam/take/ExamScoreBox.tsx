import type { ReactNode } from "react";
import type { scoreView } from "@/lib/examStudentLogic";

// A student's released score (EXAMS_FEATURE_SPEC.md §4.5): the marks, the percentage and the teacher's comment, with
// anything else the screen adds under it. Shared by the finished screen (announced as a status) and the review page.
export default function ExamScoreBox({
  score,
  announce = false,
  id,
  children,
}: {
  score: NonNullable<ReturnType<typeof scoreView>>;
  announce?: boolean;
  /** A target for a page's tour. */
  id?: string;
  children?: ReactNode;
}) {
  return (
    <div
      id={id}
      role={announce ? "status" : undefined}
      className="flex flex-col gap-1 rounded-md bg-green-50 p-4 dark:bg-green-900/20"
    >
      <p className="text-sm text-green-800 dark:text-green-200">Your score</p>
      <p className="text-2xl font-semibold text-green-900 dark:text-green-100">
        {score.text}
        {score.percent !== null && (
          <span className="ml-2 text-lg font-normal">({score.percent}%)</span>
        )}
      </p>
      {score.comment && (
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-green-900 dark:text-green-100">
          {score.comment}
        </p>
      )}
      {children}
    </div>
  );
}
