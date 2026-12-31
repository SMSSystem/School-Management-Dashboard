import { ChevronDown } from "lucide-react";
import DemoLink from "./DemoLink";
import { SectionHeader } from "./Headings";
import { DEMO_URL, faq } from "../content";

// The FAQ (LANDING_REDESIGN_SPEC.md 7.2, LR43). Each question is a native <details>: it opens with a click, Enter or
// Space with or without JavaScript, and screen readers announce the summary as an expandable button. The question is
// plain text in the summary, not a heading, since a heading there loses its meaning to screen readers. Every question
// starts closed, both prerendered and in the browser, so there is no state, no effect and no error boundary. Several
// can be open at once (no `name` attribute). Chromium's find-in-page opens a closed question that holds a match.

const LINK =
  "rounded-sm underline decoration-accent decoration-1 underline-offset-4 hover:decoration-2";

/** The answer, with its link (if any) in place of the words it covers. */
function Answer({ a, link }: (typeof faq.items)[number]) {
  if (!link) return <>{a}</>;
  const [before, after] = a.split(link.text);
  return (
    <>
      {before}
      {link.href === DEMO_URL ? (
        <DemoLink className={`inline-flex items-center gap-0.5 ${LINK}`}>
          {link.text}
        </DemoLink>
      ) : (
        <a href={link.href} className={LINK}>
          {link.text}
        </a>
      )}
      {after}
    </>
  );
}

export default function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="mx-auto max-w-[75rem] px-6 py-24 lg:px-10 lg:py-32"
    >
      <SectionHeader id="faq-title" kicker={faq.kicker} title={faq.title}>
        <p className="mt-5 max-w-2xl text-lead text-pretty text-muted">
          {faq.body}
        </p>
      </SectionHeader>
      <ul className="ld-faq mt-12 max-w-3xl">
        {faq.items.map((item) => (
          <li key={item.q}>
            <details className="ld-faq-card rounded-lg border border-line bg-surface-2">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-5 py-3 font-ui font-bold text-heading">
                {item.q}
                <ChevronDown
                  className="ld-faq-chevron size-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-5 pb-5 text-pretty text-muted">
                <Answer {...item} />
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
