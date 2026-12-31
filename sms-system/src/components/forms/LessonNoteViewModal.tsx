import { useMemo, useState } from "react";
import { Download, Eye, ExternalLink } from "lucide-react";
import DialogShell from "@/components/DialogShell";
import { useAuth } from "@/lib/AuthContext";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNavigationGuard } from "@/hooks/useNavigationGuard";
import { useRecordFilesDownloadAll } from "@/hooks/useRecordFilesDownloadAll";
import DownloadAllPanel from "@/components/recordFiles/DownloadAllPanel";
import OutsideLink from "@/components/OutsideLink";
import { classifyNoteFileFailure, downloadLessonNoteAttachment, loadNoteFile } from "@/lib/lessonNoteAttachment";
import type { NoteFileRef } from "@/lib/noteFileStore";
import { needsBlobStore } from "@/lib/documentUpload";
import { formatBytes } from "@/lib/fileLimits";
import { validateLessonNoteUrl } from "@/lib/lessonNoteLinks";
import { noteFiles } from "@/lib/lessonNoteFiles";
import { classLabel, noteClassIds } from "@/lib/lessonNoteClasses";
import { noteSubjectIds, subjectLabel } from "@/lib/lessonNoteSubjects";
import type { LessonNote } from "@/hooks/useLessonNotes";
import { useDocumentViewer } from "@/components/documentViewer/useDocumentViewer";
import { canViewRecordedType, viewerFilesFrom } from "@/lib/documentViewer/viewerLogic";

// Saving several files in a row on phones and tablets is unproven, so that version stays off in production until it
// has been tested on real devices (LESSON_NOTE_12_FILES_SPEC.md section 9.5). Those devices keep each file's own button.
const SEQUENTIAL_DOWNLOADS_ON = import.meta.env.VITE_SEQUENTIAL_DOWNLOADS === "true";

