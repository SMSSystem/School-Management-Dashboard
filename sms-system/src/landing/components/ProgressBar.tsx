import { useEffect, useState } from "react";

// The ids of the dark bands. While one of them is under the top edge, the bar is gold, as on every dark area.
const DARK_BANDS = ["top", "privacy"];

// A thin bar along the top edge that fills as the page scrolls (6.3). Decoration only, so hidden from screen readers;
// drawn and animated by CSS alone (landing-motion.css, "Scroll-progress bar"), and not drawn where that is unsupported
// or motion is reduced. Its colour is the accent, and gold over the dark bands: one observer watches a thin strip at
// the top of the window for them.
export default function ProgressBar() {
  const [onDark, setOnDark] = useState(true); // the page opens on the dark hero

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const under = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) under.add(e.target);
          else under.delete(e.target);
        setOnDark(under.size > 0);
      },
      { rootMargin: "0px 0px -99% 0px" },
    );
    for (const id of DARK_BANDS) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  return (
    <div
      aria-hidden="true"
      data-on-dark={onDark}
      className="ld-progress pointer-events-none fixed inset-x-0 top-0 z-[55] h-[0.1875rem] bg-accent data-[on-dark=true]:bg-gold"
    />
  );
}
