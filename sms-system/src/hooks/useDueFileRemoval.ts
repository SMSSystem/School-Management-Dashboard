import { useEffect, useRef } from "react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import {
  canEditAssignment,
  type Assignment,
  type Submission,
} from "@/lib/assignmentDetailLogic";
import {
  dueForRemoval,
  dueGroupRemovals,
} from "@/lib/submissionUpload/fileRemoval";
import type { GroupSubmission } from "@/lib/groupRoster";
import { removeDueFiles } from "@/lib/submissionUpload/uploadCleanup";

// Removing files past their removal date when staff open an assignment (SUBMISSION_FILES_SPEC.md section 8, PR E1).
// It works from the submissions the page already listens to, so it reads nothing more. Each upload is tried once per
// page open, in the background, one at a time; one that fails is left for the next open or the sweep script. Run for
// the assignment's teacher, senior teachers and admins: the rules decide whether a senior teacher may act on it. Since
// PR W3b1 a group assignment's groups' submissions are checked too (GROUP_WORK_SPEC.md 16.3).
const NO_GROUPS: Readonly<Record<string, GroupSubmission>> = {};

export function useDueFileRemoval(
  assignmentId: string | undefined,
  assignment: Assignment | null,
  submissionsByStudent: Readonly<Record<string, Submission>>,
  groupSubmissions: Readonly<Record<string, GroupSubmission>> = NO_GROUPS,
): void {
  const { role, institutionId, user } = useAuth();
  const tried = useRef(new Set<string>());

  const mayRemove =
    canEditAssignment(role) &&
    (role !== "regular_teacher" || assignment?.teacherId === user?.uid);

  useEffect(() => {
    if (!mayRemove || !assignmentId || !institutionId || institutionId === "*")
      return;
    const now = Date.now();
    const due = [
      ...dueForRemoval(submissionsByStudent, now),
      ...dueGroupRemovals(groupSubmissions, now),
    ].filter((d) => !tried.current.has(d.uploadId));
    if (due.length === 0) return;
    for (const d of due) tried.current.add(d.uploadId);
    void removeDueFiles(db, { institutionId, assignmentId }, due);
  }, [
    mayRemove,
    assignmentId,
    institutionId,
    submissionsByStudent,
    groupSubmissions,
  ]);
}
