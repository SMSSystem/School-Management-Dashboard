import { useState } from "react";
import { Download } from "lucide-react";
import DownloadAllPanel from "@/components/recordFiles/DownloadAllPanel";
import { useAuth } from "@/lib/AuthContext";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { useRecordFilesDownloadAll } from "@/hooks/useRecordFilesDownloadAll";
import { formatBytes } from "@/lib/fileLimits";
import {
  classifyPlanFileFailure,
  downloadPlanFile,
  loadPlanFile,
  planFileRecordId,
} from "@/lib/lessonPlanFileDownload";
import type { LessonPlanFile } from "@/types/lessonPlans";
import { useDocumentViewer } from "@/components/documentViewer/useDocumentViewer";
import {
  canViewRecordedType,
  viewerFilesFrom,
} from "@/lib/documentViewer/viewerLogic";

// A plan's files on its page (LESSON_PLANS_FEATURE_SPEC.md section 11.3): each by name, downloaded on demand, and
// Download all, as a lesson note's files are. A large file counts against the school's download allowance.
// A PDF's or photo's name opens it in the document viewer (DOCUMENT_VIEWER_SPEC.md, DV33), then its size and its own
// Download; any other file's name is plain text beside Download. Viewing never marks a file downloaded (DV5).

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
  // The viewer reads each file as Download does, through the same loader and this device's copy.
  const viewer = useDocumentViewer();
  const viewable = viewerFilesFrom(files, (file) => ({
    load: () => loadPlanFile(uid ?? "", institutionId ?? "", planId, file),
    download: () =>
      downloadPlanFile(uid ?? "", institutionId ?? "", planId, file),
  }));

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
          <li
            key={f.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
          >
            {canViewRecordedType(f.mimeType) ? (
              <button
                type="button"
                onClick={() =>
                  viewer.show(
                    viewable,
                    viewable.findIndex((v) => v.id === f.id),
                  )
                }
                aria-haspopup="dialog"
                title={`View: ${f.fileName}`}
                className="min-h-11 break-all text-left text-sky-700 underline hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:text-sky-300 dark:hover:text-sky-200 print:no-underline"
              >
                {/* The whole name is in the hidden span: one after visible text is read with a space before it. */}
                <span aria-hidden="true">{f.fileName}</span>
                <span className="sr-only">{f.fileName}, view</span>
              </button>
            ) : (
              <span className="break-all">{f.fileName}</span>
            )}
            <span className="text-slate-600 dark:text-slate-300">
              {formatBytes(f.size)}
            </span>
            {/* 44px on touch screens, a tablet's too (pointer-coarse); smaller only for a mouse from 768px. */}
            <button
              type="button"
              onClick={() => void download(f)}
              disabled={downloadingId !== null}
              title={`Download: ${f.fileName}`}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:opacity-50 sm:w-auto md:min-h-0 pointer-coarse:min-h-11 md:rounded-md md:px-3 md:py-1.5 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700 print:hidden"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span aria-hidden="true">
                {downloadingId === f.id ? "Downloading…" : "Download"}
              </span>
              <span className="sr-only">
                {downloadingId === f.id ? "Downloading" : "Download"}:{" "}
                {f.fileName}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {viewer.viewer}
      {showDownloadAll && (
        <div className="print:hidden">
          <DownloadAllPanel download={downloadAll} mode={mode} />
        </div>
      )}
    </div>
  );
}
