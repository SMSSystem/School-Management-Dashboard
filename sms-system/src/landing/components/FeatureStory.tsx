import { useEffect, useRef, useState } from "react";
import { SectionHeader } from "./Headings";
import StoryList from "./StoryList";
import StorySticky from "./StorySticky";
import SwipeControls from "./SwipeControls";
import { featuresSection } from "../content";

// The swipe layout's media query; keep in step with landing.css ("Feature story").
const SWIPE_LAYOUT = "(pointer: coarse) and (max-width: 63.99rem)";

// The feature list in three layouts (landing.css, "Feature story"):
// - default (no JavaScript, or a mouse on a narrow screen): stacked blocks, each with its screenshot;
// - touch screens below 64rem, with JavaScript: a horizontal swipe strip with scroll snapping, also usable by keyboard
//   (the list is a focusable scroll container there) and by the Previous/Next buttons;
// - 64rem and wider with JavaScript: the text scrolls while one sticky screenshot follows the item in the middle of
//   the screen.
// This component holds the state (the active item, and whether the swipe layout is on) and the layout; StoryList,
// StorySticky and SwipeControls draw the parts.
export default function FeatureStory() {
  const [active, setActive] = useState(0);
  // False in the prerendered HTML and until the effect below runs, so hydration matches.
  const [swipe, setSwipe] = useState(false);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const strip = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting)
            setActive(Number((e.target as HTMLElement).dataset.index));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    items.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const query = window.matchMedia(SWIPE_LAYOUT);
    const update = () => setSwipe(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const scrollStrip = (dir: 1 | -1) => {
    const el = strip.current;
    if (!el) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: dir * el.clientWidth * 0.85,
      behavior: reduce ? "auto" : "smooth",
    });
  };

  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="mx-auto max-w-[80rem] px-6 py-24 lg:px-10 lg:py-32"
    >
      <SectionHeader
        id="features-title"
        kicker={featuresSection.kicker}
        title={featuresSection.title}
      />

      {/* minmax(0, ...) and min-w-0 keep the swipe strip from widening the grid to its full scroll length. */}
      <div className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <div className="min-w-0">
          <StoryList
            active={active}
            tabbable={swipe}
            listRef={strip}
            itemRef={(i, el) => {
              items.current[i] = el;
            }}
          />
          <SwipeControls onMove={scrollStrip} />
        </div>
        <StorySticky active={active} />
      </div>
    </section>
  );
}
