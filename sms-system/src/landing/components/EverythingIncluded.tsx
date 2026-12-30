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
// - From 64rem the groups sit open in three columns; below it they stack and start closed. With JavaScript, CSS shows
//   them closed below 64rem from the first paint (`html.js .ld-included:not([data-ready])`, in landing.css), so nothing
//   flashes open; after hydration an effect sets each group's `open` and follows the width across 64rem. A group the
//   visitor has opened or closed, or that find-in-page opened, keeps that state.
// - The columns are fixed wrappers filled in order (`COLUMNS`), not CSS columns, so closing a group on a wide screen
//   shortens only its own column and no other group moves. Reading and tab order stay the list's order.
// - `open` is set on the elements after hydration, never by React, so the first render matches the prerendered HTML
//   (7.9). `still` is the error fallback: every group open, no effects.
//
// Known limit: if the page's script never loads after landing-boot.js has set `html.js`, the groups stay closed on
// phones and tablets, as the workflow cards' closed cards do (7.9).

/** Where the groups sit open in columns; the same width as `lg:` and the first-paint rule in landing.css. */
const WIDE = "(min-width: 64rem)";

type Group = (typeof included.groups)[number];

/** Splits the groups, in order, into three columns whose tallest is as short as it can be (a summary weighs 2, an item
 *  3), by trying every pair of cut points. A tie goes to the later cuts, so a short column falls last, not first. Pure,
 *  so the prerendered page and the browser get the same columns. */
function toThreeColumns(groups: Group[]): Group[][] {
  const height = (gs: Group[]) =>
    gs.reduce((sum, g) => sum + 2 + 3 * g.items.length, 0);
  let best: Group[][] = [groups];
  let tallest = Infinity;
  for (let i = 1; i < groups.length - 1; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const cols = [groups.slice(0, i), groups.slice(i, j), groups.slice(j)];
      const max = Math.max(...cols.map(height));
      if (max <= tallest) [best, tallest] = [cols, max];
    }
  return best;
}

const COLUMNS = toThreeColumns(included.groups);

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
    // The state this effect last gave each group. A `toggle` that leaves a group in any other state came from the
    // visitor (a click, Enter or Space) or from find-in-page; from then on that group is theirs.
    const given = new WeakMap<HTMLDetailsElement, boolean>();
    const touched = new WeakSet<HTMLDetailsElement>();
    const onToggle = (e: Event) => {
      const g = e.target;
      if (g instanceof HTMLDetailsElement && g.open !== given.get(g))
        touched.add(g);
    };
    const wide = window.matchMedia(WIDE);
    const sync = () => {
      for (const g of groups)
        if (!touched.has(g)) {
          given.set(g, wide.matches);
          g.open = wide.matches;
        }
    };
    sync();
    setReady(true);
    // `toggle` does not bubble, so it is caught on the way down.
    el.addEventListener("toggle", onToggle, true);
    wide.addEventListener("change", sync);
    return () => {
      el.removeEventListener("toggle", onToggle, true);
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
        {COLUMNS.map((column) => (
          <div key={column[0].name} className="ld-inc-col">
            {column.map((group) => (
              <div key={group.name}>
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
        ))}
      </div>
    </section>
  );
}
