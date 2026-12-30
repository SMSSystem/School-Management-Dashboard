import Screenshot from "./Screenshot";
import { DisplayHeading, SectionHeader } from "./Headings";
import { steps, stepsSection } from "../content";

// Three cards that stack as the page scrolls: each sticks a little lower than the last (5, 6, 7rem), so it slides over
// the one before and leaves a stepped edge. Sticky only where a whole card fits on screen (landing.css, `.ld-step`:
// from 35rem of window height with two columns, 46rem on phones); on shorter windows and landscape phones they simply
// scroll past, so no content is ever covered.
//
// The list is a size container (6.2): a card goes side by side when the list is 45rem wide, by its own space, not the
// window's. At the default root size that is the same moment as the old 48rem window switch (minus the section's 1.5rem
// padding on each side), so the sticky rule in landing.css still matches the layout.
const CARD = [
  "bg-surface-2 text-fg border border-line",
  "bg-pastel-blue text-on-pastel",
  "bg-step-dark text-white on-dark",
];
// Sticky offsets as classes, not `style` attributes, for the strict CSP.
const TOPS = ["top-20", "top-24", "top-28"];

export default function StepCards() {
  return (
    <section
      id="steps"
      aria-labelledby="steps-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="steps-title"
        kicker={stepsSection.kicker}
        title={stepsSection.title}
        align="center"
      />
      <ol className="@container mt-14">
        {steps.map((step, i) => (
          <li
            key={step.n}
            className={`ld-step mb-8 grid overflow-hidden rounded-lg shadow-[0_-0.75rem_2.5rem_-1.5rem_var(--raised-up)] @min-[45rem]:grid-cols-2 ${CARD[i]} ${TOPS[i]}`}
          >
            <div className="flex flex-col justify-center p-8 sm:p-12">
              {/* A gold badge (a decorative mark, 6.1): the number on it is 10.6:1 or more, and screen readers get
                  "Step N:" from the heading instead. */}
              <span
                className="ld-badge grid size-11 place-items-center rounded-sm bg-mark font-ui text-xl font-extrabold tabular text-on-mark"
                aria-hidden="true"
              >
                {step.n}
              </span>
              <DisplayHeading as="h3" size="card" className="mt-4 text-card">
                <span className="sr-only">Step {Number(step.n)}: </span>
                {step.title}
              </DisplayHeading>
              <p className="mt-4 max-w-md text-lg leading-relaxed opacity-90">
                {step.body}
              </p>
            </div>
            <div className="flex items-center p-6 sm:p-10">
              {/* A plain frame for a small crop (not a laptop, which the feature story already shows; P8). The ring is
                  15% of the card's own text colour, so it shows on all three card colours. Stacked, the picture is at
                  most 20rem wide, so a card on a tablet in portrait still fits under its sticky offset (landing.css). */}
              <div className="ld-step-shot mx-auto w-full max-w-xs overflow-hidden rounded-md bg-frame-screen shadow-raised ring-1 ring-current/15 @min-[45rem]:max-w-none [&_img]:h-auto [&_img]:w-full">
                <Screenshot
                  name={step.shot}
                  alt={step.alt}
                  sizes="(min-width: 48rem) 40vw, min(85vw, 20rem)"
                  width={800}
                  height={600}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
