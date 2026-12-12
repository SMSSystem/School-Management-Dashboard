import { useEffect, useRef } from "react";
import { StatusBadge } from "./StatusBadge";
import { SubmissionFiles } from "./SubmissionFiles";
import type { Submission } from "@/lib/assignmentDetailLogic";
import { closingDayLabel, submitBlockedReason } from "@/lib/submissionChecks";
import { formatBytes, limitMb, SUBMISSION_FILE_BYTES } from "@/lib/fileLimits";
import { useOffline } from "@/hooks/useOffline";
import { submissionFileList } from "@/lib/submissionUpload/uploadPlan";
import type { SubmissionUploadState } from "@/hooks/useSubmissionUpload";

// The size of everything handed in, in either shape (the spec's e2e 08 reads "Attempt N ·" from this line).
const submittedBytes = (submission: Submission): number =>
  submissionFileList(submission).reduce((sum, file) => sum + file.size, 0);

const BUTTON =
  "min-h-11 text-xs font-medium px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 disabled:cursor-not-allowed";

// A student's own submission, with the file picker to submit or resubmit, the upload's progress, Cancel and Retry
// (SUBMISSION_FILES_SPEC.md sections 11.2–11.4, PR C1). The picker is off, with the reason, once the assignment has
// closed (S14), the work is graded (S19), all attempts are used, or the device is offline; the rules refuse those
// writes anyway.
export function StudentSubmissionSection({
  mySubmission,
  closeAtMs,
  upload,
}: {
  mySubmission: Submission | null;
  /** The assignment's closing time (submissionsCloseAt), when stored. */
  closeAtMs: number | undefined;
  upload: SubmissionUploadState;
}) {
  const offline = useOffline();
  const pickerButton = useRef<HTMLLabelElement>(null);
  const blocked = submitBlockedReason({
    status: mySubmission?.status,
    attempts: mySubmission?.currentAttemptNumber,
    closeAtMs,
    nowMs: Date.now(),
  });
  const closeLabel = closeAtMs !== undefined ? closingDayLabel(closeAtMs) : null;
  // After Cancel, focus goes back to the picker once it is shown again (section 11.3); during the upload it isn't there.
  const focusPickerNext = useRef(false);
  const onCancel = () => {
    focusPickerNext.current = true;
    upload.cancel();
  };
  useEffect(() => {
    if (!upload.sending && focusPickerNext.current) {
      focusPickerNext.current = false;
      pickerButton.current?.focus();
    }
  }, [upload.sending]);

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Your Submission</h2>
      {mySubmission ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-gray-600 dark:text-gray-300">
              Attempt {mySubmission.currentAttemptNumber} · {formatBytes(submittedBytes(mySubmission))}
            </span>
            <StatusBadge status={mySubmission.status} />
          </div>
          <SubmissionFiles submission={mySubmission} canDownload={false} />
          {mySubmission.status === "graded" && (
            <div className="text-sm rounded-md bg-gray-50 dark:bg-gray-900 p-3">
              <p className="font-medium">
                Grade: {mySubmission.grade} / {mySubmission.maxGrade}
              </p>
              {mySubmission.feedback && <p className="text-gray-600 dark:text-gray-300 mt-1">{mySubmission.feedback}</p>}
            </div>
          )}
          {mySubmission.status === "returned" && !blocked && closeLabel && (
            <p className="text-sm text-gray-700 dark:text-gray-200">
              Your teacher returned this work. You can resubmit until {closeLabel}.
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-gray-600 dark:text-gray-300 italic">You haven't submitted anything yet.</p>
      )}

      {blocked ? (
        <p className="text-xs text-gray-600 dark:text-gray-300">{blocked}</p>
      ) : upload.sending ? (
        <UploadProgress upload={upload} onCancel={onCancel} />
      ) : (
        <SubmitPicker
          label={mySubmission ? "Resubmit" : "Submit work"}
          offline={offline}
          closeLabel={closeLabel}
          pickerButton={pickerButton}
          onPick={(files) => void upload.start(files)}
        />
      )}
      <UploadMessages upload={upload} offline={offline} />
    </div>
  );
}

// The upload's progress bar and Cancel (section 11.2). The bar grows with a transform, and stays still when reduced
// motion is asked for (11.4).
function UploadProgress({ upload, onCancel }: { upload: SubmissionUploadState; onCancel: () => void }) {
  const { progress } = upload;
  const percent = progress?.totalBytes ? Math.floor((progress.sentBytes / progress.totalBytes) * 100) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={
          progress ? `${percent}%, ${formatBytes(progress.sentBytes)} of ${formatBytes(progress.totalBytes)}` : "Preparing"
        }
        className="h-2 w-full max-w-md overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
      >
        <div
          className="h-full w-full origin-left bg-blue-600 dark:bg-blue-400 transition-transform duration-150 motion-reduce:transition-none"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-600 dark:text-gray-300">{progress ? `Uploading… ${percent}%` : "Preparing…"}</span>
        <button type="button" onClick={onCancel} className={BUTTON}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// The file picker, styled as a button and reachable by keyboard, with the limits and the closing time.
function SubmitPicker({
  label,
  offline,
  closeLabel,
  pickerButton,
  onPick,
}: {
  label: string;
  offline: boolean;
  closeLabel: string | null;
  pickerButton: React.RefObject<HTMLLabelElement | null>;
  onPick: (files: File[]) => void;
}) {
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    onPick(files);
  };
  return (
    <>
      <label
        ref={pickerButton}
        tabIndex={offline ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.currentTarget.querySelector("input")?.click();
          }
        }}
        className={`self-start inline-flex items-center ${offline ? "pointer-events-none opacity-60" : "cursor-pointer"} ${BUTTON}`}
      >
        {label}
        <input
          type="file"
          accept=".pdf,.docx,.pptx,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={onChange}
          disabled={offline}
        />
      </label>
      <p className="text-xs text-gray-600 dark:text-gray-300">
        {offline
          ? "Submitting needs a connection. Try again when you're back online."
          : `PDF, Word, PowerPoint or a photo (JPEG, PNG or WEBP), up to ${limitMb(SUBMISSION_FILE_BYTES)} MB.`}
      </p>
      {closeLabel && <p className="text-xs text-gray-600 dark:text-gray-300">Closes on {closeLabel} at 11:59 pm Jamaica time.</p>}
    </>
  );
}

// The live region for milestones, the last milestone in plain text, and an error with Retry when it may help (11.3).
function UploadMessages({ upload, offline }: { upload: SubmissionUploadState; offline: boolean }) {
  const showNotice = !upload.sending && upload.notice && upload.notice !== "Uploading" && !upload.error;
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {upload.notice}
      </p>
      {showNotice && <p className="text-xs text-gray-700 dark:text-gray-200">{upload.notice}</p>}
      {upload.error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {upload.error}
          </p>
          {upload.canRetry && !offline && (
            <button type="button" onClick={upload.retry} className={BUTTON}>
              Retry
            </button>
          )}
        </div>
      )}
    </>
  );
}
