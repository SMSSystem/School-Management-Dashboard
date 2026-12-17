import { useRef, useState } from "react";
import type { Assignment } from "@/lib/assignmentDetailLogic";
import { DocumentValidationError } from "@/lib/documentUpload";
import { submitErrorMessage } from "@/lib/submissionChecks";
import { UPLOAD_FAILED_MESSAGE } from "@/lib/submissionUpload/uploadPlan";
import {
  submitAssignmentWork,
  UploadCancelledError,
  type SubmitAssignmentWorkParams,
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
  /** Handing in for the student's group (GROUP_WORK_SPEC.md section 5, PR W2b2): its view's members and parents. */
  group?: SubmitAssignmentWorkParams["group"];
};

/** The target for the signed-in student, or null while the page is loading or no school is chosen ("*"). */
export function uploadTarget(
  institutionId: string | null | undefined,
  assignment: Assignment | null | undefined,
  user: { uid: string } | null | undefined,
  displayName: string | null | undefined,
  group?: UploadTarget["group"],
): UploadTarget | null {
  if (!assignment || !institutionId || institutionId === "*" || !user)
    return null;
  return {
    institutionId,
    assignment,
    studentId: user.uid,
    studentName: displayName || user.uid,
    ...(group ? { group } : {}),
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
  /** The files Retry would send, while it can (the page offers Retry only while its list still holds them). */
  retryFiles: File[] | null;
  /** Sends the files; true once they are handed in (PR D1: the page then empties its list). */
  start: (files: File[]) => Promise<boolean>;
  cancel: () => void;
  /** Sends the last files again; true once they are handed in. */
  retry: () => Promise<boolean>;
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

  const start = async (files: File[]): Promise<boolean> => {
    if (!target || files.length === 0 || sending) return false;
    const { assignment } = target;
    if (!assignment.dueDateTimestamp) {
      setError(
        "This assignment is missing setup data required for submission — contact your teacher.",
      );
      return false;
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
        ...(target.group ? { group: target.group } : {}),
        signal: abort.signal,
        onProgress: setProgress,
      });
      setLastFiles(null);
      setNotice(SUBMITTED_NOTICE);
      return true;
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
    return false;
  };

  return {
    sending,
    progress,
    error,
    notice,
    canRetry: error === UPLOAD_FAILED_MESSAGE && lastFiles !== null,
    retryFiles: lastFiles,
    start,
    cancel: () => controller.current?.abort(),
    retry: async () => (lastFiles ? start(lastFiles) : false),
  };
}
