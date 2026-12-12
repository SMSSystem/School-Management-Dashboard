import { useRef, useState } from "react";
import type { Assignment } from "@/lib/assignmentDetailLogic";
import { DocumentValidationError } from "@/lib/documentUpload";
import { submitErrorMessage } from "@/lib/submissionChecks";
import { UPLOAD_FAILED_MESSAGE } from "@/lib/submissionUpload/uploadPlan";
import {
  submitAssignmentWork,
  UploadCancelledError,
  type UploadProgress,
} from "@/lib/submissionUpload/uploadWrites";

/** Not just "Submitted": the status badge already says that, and e2e specs find the badge by its exact text. */
const SUBMITTED_NOTICE = "Your work was submitted.";

/** Who is handing in work, and where. Null while the page is still loading them. */
export type UploadTarget = {
  institutionId: string;
  assignment: Assignment;
  studentId: string;
  studentName: string;
};

/** The target for the signed-in student, or null while the page is loading or no school is chosen ("*"). */
export function uploadTarget(
  institutionId: string | null | undefined,
  assignment: Assignment | null | undefined,
  user: { uid: string } | null | undefined,
  displayName: string | null | undefined,
): UploadTarget | null {
  if (!assignment || !institutionId || institutionId === "*" || !user)
    return null;
  return {
    institutionId,
    assignment,
    studentId: user.uid,
    studentName: displayName || user.uid,
  };
}

export type SubmissionUploadState = {
  sending: boolean;
  progress: UploadProgress | null;
  error: string | null;
  /** A short message for the polite live region: "Your work was submitted.", "Upload cancelled…" (section 11.3). */
  notice: string | null;
  /** The upload failed on the way and the same files can be sent again. */
  canRetry: boolean;
  start: (files: File[]) => Promise<void>;
  cancel: () => void;
  retry: () => void;
};

/**
 * A student's submission upload (SUBMISSION_FILES_SPEC.md sections 5 and 11, PR C1): progress, Cancel between chunks,
 * and Retry with the same files after a failure.
 */
export function useSubmissionUpload(
  target: UploadTarget | null,
): SubmissionUploadState {
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastFiles, setLastFiles] = useState<File[] | null>(null);
  const controller = useRef<AbortController | null>(null);

  const start = async (files: File[]) => {
    if (!target || files.length === 0 || sending) return;
    const { assignment } = target;
    if (!assignment.dueDateTimestamp) {
      setError(
        "This assignment is missing setup data required for submission — contact your teacher.",
      );
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setLastFiles(files);
    setError(null);
    setNotice("Uploading");
    setProgress(null);
    setSending(true);
    try {
      await submitAssignmentWork({
        institutionId: target.institutionId,
        assignmentId: assignment.id,
        studentId: target.studentId,
        studentName: target.studentName,
        classId: assignment.classId,
        termId: assignment.termId,
        termEndAt: assignment.termEndAt,
        assignmentDueDate: assignment.dueDate,
        dueDateTimestamp: assignment.dueDateTimestamp,
        submissionsCloseAt: assignment.submissionsCloseAt,
        files,
        signal: abort.signal,
        onProgress: setProgress,
      });
      setLastFiles(null);
      setNotice(SUBMITTED_NOTICE);
    } catch (err) {
      if (err instanceof UploadCancelledError) {
        setNotice(err.message);
        setLastFiles(null);
      } else {
        setNotice(null);
        setError(
          err instanceof DocumentValidationError
            ? err.message
            : submitErrorMessage(err),
        );
      }
    } finally {
      controller.current = null;
      setSending(false);
      setProgress(null);
    }
  };

  return {
    sending,
    progress,
    error,
    notice,
    canRetry: error === UPLOAD_FAILED_MESSAGE && lastFiles !== null,
    start,
    cancel: () => controller.current?.abort(),
    retry: () => {
      if (lastFiles) void start(lastFiles);
    },
  };
}
