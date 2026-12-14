import { useMemo, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { formatBytes } from "@/lib/fileLimits";
import type { Submission } from "@/lib/assignmentDetailLogic";
import {
  submissionFileList,
  type SubmissionFile,
} from "@/lib/submissionUpload/uploadPlan";
import {
  downloadSubmissionFile,
  FILE_UNAVAILABLE_MESSAGE,
} from "@/lib/submissionUpload/submissionDownload";
import { SubmissionDownloadAll } from "./SubmissionDownloadAll";

// A submission's files, each with its size and, where the viewer may download it, a Download button
// (SUBMISSION_FILES_SPEC.md sections 11.3 and 12). Works for both shapes: files in chunks and the older inline file.
// With `downloadAllName` (teachers and parents, section 3), several files also get Download all, saved under that name.
export function SubmissionFiles({
  submission,
  canDownload,
  downloadAllName,
}: {
  submission: Submission;
  canDownload: boolean;
  downloadAllName?: string;
}) {
  const { user } = useAuth();
  const files = useMemo(() => submissionFileList(submission), [submission]);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async (file: SubmissionFile) => {
    setBusy(file.index);
    setError(null);
    try {
      if (!user) throw new Error(FILE_UNAVAILABLE_MESSAGE);
      await downloadSubmissionFile(user.uid, submission, file);
    } catch {
      setError(FILE_UNAVAILABLE_MESSAGE);
    } finally {
      setBusy(null);
    }
  };

  if (files.length === 0)
    return <p className="text-xs text-gray-600 dark:text-gray-300">No file.</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {files.map((file) => (
          <li
            key={file.index}
            className="flex items-center justify-between gap-4 text-sm"
          >
            <span className="min-w-0 break-words">
              {file.name}
              <span className="text-xs text-gray-600 dark:text-gray-300">
                {" "}
                · {formatBytes(file.size)}
              </span>
            </span>
            {canDownload && (
              <button
                type="button"
                onClick={() => void download(file)}
                disabled={busy !== null}
                aria-label={`Download ${file.name}`}
                className="shrink-0 min-h-11 text-xs font-medium px-3 py-1.5 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 active:bg-gray-100 dark:active:bg-gray-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy === file.index ? "Downloading…" : "Download"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {canDownload &&
        downloadAllName !== undefined &&
        submission.uploadId &&
        files.length > 1 && (
          <SubmissionDownloadAll
            submission={submission}
            uploadId={submission.uploadId}
            files={files}
            zipName={downloadAllName}
          />
        )}
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
