import {
  Component,
  Suspense,
  lazy,
  type ErrorInfo,
  type ReactNode,
} from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { needsBlobStore } from "@/lib/documentUpload";
import { reportError } from "@/lib/reportError";
import { describeViewerFailure } from "@/lib/documentViewer/viewerFailure";
import { viewerText, type ViewerFile } from "@/lib/documentViewer/viewerLogic";
import ViewerLoading from "./ViewerLoading";

// Where useDocumentViewer puts the viewer. The dialog itself is loaded only when a View is first pressed; until its
// code arrives, the same full-screen frame shows the file's name and the page skeleton, so the press answers at once
// (DOCUMENT_VIEWER_SPEC.md section 5.3, step 1). The frame gives focus back to View as it goes, and the dialog takes it
// again, so closing the viewer still returns to View. If the code can't be fetched (offline, DV15) or it fails while
// drawing, a small dialog says so in the viewer's words rather than taking the page down with it, and the next View
// fetches the code again (DV15).

const loadDialog = () => import("./DocumentViewerDialog");
let DocumentViewerDialog = lazy(loadDialog);

/**
 * React.lazy keeps a failed load and throws it again on every later render, so a View pressed offline would fail
 * until the page is reloaded, even back online. A fresh lazy makes the next View fetch the code again; when the code
 * did load, the browser already holds it, so this costs nothing.
 */
function retryDialogLoad() {
  DocumentViewerDialog = lazy(loadDialog);
}

export default function DocumentViewerHost({
  files,
  index,
  onClose,
}: {
  files: ViewerFile[];
  index: number;
  onClose: () => void;
}) {
  const file = files[index];
  return (
    <ViewerBoundary name={file?.name ?? "File"} onClose={onClose}>
      <Suspense
        fallback={file ? <ViewerFrame file={file} onClose={onClose} /> : null}
      >
        <DocumentViewerDialog files={files} startAt={index} onClose={onClose} />
      </Suspense>
    </ViewerBoundary>
  );
}

/** The viewer's frame while its code loads: the heading (which takes the first focus), Close, and the skeleton. */
function ViewerFrame({
  file,
  onClose,
}: {
  file: ViewerFile;
  onClose: () => void;
}) {
  return (
    <DialogShell title={file.name} onClose={onClose} fullscreen focusTitle>
      <div className="flex h-full flex-col">
        <p role="status" className="sr-only">
          {viewerText.loading(file.name)}
        </p>
        <ViewerLoading large={needsBlobStore(file.size)} />
      </div>
    </DialogShell>
  );
}

type BoundaryProps = { name: string; onClose: () => void; children: ReactNode };

class ViewerBoundary extends Component<BoundaryProps, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    retryDialogLoad();
    if (!describeViewerFailure(error).report) return;
    reportError(error, { quiet: true, what: "the document viewer" });
    console.error("Where the document viewer failed:", info.componentStack);
  }

  render() {
    if (this.state.error === null) return this.props.children;
    const { message } = describeViewerFailure(this.state.error);
    return (
      <DialogShell title={this.props.name} onClose={this.props.onClose}>
        <p role="alert" className={DIALOG_TEXT_CLS}>
          {message}
        </p>
        <div className={DIALOG_ACTIONS_CLS}>
          <button
            type="button"
            title="Close"
            onClick={this.props.onClose}
            className={DIALOG_SECONDARY_CLS}
          >
            Close
          </button>
        </div>
      </DialogShell>
    );
  }
}
