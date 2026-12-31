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
import { reportError } from "@/lib/reportError";
import { describeViewerFailure } from "@/lib/documentViewer/viewerFailure";
import type { ViewerFile } from "@/lib/documentViewer/viewerLogic";

// Where useDocumentViewer puts the viewer. The dialog itself is loaded only when a View is first pressed. If its code
// can't be fetched (offline, DV15) or it fails while drawing, a small dialog says so in the viewer's words rather than
// taking the page down with it.

const DocumentViewerDialog = lazy(() => import("./DocumentViewerDialog"));

export default function DocumentViewerHost({
  files,
  index,
  onClose,
}: {
  files: ViewerFile[];
  index: number;
  onClose: () => void;
}) {
  return (
    <ViewerBoundary name={files[index]?.name ?? "File"} onClose={onClose}>
      <Suspense fallback={null}>
        <DocumentViewerDialog files={files} startAt={index} onClose={onClose} />
      </Suspense>
    </ViewerBoundary>
  );
}

type BoundaryProps = { name: string; onClose: () => void; children: ReactNode };

class ViewerBoundary extends Component<BoundaryProps, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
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
