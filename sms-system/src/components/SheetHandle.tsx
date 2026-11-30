import { useRef, type PointerEvent, type RefObject } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { sheetOffset, swipeCloses } from "@/lib/sheetSwipe";

// The grab handle at the top of a bottom sheet (components/DialogShell.tsx, `sheet`). On a touch screen
// ((pointer: coarse)) a downward swipe that starts on it closes the sheet, as phones' own sheets do; anywhere else it's
// only the familiar bar. With motion allowed the sheet follows the finger and springs back if the swipe falls short;
// with reduced motion it doesn't move until it closes. Escape, the X and the sheet's own buttons still close it, so
// the swipe is a shortcut, never the only way. Hidden from screen readers: they close the sheet with its buttons.

const MOTION_OK = "(prefers-reduced-motion: no-preference)";

export default function SheetHandle({
  boxRef,
  onClose,
  busy,
}: {
  boxRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  busy: boolean;
}) {
  const touch = useMediaQuery("(pointer: coarse)");
  const motion = useMediaQuery(MOTION_OK);
  const start = useRef<{ y: number; t: number } | null>(null);

  // Moves the sheet with the finger; `settle` springs it back with a short transition instead.
  const follow = (dy: number, settle = false) => {
    const box = boxRef.current;
    if (!box || !motion) return;
    box.style.transition = settle ? "transform 0.2s ease-out" : "none";
    box.style.transform = dy ? `translateY(${sheetOffset(dy)}px)` : "";
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!touch || busy) return;
    start.current = { y: e.clientY, t: e.timeStamp };
    try {
      // Keep receiving the drag when the finger leaves the handle; some browsers refuse it for an unusual pointer.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The drag still works while the finger stays over the handle.
    }
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current) follow(e.clientY - start.current.y);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const began = start.current;
    start.current = null;
    if (!began) return;
    const closes = swipeCloses(e.clientY - began.y, e.timeStamp - began.t);
    follow(0, true);
    if (closes && !busy) onClose();
  };

  return (
    <div
      aria-hidden="true"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="sheet-handle flex min-h-11 shrink-0 touch-none items-start justify-center"
    >
      <span className="sheet-handle-bar block rounded-full bg-gray-400 dark:bg-gray-500" />
    </div>
  );
}
