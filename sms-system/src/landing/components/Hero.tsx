import { useRef, type Ref } from "react";
import { Check } from "lucide-react";
import DemoLink from "./DemoLink";
import { LaptopFrame, PhoneFrame, PhoneShot } from "./DeviceFrame";
import Screenshot from "./Screenshot";
import { DisplayHeading } from "./Headings";
import { LOGIN_URL, hero, trust, ui } from "../content";
import { usePointerVars } from "../hooks/usePointerVars";

// The laptop leans up to 4 degrees to face the pointer (landing-motion.css, "Hero laptop tilt").
const TILT = 4;
const tilt = (x: number, y: number) => ({
  "--tilt-x": `${((0.5 - y) * 2 * TILT).toFixed(2)}deg`,
  "--tilt-y": `${((x - 0.5) * 2 * TILT).toFixed(2)}deg`,
});

// Full-width hero that shrinks into an inset rounded card as the page scrolls (.ld-hero-card in landing-motion.css; CSS
// only, static where unsupported or when motion is reduced). Always dark, in both themes, so it is an `on-dark` area.
export default function Hero({ ctaRef }: { ctaRef: Ref<HTMLDivElement> }) {
  const area = useRef<HTMLElement>(null);
  usePointerVars(area, tilt);
  return (
    <section
      ref={area}
      id="top"
      aria-labelledby="hero-title"
      className="relative"
    >
      <div className="ld-hero-card ld-hero-bg on-dark relative overflow-hidden text-white">
        <div
          aria-hidden="true"
          className="ld-glow-hero pointer-events-none absolute -top-40 right-[-10%] size-[46rem] rounded-full opacity-30 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-[80rem] items-center gap-12 px-6 pt-28 pb-16 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:px-10 lg:pt-40 lg:pb-24">
          <div>
            <p className="ld-eyebrow text-gold">{hero.eyebrow}</p>
            <DisplayHeading
              as="h1"
              size="hero"
              id="hero-title"
              className="ld-rise-window mt-4 text-hero"
            >
              {/* The rise moves this span inside the h1, which clips it (landing-motion.css, "Hero headline"). */}
              <span className="ld-rise block">{hero.title}</span>
            </DisplayHeading>
            <p className="mt-6 max-w-xl text-lead leading-relaxed text-white/85">
              {hero.body}
            </p>
            <div ref={ctaRef} className="mt-9 flex flex-col gap-3 sm:flex-row">
              <DemoLink className="ld-btn ld-btn-accent inline-flex min-h-12 px-7" />
              <a
                href={LOGIN_URL}
                className="ld-btn ld-btn-outline inline-flex min-h-12 px-7 text-white [--btn-edge:color-mix(in_oklab,var(--color-white)_80%,transparent)] [--btn-hover:color-mix(in_oklab,var(--color-white)_10%,transparent)]"
              >
                {ui.login}
              </a>
            </div>
          </div>
          {/* A laptop from tablet width up, which tilts towards the pointer; a phone on phones. */}
          <div className="ld-tilt hidden md:block">
            <LaptopFrame>
              <Screenshot
                name={hero.shot}
                alt={hero.shotAlt}
                sizes={hero.shotSizes}
                priority
              />
            </LaptopFrame>
          </div>
          <div className="md:hidden">
            <PhoneFrame>
              <PhoneShot alt={hero.phoneShotAlt} />
            </PhoneFrame>
          </div>
        </div>
        <ul className="relative mx-auto grid max-w-[80rem] gap-x-8 gap-y-3 border-t border-white/15 px-6 py-6 text-sm text-white/85 sm:grid-cols-2 lg:grid-cols-5 lg:px-10">
          {trust.map((item) => (
            <li key={item.text} className="flex items-start gap-2">
              <Check
                className="mt-0.5 size-[1.1em] shrink-0 text-gold"
                aria-hidden="true"
              />
              {item.href ? (
                <a
                  href={item.href}
                  className="rounded-sm text-white underline decoration-gold/70 decoration-1 underline-offset-4 hover:decoration-gold"
                >
                  {item.text}
                </a>
              ) : (
                item.text
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
