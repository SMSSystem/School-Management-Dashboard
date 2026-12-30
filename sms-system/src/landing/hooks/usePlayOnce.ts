import { type AnimationEvent, useEffect, useRef, useState } from "react";
import { useInView } from "./useInView";

// Play-once animations with a Replay button: the live register and the import mock (LANDING_REDESIGN_SPEC.md 7.3,
// 7.6). The animation is CSS keyframes started by `data-state="playing"` on the element `ref` points at; no timers.
// - Nothing plays until the element is well on screen, and then it plays once. With reduced motion it goes straight to
//   "done" and never offers Replay.
// - When the animation named `last` ends, the state is "done" and Replay is offered. Replay bumps `run`; give the mock
//   `key={run}` so it remounts and every animation restarts. Focus stays on the Replay button.
// - `state` is set only by effects and events, so the first render matches the prerendered HTML (7.9). `still` (the
//   error fallback) starts and stays "done".
const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function usePlayOnce(still: boolean, last: string) {
  const [ref, seen] = useInView<HTMLDivElement>(
    "0px 0px -25% 0px",
    false,
    true,
  );
  const [state, setState] = useState<"playing" | "done" | undefined>(
    still ? "done" : undefined,
  );
  const [run, setRun] = useState(0);
  const [canReplay, setCanReplay] = useState(false);
  const replayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (still || !seen) return;
    setState(reducedMotion() ? "done" : "playing");
  }, [seen, still]);

  const onAnimationEnd = (e: AnimationEvent) => {
    if (e.animationName !== last) return;
    setState("done");
    setCanReplay(!reducedMotion());
  };

  const replay = () => {
    if (state !== "done") return;
    setRun((n) => n + 1);
    setState("playing");
    replayRef.current?.focus();
  };

  return { ref, state, run, canReplay, replayRef, onAnimationEnd, replay };
}
