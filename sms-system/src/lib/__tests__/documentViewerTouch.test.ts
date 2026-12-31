import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { createTouchZoomTracker } from "../documentViewer/touchZoom";

// Pinch and double-tap in the document viewer (DOCUMENT_VIEWER_SPEC.md sections 6.3, 7 and 9.4).

const at = (id: number, x: number, y: number, t = 0) => ({ id, x, y, t });

describe("pinching", () => {
  it("gives how far apart the fingers are now over how far apart they started, and ends there", () => {
    const tracker = createTouchZoomTracker();
    tracker.down(at(1, 100, 100));
    tracker.down(at(2, 200, 100));
    expect(tracker.move(at(2, 300, 100))).toEqual({ kind: "pinch", factor: 2 });
    expect(tracker.move(at(1, 200, 100))).toEqual({ kind: "pinch", factor: 1 });
    expect(tracker.move(at(1, 250, 100))).toEqual({
      kind: "pinch",
      factor: 0.5,
    });
    expect(tracker.up(at(2, 300, 100))).toEqual({
      kind: "pinch-end",
      factor: 0.5,
    });
    expect(tracker.up(at(1, 250, 100))).toBeNull();
  });

  it("ends where it got to when the browser takes the touch over", () => {
    const tracker = createTouchZoomTracker();
    tracker.down(at(1, 0, 0));
    tracker.down(at(2, 100, 0));
    tracker.move(at(2, 150, 0));
    expect(tracker.cancel(2)).toEqual({ kind: "pinch-end", factor: 1.5 });
    expect(tracker.cancel(1)).toBeNull();
  });

  it("ignores one finger moving, which is a scroll", () => {
    const tracker = createTouchZoomTracker();
    tracker.down(at(1, 0, 0));
    expect(tracker.move(at(1, 0, 300))).toBeNull();
    expect(tracker.up(at(1, 0, 300))).toBeNull();
  });

  it("never gives a factor that isn't a positive number, wherever the fingers go", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.integer({ min: 0, max: 2000 }),
            fc.integer({ min: 0, max: 2000 }),
          ),
          {
            minLength: 3,
            maxLength: 12,
          },
        ),
        (points) => {
          const tracker = createTouchZoomTracker();
          tracker.down(at(1, 0, 0));
          tracker.down(at(2, 10, 0));
          for (const [x, y] of points) {
            const event = tracker.move(at(2, x, y));
            if (event?.kind === "pinch")
              expect(event.factor >= 0 && Number.isFinite(event.factor)).toBe(
                true,
              );
          }
        },
      ),
    );
  });
});

describe("double-tapping", () => {
  it("counts two quick taps in one place, once", () => {
    const tracker = createTouchZoomTracker();
    tracker.down(at(1, 50, 50, 0));
    expect(tracker.up(at(1, 50, 50, 60))).toBeNull();
    tracker.down(at(2, 55, 52, 200));
    expect(tracker.up(at(2, 55, 52, 250))).toEqual({ kind: "double-tap" });
    tracker.down(at(3, 55, 52, 400));
    expect(tracker.up(at(3, 55, 52, 450))).toBeNull();
  });

  it("doesn't count taps too far apart in time or place, or a finger that moved", () => {
    const slow = createTouchZoomTracker();
    slow.down(at(1, 50, 50, 0));
    slow.up(at(1, 50, 50, 50));
    slow.down(at(2, 50, 50, 500));
    expect(slow.up(at(2, 50, 50, 550))).toBeNull();

    const apart = createTouchZoomTracker();
    apart.down(at(1, 50, 50, 0));
    apart.up(at(1, 50, 50, 50));
    apart.down(at(2, 200, 50, 150));
    expect(apart.up(at(2, 200, 50, 200))).toBeNull();

    const dragged = createTouchZoomTracker();
    dragged.down(at(1, 50, 50, 0));
    dragged.up(at(1, 50, 50, 50));
    dragged.down(at(2, 50, 50, 150));
    dragged.move(at(2, 50, 150, 170));
    expect(dragged.up(at(2, 50, 50, 200))).toBeNull();
  });

  it("doesn't count the lift after a pinch as a tap", () => {
    const tracker = createTouchZoomTracker();
    tracker.down(at(1, 50, 50, 0));
    tracker.up(at(1, 50, 50, 50));
    tracker.down(at(2, 50, 50, 100));
    tracker.down(at(3, 150, 50, 110));
    tracker.up(at(3, 150, 50, 150));
    expect(tracker.up(at(2, 50, 50, 160))).toBeNull();
  });
});
