import { useEffect, useState } from "react";

// Which of `ids` is crossing the middle of the window, or null (LR12, LR27): the header lights the menu link for that
// section, and none at all over a section the menu does not link to (the hero, the closing banner), so the menu never
// claims a place the visitor is not in. One observer watches a thin strip across the middle of the window.
export function useCurrentSection(ids: readonly string[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  const key = ids.join(" ");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const crossing = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) crossing.add(e.target.id);
          else crossing.delete(e.target.id);
        setCurrent(key.split(" ").find((id) => crossing.has(id)) ?? null);
      },
      { rootMargin: "-49% 0px -50% 0px" },
    );
    for (const id of key.split(" ")) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [key]);

  return current;
}
