import { createElement, useCallback, useState, type ReactNode } from "react";
import type { ViewerFile } from "@/lib/documentViewer/viewerLogic";
import DocumentViewerHost from "./DocumentViewerHost";

// The document viewer for a place that lists files (DOCUMENT_VIEWER_SPEC.md sections 4 and 5.2): `show(files, index)`
// opens it on one file of the list, and `viewer` is the element to render. The place passes only files the build can
// show (canViewRecordedType), so Previous and Next never land on one the viewer would turn away. Focus goes back to
// the View button on close (DialogShell returns it to what had it).

type Open = { files: ViewerFile[]; index: number };

export function useDocumentViewer(): {
  show: (files: ViewerFile[], index: number) => void;
  viewer: ReactNode;
} {
  const [open, setOpen] = useState<Open | null>(null);
  const show = useCallback((files: ViewerFile[], index: number) => {
    if (files.length > 0) setOpen({ files, index });
  }, []);
  const close = useCallback(() => setOpen(null), []);
  const viewer = open
    ? createElement(DocumentViewerHost, { ...open, onClose: close })
    : null;
  return { show, viewer };
}
