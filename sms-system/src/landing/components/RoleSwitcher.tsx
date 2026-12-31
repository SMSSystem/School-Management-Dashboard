import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { SectionHeader } from "./Headings";
import Screenshot from "./Screenshot";
import { roles } from "../content";

// Who it's for (LANDING_REDESIGN_SPEC.md 7.1, LR9, LR44): a tab per role, each showing a sentence, three points and
// that role's home page in the demo school. The copy and its sources are in content/roles.ts.
//
// - Without JavaScript, and in the error fallback (`still`), the four roles are stacked, each under its own h3, and
//   there is no tab row.
// - With JavaScript the roles become ARIA tabs (the APG tabs pattern, selection follows focus): a click or the arrow
//   keys (wrapping), Home and End choose a role, only the chosen tab is a tab stop, and only its panel shows. The panel
//   holds nothing focusable, so it is a tab stop itself (tabIndex 0). The first role is chosen at the start, and nothing
//   changes on its own.
// - The prerendered HTML holds the tab row and every panel, with no ARIA roles and nothing hidden, so the first client
//   render matches it (7.9). From the first paint, `html.js` CSS (landing-sections.css) shows the tab row, hides the
//   h3s visually (the tab names them) and shows only the first panel, so nothing flashes; after hydration an effect
//   sets `ready`, which adds the roles and `hidden`. `data-selected` marks the chosen tab in both, so it is styled the
//   same before and after.
// - Pictures are lazy, so only the shown panel's picture loads, in the current theme only (Screenshot).
//
// Known limits:
// - If the page's script never loads after landing-boot.js has set `html.js`, the tab row shows but does nothing and
//   only the first role shows, as the workflow cards' closed cards do (7.9).
// - Find-in-page cannot reach the other roles' text while their panels are `hidden`. The workflow cards use
//   `hidden="until-found"`, but here a match would also have to choose its tab (a `beforematch` handler), which the
//   section does not need: every role's words are one click away.
export default function RoleSwitcher({ still = false }: { still?: boolean }) {
  const [ready, setReady] = useState(false);
  const [chosen, setChosen] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const items = roles.items;

  useEffect(() => {
    if (!still) setReady(true);
  }, [still]);

  const choose = (i: number) => {
    const next = (i + items.length) % items.length;
    setChosen(next);
    tabs.current[next]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = {
      ArrowRight: chosen + 1,
      ArrowLeft: chosen - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!(e.key in keys)) return;
    e.preventDefault();
    choose(keys[e.key]);
  };

  return (
    <section
      id="roles"
      aria-labelledby="roles-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="roles-title"
        kicker={roles.kicker}
        title={roles.title}
        align="center"
      >
        <p className="mx-auto mt-5 max-w-2xl text-lead text-pretty text-muted">
          {roles.body}
        </p>
      </SectionHeader>
      <div
        className="ld-roles mt-12"
        data-ready={ready || undefined}
        data-still={still || undefined}
      >
        {!still && (
          <div
            className="ld-roles-tabs"
            role={ready ? "tablist" : undefined}
            aria-label={ready ? roles.tabsLabel : undefined}
            onKeyDown={ready ? onKeyDown : undefined}
          >
            {items.map((role, i) => (
              <button
                key={role.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                id={`role-tab-${role.id}`}
                role={ready ? "tab" : undefined}
                aria-selected={ready ? i === chosen : undefined}
                aria-controls={ready ? `role-panel-${role.id}` : undefined}
                tabIndex={ready && i !== chosen ? -1 : undefined}
                data-selected={i === chosen || undefined}
                onClick={() => choose(i)}
                className="ld-role-tab min-h-11 rounded-full border border-line bg-surface-2 px-5 py-2 font-ui font-bold text-heading hover:border-primary data-[selected]:border-primary data-[selected]:bg-primary data-[selected]:text-on-primary"
              >
                {role.tab}
              </button>
            ))}
          </div>
        )}
        {items.map((role, i) => (
          <div
            key={role.id}
            id={`role-panel-${role.id}`}
            role={ready ? "tabpanel" : undefined}
            aria-labelledby={ready ? `role-tab-${role.id}` : undefined}
            tabIndex={ready ? 0 : undefined}
            hidden={ready && i !== chosen}
            className="ld-role-panel grid items-center gap-8 rounded-lg lg:grid-cols-5 lg:gap-12"
          >
            <div className="lg:col-span-2">
              <h3 className="ld-role-h3 font-display text-2xl font-semibold text-heading">
                {role.tab}
              </h3>
              <p className="mt-2 font-ui text-xl font-bold text-pretty text-heading">
                {role.sentence}
              </p>
              <ul className="mt-6 space-y-4">
                {role.points.map((point) => (
                  <li key={point} className="flex gap-3 text-pretty text-muted">
                    <Check
                      className="mt-0.5 size-5 shrink-0 text-accent-text"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
            {/* A plain frame, as the step pictures have (P8): the whole home page, 16:10. */}
            <div className="ld-role-shot overflow-hidden lg:col-span-3 rounded-md bg-frame-screen shadow-raised ring-1 ring-current/15 [&_img]:h-auto [&_img]:w-full">
              <Screenshot
                name={role.shot}
                alt={role.alt}
                sizes="(min-width: 75rem) 41rem, (min-width: 64rem) 55vw, calc(100vw - 3rem)"
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
