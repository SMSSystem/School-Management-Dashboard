import { useRef, type ReactNode } from "react";
import { EyeOff, Lock, Scale, ShieldCheck } from "lucide-react";
import { SectionHeader } from "./Headings";
import { privacy } from "../content";
import { useInView } from "../hooks/useInView";
import { usePointerVars } from "../hooks/usePointerVars";

const ICONS = [ShieldCheck, Lock, EyeOff, Scale];

// A soft gold light follows the pointer inside each card (landing-motion.css, "Privacy card spotlight").
const spot = (x: number, y: number) => ({
  "--x": `${(x * 100).toFixed(1)}%`,
  "--y": `${(y * 100).toFixed(1)}%`,
});

function Card({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null);
  usePointerVars(ref, spot);
  return (
    <li
      ref={ref}
      className="ld-spotlight relative isolate rounded-md border border-white/10 bg-white/[0.04] p-7"
    >
      {children}
    </li>
  );
}

// The page's dark band: night blue in light mode. In dark mode (where the page itself is night blue) it goes deeper
// (`--privacy-bg`), with thin edges and a faint gold glow, so it still reads as its own section.
// The cards slide in one after another the first time the list reaches the screen: `data-revealed` starts the CSS
// transitions in landing-motion.css ("Privacy cards slide in"), staggered there by `:nth-child`. The prerendered page
// has no `data-revealed`, which is fine: the cards are hidden only under `html.js` with motion allowed.
export default function PrivacyBand() {
  const [listRef, revealed] = useInView<HTMLUListElement>(
    "0px 0px -15% 0px",
    false,
    true,
  );
  return (
    <section
      id="privacy"
      aria-labelledby="privacy-title"
      className="on-dark relative overflow-hidden bg-privacy text-white dark:border-y dark:border-white/10"
    >
      <div
        aria-hidden="true"
        className="ld-glow-privacy pointer-events-none absolute -top-48 left-1/2 hidden size-[52rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl dark:block"
      />
      {/* A size container (6.2): the cards go to two and four columns by the space they have. 37rem and 59rem are the
          room the old 40rem and 64rem window switches gave them (minus this box's padding), so four columns now start
          a little earlier, at about 62rem, where they already fit. */}
      <div className="@container relative mx-auto max-w-[80rem] px-6 py-24 lg:px-10 lg:py-32">
        <SectionHeader
          id="privacy-title"
          kicker={privacy.kicker}
          title={privacy.title}
          tone="onDark"
        >
          <p className="mt-5 max-w-2xl text-lead text-white/80">
            {privacy.body}
          </p>
        </SectionHeader>
        <ul
          ref={listRef}
          data-revealed={revealed || undefined}
          className="ld-privacy-cards mt-14 grid gap-5 @min-[37rem]:grid-cols-2 @min-[59rem]:grid-cols-4"
        >
          {privacy.points.map((p, i) => {
            const Icon = ICONS[i];
            return (
              <Card key={p.title}>
                <Icon className="size-7 text-gold" aria-hidden="true" />
                <h3 className="mt-5 font-ui text-lg font-bold">{p.title}</h3>
                <p className="mt-2 leading-relaxed text-white/75">{p.body}</p>
              </Card>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
