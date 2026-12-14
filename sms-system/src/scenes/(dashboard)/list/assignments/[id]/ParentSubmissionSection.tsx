import { StatusBadge } from "./StatusBadge";
import type { Submission } from "@/lib/assignmentDetailLogic";
import { SubmissionFiles } from "./SubmissionFiles";

// A parent's view of their child's submission in this assignment's class, with its files to download.
export function ParentSubmissionSection({
  childId,
  childSubmission,
  assignmentTitle,
}: {
  childId: string | null;
  childSubmission: Submission | null;
  assignmentTitle: string;
}) {
  return (
      <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your Child's Submission</h2>
        {!childId ? (
          <p className="text-sm text-gray-400 italic">
            No linked child found in this assignment's class.
          </p>
        ) : childSubmission ? (
          <div className="flex flex-col gap-2">
            <div className="flex justify-end">
              <StatusBadge status={childSubmission.status} />
            </div>
            <SubmissionFiles
              submission={childSubmission}
              canDownload
              downloadAllName={`${childSubmission.studentName} - ${assignmentTitle}`}
            />
            {childSubmission.status === "graded" && (
              <div className="text-sm rounded-md bg-gray-50 dark:bg-gray-900 p-3">
                <p className="font-medium">
                  Grade: {childSubmission.grade} / {childSubmission.maxGrade}
                </p>
                {childSubmission.feedback && (
                  <p className="text-gray-600 dark:text-gray-300 mt-1">{childSubmission.feedback}</p>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-400 italic">Your child hasn't submitted anything yet.</p>
        )}
      </div>
  );
}