// Read-only view of one note for every role — standalone like
// RubricViewModal, not threaded through FormModal's editable-form types. Each
// file is fetched only when its "View" or "Download" is clicked (§6), never on open.
// View opens a PDF or photo in the document viewer (DOCUMENT_VIEWER_SPEC.md, DV34), on top of this dialog, with
// Previous and Next between the note's files it can show; viewing never marks a file downloaded (DV5).
//
// LessonNoteViewDialog is the controlled dialog (the Lessons page opens it from
// a tapped card on phones); the default export below is the original eye-icon
// button + dialog used in the table. It's the shared dialog (components/DialogShell.tsx) as sheetOnPhone: a bottom
// sheet with a swipe handle below md, a card above.
export const LessonNoteViewDialog = ({
  note,
  open,
  onClose,
}: {
  note: LessonNote;
  open: boolean;
  onClose: () => void;
}) => {
  const { institutionId, role, user } = useAuth();
  const uid = user?.uid ?? null;
  // The id of the file being fetched, so only that row shows "Downloading…".
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const files = useMemo(() => noteFiles(note), [note]);
  const touchDevice = useMediaQuery("(pointer: coarse)");
  const mode = touchDevice ? "sequential" : "zip";
  const showDownloadAll = !touchDevice || SEQUENTIAL_DOWNLOADS_ON;
  const downloadAll = useRecordFilesDownloadAll({
    uid,
    institutionId,
    recordId: note.id,
    recordName: note.name,
    zipFallbackName: "lesson-note",
    files,
    // Download all counts every large file strictly, so a run never goes past the monthly limit unseen.
    loadFile: (file: NoteFileRef) =>
      loadNoteFile(uid ?? "", institutionId ?? "", note.id, file, { strictCounter: true, role }),
    classify: classifyNoteFileFailure,
    open: open && showDownloadAll,
    mode,
  });
  // The viewer reads each file as Download does, through the same loader and the same copy on this device.
  const viewer = useDocumentViewer();
  const viewable = viewerFilesFrom(files, (file) => ({
    load: () => loadNoteFile(uid ?? "", institutionId ?? "", note.id, file, { role }),
    download: async () => {
      await downloadLessonNoteAttachment(uid ?? "", institutionId ?? "", note.id, file, { role });
      await downloadAll.refresh();
    },
  }));
  // Links, the back button and closing the tab ask first while a run is going.
  useNavigationGuard(open && downloadAll.active, "A download is running. Leaving now stops it.");

  if (!open) return null;

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  // Each line is shown only when the note has that value (class and subject are optional).
  const details = [
    { label: noteClassIds(note).length > 1 ? "Classes" : "Class", value: classLabel(note) },
    { label: noteSubjectIds(note).length > 1 ? "Subjects/Courses" : "Subject/Course", value: subjectLabel(note) },
    { label: "Overseen by", value: note.teacherName },
  ].filter((d) => d.value);

  const download = async (file: (typeof files)[number]) => {
    if (!institutionId || !uid) return;
    setError(null);
    setDownloadingId(file.id);
    try {
      await downloadLessonNoteAttachment(uid, institutionId, note.id, file, { role });
      await downloadAll.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the file.");
    } finally {
      setDownloadingId(null);
    }
  };

  // During a run the dialog stays open: the X and Escape stop the run instead of closing ("Stop the download"), and
  // the sheet's swipe is off. There's no backdrop to tap.
  const runFetching = downloadAll.run !== null && downloadAll.run.phase !== "paused";
  const closeOrStop = downloadAll.active ? downloadAll.stop : onClose;

  return (
    <DialogShell
      title={note.name}
      onClose={closeOrStop}
      closeLabel={downloadAll.active ? "Stop the download" : "Close"}
      swipe={!downloadAll.active}
      sheetOnPhone
    >
        {details.length > 0 && (
          <ul className="text-sm text-slate-600 dark:text-gray-400 flex flex-col gap-0.5">
            {details.map((d) => (
              <li key={d.label}>
                · {d.label}: {d.value}
              </li>
            ))}
          </ul>
        )}

        {files.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
              {files.length === 1 ? "File" : `${files.length} files, ${formatBytes(totalBytes)}`}
            </h3>
            {showDownloadAll && <DownloadAllPanel download={downloadAll} mode={mode} />}
            <ul className="flex flex-col gap-3">
              {files.map((file) => {
                const downloading = downloadingId === file.id;
                const canView = canViewRecordedType(file.mimeType);
                return (
                  <li key={file.id} className="flex flex-col gap-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      {/* [View][Download] name (size): side by side, half the width each, on a phone (DV34). The
                          visible words stay short; the whole name, file included, is in the hidden span (DV35), since
                          a hidden span after visible text is read with a space before it ("View : x.pdf"). */}
                      <div className="flex w-full gap-2 sm:w-auto">
                        {canView && (
                          <button
                            type="button"
                            onClick={() =>
                              viewer.show(viewable, viewable.findIndex((v) => v.id === file.id))
                            }
                            aria-haspopup="dialog"
                            title={`View: ${file.fileName}`}
                            className={FILE_BUTTON_CLS}
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                            <span aria-hidden="true">View</span>
                            <span className="sr-only">View: {file.fileName}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => download(file)}
                          disabled={downloadingId !== null || runFetching}
                          title={`Download: ${file.fileName}`}
                          className={FILE_BUTTON_CLS}
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                          <span aria-hidden="true">{downloading ? "Downloading…" : "Download"}</span>
                          <span className="sr-only">
                            {downloading ? "Downloading" : "Download"}: {file.fileName}
                          </span>
                        </button>
                      </div>
                      <span className="text-xs text-slate-600 dark:text-slate-300 break-all">
                        {file.fileName}
                        {file.size ? ` (${formatBytes(file.size)})` : ""}
                      </span>
                    </div>
                    {downloading && file.size && needsBlobStore(file.size) ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300">This is a large file and may take a moment.</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</p>}
            {viewer.viewer}
          </div>
        )}

        {note.resourceLinks.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
              Links
            </h3>
            <ul className="flex flex-col gap-2">
              {note.resourceLinks.map((link, i) => (
                <li key={i} className="text-sm">
                  {/* Re-validated at render: a link written around the form
                      (e.g. javascript:) is shown as inert text, never an anchor.
                      A teacher typed it, so following it asks first. */}
                  {validateLessonNoteUrl(link.url) === null ? (
                    <OutsideLink
                      href={link.url}
                      leaving="lesson-note"
                      className="flex min-h-11 md:min-h-0 items-center justify-between gap-2 rounded-lg md:rounded-none border border-gray-200 dark:border-gray-700 md:border-0 px-3 md:px-0 py-2 md:py-0 text-sky-700 dark:text-sky-400 hover:underline break-all"
                    >
                      <span className="min-w-0">{link.label || link.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </OutsideLink>
                  ) : (
                    <span className="text-gray-500 break-all">{link.label || link.url}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
    </DialogShell>
  );
};

// A file row's View and Download: the same size and style (DOCUMENT_VIEWER_SPEC.md section 4), slate (DV35), and a
// 44px target on touch screens: on phones, and from 768px wherever the pointer is a finger (a tablet), since
// DESIGN_PRINCIPLES.md asks 44px on touch; a mouse gets the smaller desktop button.
const FILE_BUTTON_CLS =
  "flex-1 sm:flex-none min-h-11 md:min-h-0 pointer-coarse:min-h-11 inline-flex items-center justify-center gap-2 text-sm font-medium px-4 py-2 md:px-3 md:py-1.5 rounded-lg md:rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:opacity-50";

const LessonNoteViewModal = ({ note }: { note: LessonNote }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className="w-7 h-7 flex items-center justify-center rounded-full"
        style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
        onClick={() => setOpen(true)}
        title={`View ${note.name}`}
        aria-label={`View ${note.name}`}
      >
        <Eye className="w-4 h-4 text-white" />
      </button>
      <LessonNoteViewDialog note={note} open={open} onClose={() => setOpen(false)} />
    </>
  );
};

export default LessonNoteViewModal;
