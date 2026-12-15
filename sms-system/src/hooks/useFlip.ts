import { useCallback, useLayoutEffect, useRef } from "react";

// A moved item slides from where it was to where it is now (the FLIP technique: First, Last, Invert, Play), as the
// Student Groups editor's rows do when a student changes group (GROUP_WORK_SPEC.md 11.4, PR W1b). Items are tracked by
// key, so a row that React mounts again in another list still slides. Only `transform` and `opacity` move, for about
// 150 ms, through the Web Animations API; with reduced motion asked for, or no animation support, nothing moves.

const DURATION_MS = 150;

const motionOk = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ===
    true;

/**
 * Give the list's common container `ref={root}` and each item `ref={flip(key)}`. Places are measured from the container,
 * so scrolling the page (or whichever box scrolls) between renders doesn't count as a move.
 */
export function useFlip() {
  const rootEl = useRef<HTMLElement | null>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const last = useRef(new Map<string, { x: number; y: number }>());

  const flip = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) nodes.current.set(key, el);
      else if (nodes.current.get(key)?.isConnected === false)
        nodes.current.delete(key);
    },
    [],
  );
  const root = useCallback((el: HTMLElement | null) => {
    rootEl.current = el;
  }, []);

  // After every render: compare each item's place with the last one and play the difference.
  useLayoutEffect(() => {
    const play = motionOk();
    const origin = rootEl.current?.getBoundingClientRect();
    if (!origin) return;
    const next = new Map<string, { x: number; y: number }>();
    for (const [key, el] of nodes.current) {
      if (!el.isConnected) continue;
      const box = el.getBoundingClientRect();
      const now = { x: box.left - origin.left, y: box.top - origin.top };
      next.set(key, now);
      const before = last.current.get(key);
      if (!play || !before || typeof el.animate !== "function") continue;
      const dx = before.x - now.x;
      const dy = before.y - now.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.6 },
          { transform: "none", opacity: 1 },
        ],
        { duration: DURATION_MS, easing: "ease-out" },
      );
    }
    last.current = next;
  });

  return { flip, root };
}
