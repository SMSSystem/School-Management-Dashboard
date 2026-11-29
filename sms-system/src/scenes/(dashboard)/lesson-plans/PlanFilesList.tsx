import { useState } from "react";
import DownloadAllPanel from "@/components/recordFiles/DownloadAllPanel";
import { useAuth } from "@/lib/AuthContext";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { useRecordFilesDownloadAll } from "@/hooks/useRecordFilesDownloadAll";
import { formatFileSize } from "@/lib/documentUpload";
import {
  classifyPlanFileFailure,
  downloadPlanFile,
  loadPlanFile,
  planFileRecordId,
} from "@/lib/lessonPlanFileDownload";
import type { LessonPlanFile } from "@/types/lessonPlans";

// A plan's files on its page (LESSON_PLANS_FEATURE_SPEC.md section 11.3): each by name, downloaded on demand, and
// Download all, as a lesson note's files are. A large file counts against the school's download allowance.

const SEQUENTIAL_DOWNLOADS_ON =
  import.meta.env.VITE_SEQUENTIAL_DOWNLOADS === "true";

export default function PlanFilesList({
  planId,
  planTitle,
  files,
}: {
  planId: string;
  planTitle: string;
  files: readonly LessonPlanFile[];
}) {
  const { institutionId, user } = useAuth();
  const uid = user?.uid ?? null;
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const touchDevice = useMediaQuery("(pointer: coarse)");
  const mode = touchDevice ? "sequential" : "zip";
  const showDownloadAll =
    files.length > 1 && (!touchDevice || SEQUENTIAL_DOWNLOADS_ON);
  const downloadAll = useRecordFilesDownloadAll({
    uid,
    institutionId,
    recordId: planFileRecordId(planId),
    recordName: planTitle,
    zipFallbackName: "lesson-plan",
    files,
    loadFile: (file) =>
      loadPlanFile(uid ?? "", institutionId ?? "", planId, file),
    classify: classifyPlanFileFailure,
    open: showDownloadAll,
    mode,
  });
  useNavigationGuard(
    downloadAll.active,
    "A download is running. Leaving now stops it.",
  );

  if (files.length === 0) return null;
  const download = async (file: LessonPlanFile) => {
    if (!uid || !institutionId) return;
    setDownloadingId(file.id);
    setError(null);
    try {
      await downloadPlanFile(uid, institutionId, planId, file);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the file.",
      );
    } finally {
      setDownloadingId(null);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Files</h3>
      <ul className="flex flex-col gap-1">
        {files.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => void download(f)}
              disabled={downloadingId !== null}
              className="min-h-11 text-left text-sky-700 underline disabled:opacity-60 dark:text-sky-300 print:no-underline"
            >
              {f.fileName}
            </button>
            <span className="text-gray-600 dark:text-gray-300">
              {downloadingId === f.id ? "Downloading…" : formatFileSize(f.size)}
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {showDownloadAll && (
        <div className="print:hidden">
          <DownloadAllPanel download={downloadAll} mode={mode} />
        </div>
      )}
    </div>
  );
}
