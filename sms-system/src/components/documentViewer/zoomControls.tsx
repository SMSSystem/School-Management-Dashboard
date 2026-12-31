import { ZoomIn, ZoomOut } from "lucide-react";
import type { TouchZoomEvent } from "@/lib/documentViewer/touchZoom";
import {
  pinchedLevel,
  zoomInFrom,
  zoomLabel,
  zoomOutFrom,
} from "@/lib/documentViewer/viewerLogic";
import type { ToolbarItem } from "./ViewerToolbar";

// The zoom both the PDF and the photo view share (DOCUMENT_VIEWER_SPEC.md sections 6.3, 7 and 9.2): a step in or out
// from the scale shown now, the toolbar's zoom out, level and zoom in, and what a pinch or a double-tap does.

export function zoomControls(
  scale: number,
  setLevel: (level: number) => void,
): { zoomIn: () => void; zoomOut: () => void; items: ToolbarItem[] } {
  const into = zoomInFrom(scale);
  const outTo = zoomOutFrom(scale);
  const zoomIn = () => {
    if (into !== null) setLevel(into);
  };
  const zoomOut = () => {
    if (outTo !== null) setLevel(outTo);
  };
  const items: ToolbarItem[] = [
    {
      kind: "button",
      key: "out",
      label: "Zoom out",
      icon: <ZoomOut className="h-5 w-5" aria-hidden="true" />,
      disabledReason:
        outTo === null ? "Zoomed out as far as it goes" : undefined,
      onPress: zoomOut,
    },
    { kind: "text", key: "level", text: zoomLabel(scale) },
    {
      kind: "button",
      key: "in",
      label: "Zoom in",
      icon: <ZoomIn className="h-5 w-5" aria-hidden="true" />,
      disabledReason: into === null ? "Zoomed in as far as it goes" : undefined,
      onPress: zoomIn,
    },
  ];
  return { zoomIn, zoomOut, items };
}

/**
 * A pinch scales the content as the fingers move (`setPinch`), then sets the level it reached when they lift; a
 * double-tap switches between fit and 100% (`toggleFit`).
 */
export function onTouchZoom(
  event: TouchZoomEvent,
  {
    scale,
    setPinch,
    setLevel,
    toggleFit,
  }: {
    scale: number;
    setPinch: (factor: number) => void;
    setLevel: (level: number) => void;
    toggleFit: () => void;
  },
): void {
  if (event.kind === "pinch") {
    setPinch(event.factor);
    return;
  }
  if (event.kind === "pinch-end") {
    setPinch(1);
    setLevel(pinchedLevel(scale, event.factor));
    return;
  }
  toggleFit();
}
