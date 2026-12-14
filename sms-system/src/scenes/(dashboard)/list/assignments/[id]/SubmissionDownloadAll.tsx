import { useMemo } from "react";
import DownloadAllPanel from "@/components/recordFiles/DownloadAllPanel";
import { useRecordFilesDownloadAll } from "@/hooks/useRecordFilesDownloadAll";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useAuth } from "@/lib/AuthContext";
import type { Submission } from "@/lib/assignmentDetailLogic";
import {
  classifySubmissionFileFailure,
  loadSubmissionFile,
  SubmissionFileMissingError,
} from "@/lib/submissionUpload/submissionDownload";
import {
  noDownloadGate,
  submissionBulkId,
  submissionFileLedger,
  submissionRecordId,
} from "@/lib/submissionUpload/submissionDownloadLedger";
import {
  cleanFileName,
  type SubmissionFile,
} from "@/lib/submissionUpload/uploadPlan";

// Phones and tablets save one file at a time, which is on only where it has been tested (the same switch as lesson
// notes, LessonNoteViewModal.tsx). Each file's own Download button always works.
const SEQUENTIAL_DOWNLOADS_ON =
  import.meta.env.VITE_SEQUENTIAL_DOWNLOADS === "true";

// Download all for a submission with several files, for teachers and parents (SUBMISSION_FILES_SPEC.md sections 3 and
// 5.2): one zip on a computer, one file at a time on a phone. Files come from this device's encrypted copies where it
// has them, so a second run costs no reads; there is no monthly RTDB limit to check.
export function SubmissionDownloadAll({
  submission,
  uploadId,
  files,
  zipName,
}: {
  submission: Submission;
  uploadId: string;
  files: readonly SubmissionFile[];
  zipName: string;
}) {
  const { institutionId, user } = useAuth();
  const uid = user?.uid ?? null;
  const touchDevice = useMediaQuery("(pointer: coarse)");
  const mode = touchDevice ? "sequential" : "zip";
  const store = useMemo(() => submissionFileLedger(uploadId), [uploadId]);
  const bulk = useMemo(
    () =>
      files.map((file) => ({
        id: submissionBulkId(file.index),
        fileName: cleanFileName(file.name, file.mimeType),
        size: file.size,
      })),
    [files],
  );
  const download = useRecordFilesDownloadAll({
    uid,
    institutionId,
    recordId: submissionRecordId(uploadId),
    recordName: zipName,
    zipFallbackName: "submission",
    files: bulk,
    loadFile: async (entry) => {
      const file = files.find((f) => submissionBulkId(f.index) === entry.id);
      if (!file || !uid) throw new SubmissionFileMissingError();
      return loadSubmissionFile(uid, { ...submission, uploadId }, file);
    },
    classify: classifySubmissionFileFailure,
    open: true,
    mode,
    gate: noDownloadGate,
    store,
  });
  if (touchDevice && !SEQUENTIAL_DOWNLOADS_ON) return null;
  return <DownloadAllPanel download={download} mode={mode} />;
}
