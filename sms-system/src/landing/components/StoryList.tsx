import type { Ref } from "react";
import { LaptopFrame } from "./DeviceFrame";
import Screenshot from "./Screenshot";
import { DisplayHeading } from "./Headings";
import { stories, ui } from "../content";
import { STORY_TINT } from "./storyTint";

// The feature list itself: one item per story, each with its own screenshot (shown in the stacked and swipe layouts,
// hidden by landing.css where the sticky picture takes over). The active item gets a bar on wide screens, so state is
// never shown by fading alone. Each title links to its own item (`#feature-<id>`), so a visitor can move between
// features by keyboard or click, not only by scrolling past the rail (6.3); the page's scroll padding keeps the item
// clear of the header, and smooth scrolling follows the motion setting (landing-motion.css).
//
// `tabbable` is true only in the swipe layout (touch screens, with JavaScript), where the list scrolls sideways: a
// focused scroll container scrolls with the arrow keys natively (Safari does not make scrollers focusable on its own).
// Elsewhere, and without JavaScript, the list is stacked and does not scroll, so it is no tab stop.
export default function StoryList({
  active,
  tabbable,
  listRef,
  itemRef,
}: {
  active: number;
  tabbable: boolean;
  listRef: Ref<HTMLOListElement>;
  itemRef: (index: number, el: HTMLLIElement | null) => void;
}) {
  return (
    <ol
      ref={listRef}
      // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a sideways scroll container must take focus to scroll by keyboard (WCAG 2.1.1; axe scrollable-region-focusable), and only in the swipe layout
      tabIndex={tabbable ? 0 : undefined}
      aria-label={ui.swipeRegionLabel}
      className="ld-story-list flex flex-col gap-20 rounded-md lg:gap-0"
    >
      {stories.map((s, i) => (
        <li
          key={s.id}
          id={`feature-${s.id}`}
          ref={(el) => itemRef(i, el)}
          data-index={i}
          data-active={active === i ? "true" : undefined}
          className={`ld-story-item flex flex-col justify-center border-l-4 pl-5 motion-safe:transition-colors motion-safe:duration-500 ${
            active === i ? "lg:border-accent" : ""
          } border-transparent`}
        >
          <p className="font-ui text-sm font-semibold text-accent">
            <span className="tabular">{String(i + 1).padStart(2, "0")}</span> ·{" "}
            {s.kicker}
          </p>
          <DisplayHeading
            as="h3"
            size="story"
            className="mt-3 text-card text-heading"
          >
            <a
              href={`#feature-${s.id}`}
              className="rounded-sm decoration-2 underline-offset-[0.2em] hover:underline"
            >
              {s.title}
            </a>
          </DisplayHeading>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-muted">
            {s.body}
          </p>
          <div
            className={`ld-story-inline mt-8 rounded-md p-5 sm:p-8 ${STORY_TINT[s.tint]}`}
          >
            <LaptopFrame>
              <Screenshot
                name={s.shot}
                alt={s.alt}
                sizes="(min-width: 48rem) 80vw, 85vw"
              />
            </LaptopFrame>
          </div>
        </li>
      ))}
    </ol>
  );
}
