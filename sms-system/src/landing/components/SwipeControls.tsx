import { ChevronLeft, ChevronRight } from "lucide-react";
import { ui } from "../content";

// Previous and Next for the swipe strip, so swiping is never the only way to move (WCAG 2.5.1, 2.5.7). Shown only in
// the swipe layout and only with JavaScript (landing.css, `.ld-swipe-controls`, and `.js-only`). Icon-only, so each
// carries a `title` equal to its name, for a hover hint (DESIGN_PRINCIPLES.md, ARIA and tooltips).
const BUTTON =
  "grid size-11 place-items-center rounded-full border border-line bg-surface-2 text-fg";

export default function SwipeControls({
  onMove,
}: {
  onMove: (dir: 1 | -1) => void;
}) {
  return (
    <div className="ld-swipe-controls js-only mt-4 flex justify-end gap-2">
      <button
        type="button"
        onClick={() => onMove(-1)}
        aria-label={ui.swipePrev}
        title={ui.swipePrev}
        className={BUTTON}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        aria-label={ui.swipeNext}
        title={ui.swipeNext}
        className={BUTTON}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
