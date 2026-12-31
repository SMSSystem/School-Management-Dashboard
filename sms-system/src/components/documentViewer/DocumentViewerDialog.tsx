import { useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, CircleHelp, Download } from "lucide-react";
import DialogShell from "@/components/DialogShell";
import LeavingDialog from "@/components/LeavingDialog";
import { useKeepAliveWhileOpen } from "@/hooks/useKeepAliveWhileOpen";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { needsBlobStore } from "@/lib/documentUpload";
import type { SwipeDirection } from "@/lib/examCarousel";
import { reportError } from "@/lib/reportError";
import { describeViewerFailure } from "@/lib/documentViewer/viewerFailure";
import { viewerText, type ViewerFile } from "@/lib/documentViewer/viewerLogic";
import PdfView from "./PdfView";
import PhotoView from "./PhotoView";
import ShortcutsDialog from "./ShortcutsDialog";
import { useViewerFile, type ViewerRead } from "./useViewerFile";
import "./documentViewer.css";

// The document viewer (DOCUMENT_VIEWER_SPEC.md): a full-screen dialog over the page, showing one file of a record at a
// time, with Previous and Next between them. Loaded with React.lazy by useDocumentViewer, so none of it, nor pdf.js,
// is in any page's first load.
//
// - The header bar holds the file's name (the heading, which takes the first focus), "File 2 of 5", Previous and
//   Next, Download (when the place allows it), the "?" list and Close. On a phone the buttons move to a second row
//   under the name, and the toolbar sits at the bottom within thumb reach; from 768px the toolbar is a bar of its own
//   under the header.
// - One polite line tells screen readers what changed: the file, a page turned by a key or a button, a zoom.
// - What can go wrong is worded by lib/documentViewer/viewerFailure.ts; only an unexpected failure is reported, quietly.
// - While it is open the person counts as active, as in the report PDF viewer: reading one page for a while moves
//   nothing the inactivity timer can see.

/** The dark bar's buttons: the same look as DialogShell's Close, with a 44px target and a visible focus ring. */
const BAR_BUTTON_CLS =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

function BarButton({
  label,
  disabledReason,
  onPress,
  children,
  popup = false,
  showLabel = false,
}: {
  label: string;
  disabledReason?: string;
  onPress: () => void;
  children: ReactNode;
  popup?: boolean;
  showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      title={disabledReason ?? label}
      aria-disabled={disabledReason ? true : undefined}
      aria-haspopup={popup ? "dialog" : undefined}
      onClick={disabledReason ? undefined : onPress}
      className={BAR_BUTTON_CLS}
    >
      {children}
      <span className={showLabel ? undefined : "sr-only"}>{label}</span>
    </button>
  );
}

/** Download from inside the viewer: the place's own download, with the viewer's words for a failure. */
function useViewerDownload(download: (() => Promise<void>) | undefined) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (save: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await save();
    } catch (failure) {
      const said = describeViewerFailure(failure);
      if (said.report) reportError(failure, { quiet: true, what: "a file" });
      setError(said.message);
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    error,
    clearError: () => setError(null),
    start: download && !busy ? () => void run(download) : undefined,
    offered: download !== undefined,
  };
}

/** Previous, "File 2 of 5", Next, Download and "?": in the header bar from 768px, in a second row on a phone. */
function HeaderButtons({
  index,
  count,
  goToFile,
  download,
  onPhone,
  onHelp,
}: {
  index: number;
  count: number;
  goToFile: (to: number) => void;
  download: ReturnType<typeof useViewerDownload>;
  onPhone: boolean;
  onHelp: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {count > 1 && (
        <>
          <BarButton
            label="Previous file"
            disabledReason={index === 0 ? "This is the first file" : undefined}
            onPress={() => goToFile(index - 1)}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </BarButton>
          <span className="px-1 text-sm tabular-nums text-gray-200">
            {viewerText.fileOf(index + 1, count)}
          </span>
          <BarButton
            label="Next file"
            disabledReason={
              index === count - 1 ? "This is the last file" : undefined
            }
            onPress={() => goToFile(index + 1)}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </BarButton>
        </>
      )}
      {download.offered && (
        <BarButton
          label={download.busy ? "Downloading…" : "Download"}
          disabledReason={download.busy ? "Downloading…" : undefined}
          onPress={() => download.start?.()}
          showLabel={!onPhone}
        >
          <Download className="h-5 w-5" aria-hidden="true" />
        </BarButton>
      )}
      <BarButton label="Keyboard shortcuts" popup onPress={onHelp}>
        <CircleHelp className="h-5 w-5" aria-hidden="true" />
      </BarButton>
    </div>
  );
}

/** What fills the viewer: the reason the file won't show, the skeleton while it is read, or its view. */
function FileView({
  file,
  read,
  failure,
  onTryAgain,
  onDownload,
  view,
}: {
  file: ViewerFile;
  read: ViewerRead;
  failure: unknown;
  onTryAgain: () => void;
  onDownload: (() => void) | undefined;
  view: {
    onFailure: (error: unknown) => void;
    announce: (text: string) => void;
    onSwipe: (direction: SwipeDirection) => void;
    onWebLink: (url: string) => void;
  };
}) {
  if (failure !== null) {
    const said = describeViewerFailure(failure);
    return (
      <ViewerMessage
        message={said.message}
        onTryAgain={said.tryAgain ? onTryAgain : undefined}
        onDownload={said.download ? onDownload : undefined}
      />
    );
  }
  if (read.status !== "ready")
    return <Loading large={needsBlobStore(file.size)} />;
  if (read.kind === "pdf")
    return <PdfView blob={read.blob} name={file.name} {...view} />;
  return (
    <PhotoView
      blob={read.blob}
      name={file.name}
      onFailure={view.onFailure}
      announce={view.announce}
      onSwipe={view.onSwipe}
    />
  );
}

