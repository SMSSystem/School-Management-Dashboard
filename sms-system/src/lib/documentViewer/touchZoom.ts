// Pinch and double-tap on the document viewer's pages area and photo (DOCUMENT_VIEWER_SPEC.md sections 6.3, 7 and
// 9.4). Pure: the hook (components/documentViewer/useTouchZoom.ts) passes in each finger's position and time.
// - A pinch is two fingers; the factor is how far apart they are now over how far apart they started.
// - A double-tap is two short taps of one finger, close together in time and place.

type Touch = { id: number; x: number; y: number; t: number };

/** The most time between two taps, and the most a finger may move, for them to count as a double-tap. */
const DOUBLE_TAP_MS = 300;
const TAP_SLOP_PX = 24;

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

export type TouchZoomEvent =
  | { kind: "pinch"; factor: number }
  | { kind: "pinch-end"; factor: number }
  | { kind: "double-tap" };

export function createTouchZoomTracker() {
  const fingers = new Map<number, Touch>();
  let startGap = 0;
  let factor = 1;
  let pinching = false;
  /** A finger that may become a tap: where and when it went down, and whether it has moved too far. */
  let tap: (Touch & { moved: boolean }) | null = null;
  let lastTap: Touch | null = null;

  const gap = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? distance(a, b) : 0;
  };

  return {
    down(p: Touch): TouchZoomEvent | null {
      fingers.set(p.id, p);
      if (fingers.size === 2) {
        startGap = gap();
        factor = 1;
        pinching = startGap > 0;
        tap = null;
        lastTap = null;
      } else if (fingers.size === 1) {
        tap = { ...p, moved: false };
      }
      return null;
    },
    move(p: Touch): TouchZoomEvent | null {
      if (!fingers.has(p.id)) return null;
      fingers.set(p.id, p);
      if (tap && tap.id === p.id && distance(tap, p) > TAP_SLOP_PX)
        tap.moved = true;
      if (!pinching || fingers.size !== 2) return null;
      factor = gap() / startGap;
      return { kind: "pinch", factor };
    },
    up(p: Touch): TouchZoomEvent | null {
      fingers.delete(p.id);
      if (pinching) {
        pinching = false;
        return { kind: "pinch-end", factor };
      }
      if (!tap || tap.id !== p.id || tap.moved) {
        tap = null;
        return null;
      }
      const thisTap = p;
      tap = null;
      const second =
        lastTap !== null &&
        thisTap.t - lastTap.t <= DOUBLE_TAP_MS &&
        distance(lastTap, thisTap) <= TAP_SLOP_PX;
      lastTap = second ? null : thisTap;
      return second ? { kind: "double-tap" } : null;
    },
    /** The browser took the touch over (to scroll): a pinch ends where it got to. */
    cancel(id: number): TouchZoomEvent | null {
      fingers.delete(id);
      tap = null;
      if (!pinching) return null;
      pinching = false;
      return { kind: "pinch-end", factor };
    },
  };
}
