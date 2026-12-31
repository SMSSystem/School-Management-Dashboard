import { viewerText } from "@/lib/documentViewer/viewerLogic";

// The page-shaped skeleton while a file is read, and while the viewer's own code is still on its way
// (DOCUMENT_VIEWER_SPEC.md sections 5.3 and 12.2), with today's words for a large file (section 10). Kept apart from
// the dialog so DocumentViewerHost can show it before the dialog's code arrives; until documentViewer.css arrives
// with that code, the skeleton is a still box rather than a pulsing one.

export default function ViewerLoading({ large }: { large: boolean }) {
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
