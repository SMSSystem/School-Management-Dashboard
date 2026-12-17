import { StatusBadge } from "./StatusBadge";
import type { Submission } from "@/lib/assignmentDetailLogic";
import type { ParentChild } from "@/hooks/useAssignmentParticipants";
import { SubmissionFiles } from "./SubmissionFiles";
import type { ChildGroupWork } from "@/hooks/useGroupWorkPanel";
import {
  asSubmission,
  PARENT_GROUP_FAILED_MESSAGE,
  parentChildView,
  PARENT_NOT_LISTED_MESSAGE,
  parentGroupLine,
  parentSubmittedText,
} from "@/lib/groupWorkPanel";

// A parent's view of their children's submissions on this assignment, with the files to download. Every linked child
// in the assignment's class (home or extra) who takes its subject is shown; with more than one, each is named. On a
// group assignment (GROUP_WORK_SPEC.md section 8, PR W2b2) a child in a group shows the group's name and size, never
// the other members' names (GW14), and the group's work, its sender named only when it is the child (GW23).
export function ParentSubmissionSection({
  linkedChildren,
  childGroups = null,
  loading,
  assignmentTitle,
}: {
  linkedChildren: readonly ParentChild[];
  /** Each child's group on a group assignment, by child id; null on an ordinary assignment. */
  childGroups?: Readonly<Record<string, ChildGroupWork>> | null;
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
            <ChildGroupWork
              child={child}
              group={childGroups?.[child.id]}
              assignmentTitle={assignmentTitle}
              several={several}
            />
            <ChildSubmission
              hidden={parentChildView(child, childGroups?.[child.id]) !== "own"}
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

// The child's group and its work. A group that handed in without the parent on its list is refused to them: the note
// says to ask the teacher (Update parents on the assignment page).
function ChildGroupWork({
  child,
  group,
  assignmentTitle,
  several,
}: {
  child: ParentChild;
  group: ChildGroupWork | undefined;
  assignmentTitle: string;
  several: boolean;
}) {
  const view = parentChildView(child, group);
  const line = group?.memberView ? (
    <p className="text-sm font-medium">{parentGroupLine(group.memberView)}</p>
  ) : null;
  if (view === "failed")
    return (
      <>
        {line}
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {PARENT_GROUP_FAILED_MESSAGE}
        </p>
      </>
    );
  if (view !== "group" || !group) return line;
  const work = group.groupWork;
  if (work.kind === "loading")
    return (
      <>
        {line}
        <p className="text-sm text-gray-400 italic">Loading…</p>
      </>
    );
  if (work.kind === "refused")
    return (
      <>
        {line}
        <p className="text-sm text-gray-700 dark:text-gray-200">
          {PARENT_NOT_LISTED_MESSAGE}
        </p>
      </>
    );
  if (work.kind === "none")
    return (
      <>
        {line}
        <p className="text-sm text-gray-400 italic">
          {several
            ? `${child.name}'s group hasn't submitted anything yet.`
            : "Your child's group hasn't submitted anything yet."}
        </p>
      </>
    );
  // "failed" is shown above (parentChildView); this is the group's work.
  if (work.kind !== "found") return line;
  return (
    <>
      {line}
      <p className="text-xs text-gray-600 dark:text-gray-300">
        {parentSubmittedText(work.submission, child)}
      </p>
      <ChildSubmission
        submission={asSubmission(work.submission)}
        downloadAllName={`${work.submission.groupName} - ${assignmentTitle}`}
        nobody=""
      />
    </>
  );
}

function ChildSubmission({
  submission,
  downloadAllName,
  nobody,
  hidden = false,
}: {
  submission: Submission | null;
  downloadAllName: string;
  nobody: string;
  /** The child hands in with their group, shown above instead. */
  hidden?: boolean;
}) {
  if (hidden) return null;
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
