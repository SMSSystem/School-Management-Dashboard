import { StatusBadge } from "./StatusBadge";
import type { Submission } from "@/lib/assignmentDetailLogic";
import type { ParentChild } from "@/hooks/useAssignmentParticipants";
import { SubmissionFiles } from "./SubmissionFiles";

// A parent's view of their children's submissions on this assignment, with the files to download. Every linked child
// in the assignment's class (home or extra) who takes its subject is shown; with more than one, each is named.
export function ParentSubmissionSection({
  linkedChildren,
  loading,
  assignmentTitle,
}: {
  linkedChildren: readonly ParentChild[];
  /** True until the page knows which children are on the assignment. */
  loading: boolean;
  assignmentTitle: string;
}) {
  const several = linkedChildren.length > 1;
  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {several ? "Your Children's Submissions" : "Your Child's Submission"}
      </h2>
      {loading ? (
        <p className="text-sm text-gray-400 italic">Loading…</p>
      ) : linkedChildren.length === 0 ? (
        <p className="text-sm text-gray-400 italic">
          No linked child found in this assignment's class.
        </p>
      ) : (
        linkedChildren.map((child) => (
          <section
            key={child.id}
            aria-label={several ? `${child.name}'s submission` : undefined}
            className="flex flex-col gap-2"
          >
            {several && (
              <h3 className="text-base font-semibold">
                {child.name}'s submission
              </h3>
            )}
            <ChildSubmission
              submission={child.submission}
              downloadAllName={`${child.submission?.studentName ?? child.name} - ${assignmentTitle}`}
              nobody={
                several
                  ? `${child.name} hasn't submitted anything yet.`
                  : "Your child hasn't submitted anything yet."
              }
            />
          </section>
        ))
      )}
    </div>
  );
}

function ChildSubmission({
  submission,
  downloadAllName,
  nobody,
}: {
  submission: Submission | null;
  downloadAllName: string;
  nobody: string;
}) {
  if (!submission)
    return <p className="text-sm text-gray-400 italic">{nobody}</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <StatusBadge status={submission.status} />
      </div>
      <SubmissionFiles
        submission={submission}
        canDownload
        downloadAllName={downloadAllName}
      />
      {submission.status === "graded" && (
        <div className="text-sm rounded-md bg-gray-50 dark:bg-gray-900 p-3">
          <p className="font-medium">
            Grade: {submission.grade} / {submission.maxGrade}
          </p>
          {submission.feedback && (
            <p className="text-gray-600 dark:text-gray-300 mt-1">
              {submission.feedback}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
