import { formatBytes } from "@/lib/fileLimits";
import {
  fileMilestone,
  filesSent,
  progressText,
} from "@/lib/submissionUpload/pickedFiles";
import type { SubmissionUploadState } from "@/hooks/useSubmissionUpload";
import { BUTTON } from "./uploadStyles";

// The overall progress bar while files are sent (SUBMISSION_FILES_SPEC.md sections 11.2 to 11.4). It grows with a
// transform and stays still when reduced motion is asked for. Its text reads "3 of 7 files, 40%".
export function UploadProgress({
  upload,
  sizes,
}: {
  upload: SubmissionUploadState;
  sizes: readonly number[];
}) {
  const { progress } = upload;
  const percent = progress?.totalBytes
    ? Math.floor((progress.sentBytes / progress.totalBytes) * 100)
    : 0;
  return (
    <div className="flex flex-col gap-1">
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={
          progress
            ? progressText(sizes, progress.sentBytes, progress.totalBytes)
            : "Preparing"
        }
        className="h-2 w-full max-w-md overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
      >
        <div
          className="h-full w-full origin-left bg-blue-600 transition-transform! duration-150! motion-reduce:transition-none! dark:bg-blue-400"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <span className="text-xs text-gray-600 dark:text-gray-300">
        {progress
          ? `Uploading… ${percent}%, ${formatBytes(progress.sentBytes)} of ${formatBytes(progress.totalBytes)}`
          : "Preparing…"}
      </span>
    </div>
  );
}

// The live region for milestones ("File 3 of 7 uploaded", "Your work was submitted.", "Upload cancelled…"), the last
// one in plain text, and an error with Retry when sending the same files again may help (section 11.3).
export function UploadMessages({
  upload,
  sizes,
  offline,
  onRetry,
}: {
  upload: SubmissionUploadState;
  sizes: readonly number[];
  offline: boolean;
  /** Null hides Retry: the student has changed the list since the failure, so Submit sends the new one. */
  onRetry: (() => void) | null;
}) {
  const sent =
    upload.sending && upload.progress
      ? filesSent(sizes, upload.progress.sentBytes)
      : 0;
  const announced =
    upload.sending && sent > 0
      ? fileMilestone(sent, sizes.length)
      : upload.notice;
  const showNotice =
    !upload.sending &&
    upload.notice &&
    upload.notice !== "Uploading" &&
    !upload.error;
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announced}
      </p>
      {showNotice && (
        <p className="text-xs text-gray-700 dark:text-gray-200">
          {upload.notice}
        </p>
      )}
      {upload.error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {upload.error}
          </p>
          {upload.canRetry && !offline && onRetry && (
            <button type="button" onClick={onRetry} className={BUTTON}>
              Retry
            </button>
          )}
        </div>
      )}
    </>
  );
}
