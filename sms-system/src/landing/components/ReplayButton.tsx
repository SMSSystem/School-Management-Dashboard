import type { RefObject } from "react";
import { RotateCcw } from "lucide-react";

// The Replay button under a play-once mock (hooks/usePlayOnce.ts). Its room is held from the first paint with
// JavaScript on, so the page below never moves when it appears (CLS). With reduced motion there is no Replay and no
// room for it. While the mock plays it stays focusable but `aria-disabled`, so focus is never lost.
export function ReplayButton({
  show,
  playing,
  buttonRef,
  onClick,
  text,
  label,
}: {
  show: boolean;
  playing: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
  text: string;
  label: string;
}) {
  return (
    <p className="mt-6 text-center motion-reduce:hidden js:min-h-11">
      {show && (
        <button
          ref={buttonRef}
          type="button"
          onClick={onClick}
          aria-label={label}
          aria-disabled={playing || undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface-2 px-5 font-ui font-semibold text-fg hover:border-primary aria-disabled:opacity-60"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          {text}
        </button>
      )}
    </p>
  );
}
