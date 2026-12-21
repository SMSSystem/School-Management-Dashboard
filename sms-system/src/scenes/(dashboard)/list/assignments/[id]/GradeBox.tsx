import type { Submission } from "@/lib/assignmentDetailLogic";

// The grade on graded work, for a student or a parent: the grade and the feedback. On a group graded Individually
// (GROUP_WORK_SPEC.md section 6, PR W3b2) the grade is the member's own, and `gradeNote` says why it isn't shown yet:
// loading, not there, or couldn't be read (groupWorkPanel.ts, memberWork).
export function GradeBox({
  submission,
}: {
  submission: Submission & { gradeNote?: string };
}) {
  if (submission.status !== "graded") return null;
  return (
    <div className="text-sm rounded-md bg-gray-50 dark:bg-gray-900 p-3">
      {submission.gradeNote ? (
        <p role="status" className="text-gray-600 dark:text-gray-300">
          {submission.gradeNote}
        </p>
      ) : (
        <>
          <p className="font-medium">
            Grade: {submission.grade} / {submission.maxGrade}
          </p>
          {submission.feedback && (
            <p className="text-gray-600 dark:text-gray-300 mt-1">
              {submission.feedback}
            </p>
          )}
        </>
      )}
    </div>
  );
}
