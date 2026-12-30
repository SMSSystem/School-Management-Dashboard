import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { SectionHeader } from "./Headings";
import { included } from "../content";

// Everything included (LANDING_REDESIGN_SPEC.md 7.7, LR20, LR24, LR42): every page in the app's sidebar, in its
// groups, one line each. The copy and its sources are in content/included.ts.
//
// Each group is a native <details>, so it opens without JavaScript and screen readers announce it as a button. The
// summary holds no heading (a heading inside a summary loses its meaning to screen readers); a visually hidden h3
// before each group keeps heading navigation.
// - The prerendered HTML has every group open, so without JavaScript the page reads in full.
// - From 64rem the groups sit open in columns; below it they start closed. With JavaScript, CSS shows them closed
//   below 64rem from the first paint (`html.js .ld-included:not([data-ready])`), so nothing flashes open; after
//   hydration an effect sets each group's `open` and follows the width across 64rem. A group the visitor has opened
//   or closed keeps that state.
// - `open` is set on the elements after hydration, never by React, so the first render matches the prerendered HTML
//   (7.9). `still` is the error fallback: every group open, no effects.

/** Where the groups sit open in columns; the same width as `lg:` and the first-paint rule in landing-sections.css. */
const WIDE = "(min-width: 64rem)";

export default function EverythingIncluded({
  still = false,
}: {
  still?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (still || !el) return;
    const groups = [...el.querySelectorAll<HTMLDetailsElement>("details")];
    // A summary is clicked by a pointer, Enter or Space alike; from then on that group is the visitor's.
    const touched = new WeakSet<HTMLDetailsElement>();
    const onClick = (e: MouseEvent) => {
      const summary = (e.target as Element).closest("summary");
      if (summary?.parentElement instanceof HTMLDetailsElement)
        touched.add(summary.parentElement);
    };
    const wide = window.matchMedia(WIDE);
    const sync = () => {
      for (const g of groups) if (!touched.has(g)) g.open = wide.matches;
    };
    sync();
    setReady(true);
    el.addEventListener("click", onClick);
    wide.addEventListener("change", sync);
    return () => {
      el.removeEventListener("click", onClick);
      wide.removeEventListener("change", sync);
    };
  }, [still]);

  return (
    <section
      id="included"
      aria-labelledby="included-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="included-title"
        kicker={included.kicker}
        title={included.title}
        align="center"
      >
        <p className="mx-auto mt-5 max-w-2xl text-lead text-pretty text-muted">
          {included.body}
        </p>
      </SectionHeader>
      <div
        ref={root}
        className="ld-included mt-12"
        data-ready={ready || undefined}
        data-still={still || undefined}
      >
        {included.groups.map((group) => (
          <div key={group.name} className="ld-inc-group">
            <h3 className="sr-only">{group.name}</h3>
            <details
              open
              className="ld-inc-card rounded-lg border border-line bg-surface-2"
            >
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2.5 font-ui font-bold text-heading">
                <span>
                  {group.name}{" "}
                  <span className="font-semibold text-muted">
                    <span className="sr-only">, </span>
                    {group.items.length}
                    <span className="sr-only">
                      {group.items.length === 1 ? " page" : " pages"}
                    </span>
                  </span>
                </span>
                <ChevronDown
                  className="ld-inc-chevron size-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
              </summary>
              <ul className="space-y-3 px-4 pb-4">
                {group.items.map((item) => (
                  <li key={item.name}>
                    <p className="font-ui font-semibold text-heading">
                      {item.href ? (
                        <a
                          href={item.href}
                          className="rounded-sm underline decoration-accent decoration-1 underline-offset-4 hover:decoration-2"
                        >
                          {item.name}
                        </a>
                      ) : (
                        item.name
                      )}
                    </p>
                    <p className="mt-0.5 text-sm text-pretty text-muted">
                      {item.line}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        ))}
      </div>
    </section>
  );
}
