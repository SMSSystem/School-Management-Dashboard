import { LaptopFrame } from "./DeviceFrame";
import Screenshot from "./Screenshot";
import { stories } from "../content";
import { STORY_TINT } from "./storyTint";

// Wide screens with JavaScript only (landing.css, "Feature story"): one sticky picture that follows the item in the
// middle of the screen, with a progress rail under it (one segment per feature, the current one filled). A visual
// duplicate of what the list already says, so it is hidden from screen readers and the rail is not clickable: the
// feature titles in the list are the links (6.3).
export default function StorySticky({ active }: { active: number }) {
  return (
    <div className="ld-story-sticky" aria-hidden="true">
      <div className="sticky top-28">
        <div
          className={`ld-story-frame relative aspect-[5/4] overflow-hidden rounded-md motion-safe:transition-colors motion-safe:duration-500 ${STORY_TINT[stories[active].tint]}`}
        >
          {stories.map((s, i) => (
            <div
              key={s.id}
              className={`ld-story-layer absolute inset-0 flex items-center p-10 ${
                active === i
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-4 opacity-0"
              }`}
            >
              <LaptopFrame>
                <Screenshot
                  name={s.shot}
                  alt=""
                  sizes="(min-width: 64rem) 45vw, 1px"
                />
              </LaptopFrame>
            </div>
          ))}
        </div>
        <div className="ld-rail mt-5 flex gap-2">
          {stories.map((s, i) => (
            <span
              key={s.id}
              data-current={active === i ? "true" : undefined}
              className={`ld-rail-seg h-1.5 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-500 ${
                active === i ? "bg-accent" : "bg-line"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
