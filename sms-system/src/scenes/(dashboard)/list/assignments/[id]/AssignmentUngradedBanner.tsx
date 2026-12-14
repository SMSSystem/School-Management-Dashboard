import { UngradedWorkBanner } from "@/components/UngradedWorkBanner";
import {
  canEditAssignment,
  type Submission,
} from "@/lib/assignmentDetailLogic";
import {
  isUngraded,
  reminderStage,
  termEndMs,
  ungradedBannerText,
} from "@/lib/ungradedReminder";

// The ungraded-work reminder above the roster (SUBMISSION_FILES_SPEC.md S28, section 8.1), for the people who grade.
// It is worked out from the submissions the page already listens to, so it reads nothing. Shown from 14 days before
// the term's end while anything is ungraded; there is no Dismiss button.
export function AssignmentUngradedBanner({
  assignment,
  submissionsByStudent,
  role,
  nowMs,
}: {
  assignment: object;
  submissionsByStudent: Record<string, Submission>;
  role: string | null;
  nowMs: number;
}) {
  if (!canEditAssignment(role)) return null;
  const endMs = termEndMs(assignment);
  const stage = reminderStage(endMs, nowMs);
  if (endMs === null || stage === null) return null;
  const count = Object.values(submissionsByStudent).filter((s) =>
    isUngraded(s.status),
  ).length;
  if (count === 0) return null;
  const { heading, body } = ungradedBannerText(count, endMs, stage);
  return (
    <UngradedWorkBanner
      stage={stage}
      heading={heading}
      body={body}
      headingLevel={3}
    />
  );
}
