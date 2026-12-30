import { useEffect, type RefObject } from "react";

// Pointer effects on the landing page (6.3): the hero laptop's tilt and the privacy cards' spotlight. While a mouse or
// trackpad pointer is over `ref`, `vars` turns its position (0 to 1 across the element, both ways) into CSS custom
// properties on the element, written once per frame. They are removed when the pointer leaves, so the CSS eases back
// to rest. Nothing listens until the pointer comes in, nothing runs on touch screens, and everything stops at once if
// the visitor turns on reduced motion. CSS custom properties set through the CSSOM pass the strict CSP (no `style`
// attribute is written to the HTML). `vars` must keep its identity across renders (define it at module level).
const FINE = "(hover: hover) and (pointer: fine)";
const CALM = "(prefers-reduced-motion: no-preference)";

export function usePointerVars(
  ref: RefObject<HTMLElement | null>,
  vars: (x: number, y: number) => Record<string, string>,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window.matchMedia !== "function") return;
    const fine = window.matchMedia(FINE);
    const calm = window.matchMedia(CALM);
    let frame = 0;
    let px = 0;
    let py = 0;
    let set: string[] = [];

    const paint = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const v = vars((px - r.left) / r.width, (py - r.top) / r.height);
      set = Object.keys(v);
      for (const name of set) el.style.setProperty(name, v[name]);
    };
    const move = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const leave = () => {
      el.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
      frame = 0;
      for (const name of set) el.style.removeProperty(name);
      set = [];
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !fine.matches || !calm.matches) return;
      el.addEventListener("pointermove", move);
      move(e);
    };
    const onCalmChange = () => {
      if (!calm.matches) leave();
    };

    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    calm.addEventListener("change", onCalmChange);
    return () => {
      leave();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      calm.removeEventListener("change", onCalmChange);
    };
  }, [ref, vars]);
}