export default function DocumentViewerDialog({
  files,
  startAt,
  onClose,
}: {
  files: ViewerFile[];
  startAt: number;
  onClose: () => void;
}) {
  useKeepAliveWhileOpen();
  const onPhone = useMediaQuery(MOBILE_QUERY);
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, startAt), files.length - 1),
  );
  const [attempt, setAttempt] = useState(0);
  const [line, setLine] = useState("");
  const [help, setHelp] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [viewFailure, setViewFailure] = useState<{
    key: string;
    error: unknown;
  } | null>(null);
  const file = files[index];
  const viewKey = `${file.id}:${attempt}`;
  const read = useViewerFile(file, attempt);
  const download = useViewerDownload(file.download);

  const readFailure = read.status === "failed" ? read.error : null;
  const failure =
    viewFailure?.key === viewKey ? viewFailure.error : readFailure;

  const onViewFailure = (error: unknown) => {
    if (describeViewerFailure(error).report)
      reportError(error, { quiet: true, what: "a file" });
    setViewFailure({ key: viewKey, error });
  };
  const goToFile = (to: number) => {
    if (to < 0 || to >= files.length) return;
    setIndex(to);
    setAttempt(0);
    download.clearError();
    setLine(`${viewerText.fileOf(to + 1, files.length)}: ${files[to].name}`);
  };

  // "?" opens the list from anywhere in the viewer except while typing a page number (section 9.3).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (
      e.key !== "?" ||
      e.ctrlKey ||
      e.metaKey ||
      e.target instanceof HTMLInputElement
    )
      return;
    e.preventDefault();
    setHelp(true);
  };

  const buttons = (
    <HeaderButtons
      index={index}
      count={files.length}
      goToFile={goToFile}
      download={download}
      onPhone={onPhone}
      onHelp={() => setHelp(true)}
    />
  );
  return (
    <DialogShell
      title={file.name}
      onClose={onClose}
      fullscreen
      focusTitle
      headerActions={onPhone ? undefined : buttons}
    >
      <div className="dv-root flex h-full flex-col" onKeyDown={onKeyDown}>
        {onPhone && (
          <div className="flex shrink-0 justify-end bg-gray-900 px-2 pb-1 text-white">
            {buttons}
          </div>
        )}
        <p role="status" className="sr-only">
          {read.status === "loading" ? viewerText.loading(file.name) : line}
        </p>
        {download.error && (
          <p
            role="alert"
            className="shrink-0 bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            {download.error}
          </p>
        )}
        <div key={viewKey} className="dv-enter flex min-h-0 flex-1 flex-col">
          <FileView
            file={file}
            read={read}
            failure={failure}
            onTryAgain={() => setAttempt((n) => n + 1)}
            onDownload={download.start}
            view={{
              onFailure: onViewFailure,
              announce: setLine,
              onSwipe: (direction) =>
                goToFile(direction === "next" ? index + 1 : index - 1),
              onWebLink: setLeaving,
            }}
          />
        </div>
      </div>
      {help && <ShortcutsDialog onClose={() => setHelp(false)} />}
      {leaving && (
        <LeavingDialog
          url={leaving}
          source="uploaded-file"
          onClose={() => setLeaving(null)}
        />
      )}
    </DialogShell>
  );
}

/** A page-shaped skeleton while the file is read, and today's words for a large file (section 10). */
function Loading({ large }: { large: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-hidden bg-slate-200 p-4 dark:bg-slate-950">
      <div className="dv-skeleton aspect-[1/1.414] w-full max-w-[40rem] rounded-sm bg-slate-100 dark:bg-slate-800" />
      {large && (
        <p className="text-sm text-slate-700 dark:text-slate-200">
          {viewerText.large}
        </p>
      )}
    </div>
  );
}

/** Why the file won't show, as plain text tied to the dialog (role="alert"), with the one button that helps. */
function ViewerMessage({
  message,
  onTryAgain,
  onDownload,
}: {
  message: string;
  onTryAgain?: () => void;
  onDownload?: () => void;
}) {
  const button =
    "inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-200 p-4 dark:bg-slate-950">
      <div
        role="alert"
        className="flex max-w-md flex-col items-center gap-4 rounded-md bg-white p-6 text-center text-slate-800 dark:bg-slate-800 dark:text-slate-100"
      >
        <p>{message}</p>
        {(onTryAgain || onDownload) && (
          <div className="flex flex-wrap justify-center gap-2">
            {onTryAgain && (
              <button
                type="button"
                title="Try again"
                onClick={onTryAgain}
                className={button}
              >
                Try again
              </button>
            )}
            {onDownload && (
              <button
                type="button"
                title="Download"
                onClick={onDownload}
                className={button}
              >
                Download
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
