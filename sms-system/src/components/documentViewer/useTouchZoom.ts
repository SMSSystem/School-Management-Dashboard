import { useEffect, useRef } from "react";
import {
  createTouchZoomTracker,
  type TouchZoomEvent,
} from "@/lib/documentViewer/touchZoom";

// Pinch and double-tap on an element, from a finger's or a pen's pointer events (a mouse does nothing here; it has the
// zoom buttons and the keys). The rules are in lib/documentViewer/touchZoom.ts. The element sets `touch-action` so the
// browser leaves pinching to this but still scrolls (DV31); the rest of the app keeps the browser's own pinch-zoom.
export function useTouchZoom<T extends HTMLElement>(
  onEvent: (event: TouchZoomEvent) => void,
) {
  const ref = useRef<T>(null);
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const tracker = createTouchZoomTracker();
    const byFinger = (e: PointerEvent) =>
      e.pointerType === "touch" || e.pointerType === "pen";
    const point = (e: PointerEvent) => ({
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
    });
    const send = (event: TouchZoomEvent | null) => {
      if (event) handler.current(event);
    };
    const down = (e: PointerEvent) => {
      if (byFinger(e)) send(tracker.down(point(e)));
    };
    const move = (e: PointerEvent) => {
      if (byFinger(e)) send(tracker.move(point(e)));
    };
    const up = (e: PointerEvent) => {
      if (byFinger(e)) send(tracker.up(point(e)));
    };
    const cancel = (e: PointerEvent) => send(tracker.cancel(e.pointerId));
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", cancel);
    return () => {
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", cancel);
    };
  }, []);

  return ref;
}
