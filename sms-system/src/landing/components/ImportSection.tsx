import {
  BookOpenCheck,
  CalendarCheck,
  ClipboardList,
  Scale,
  Table2,
  UserPlus,
} from "lucide-react";
import { SectionHeader } from "./Headings";
import { ImportMock } from "./mocks/ImportMock";
import { ReplayButton } from "./ReplayButton";
import { usePlayOnce } from "../hooks/usePlayOnce";
import { importData } from "../content";

// The Import section, "Bring your records with you" (LANDING_REDESIGN_SPEC.md 7.6, LR21, LR41): the lead, the mock
// of a Gradebook import with its Replay, what you can import (one tile per target of the app's Import Data page), and
// the lines for schools coming from paper and for later imports. The copy and its sources are in content/import.ts.
//
// The mock plays once, like the live register (hooks/usePlayOnce.ts): with JavaScript and motion allowed, CSS shows
// the first upload from the first paint, and the final state is the prerendered HTML. `still` is the error fallback.

// One icon per tile, in the order of importData.tiles.
const ICONS = [
  UserPlus,
  CalendarCheck,
  BookOpenCheck,
  Table2,
  ClipboardList,
  Scale,
];

export default function ImportSection({ still = false }: { still?: boolean }) {
  const { ref, state, run, canReplay, replayRef, onAnimationEnd, replay } =
    usePlayOnce(still, "ld-imp-done");
  return (
    <section
      id="import"
      aria-labelledby="import-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="import-title"
        kicker={importData.kicker}
        title={importData.title}
        align="center"
      >
        <p className="mx-auto mt-5 max-w-2xl text-lead text-pretty text-muted">
          {importData.body}
        </p>
      </SectionHeader>
      <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:items-start">
        <div
          ref={ref}
          className="ld-import"
          data-state={state}
          onAnimationEnd={onAnimationEnd}
        >
          <div
            role="img"
            aria-label={importData.description}
            className="mx-auto max-w-xl overflow-hidden rounded-lg border border-line shadow-raised"
          >
            <div aria-hidden="true">
              <ImportMock key={run} />
            </div>
          </div>
          <ReplayButton
            show={canReplay}
            playing={state === "playing"}
            buttonRef={replayRef}
            onClick={replay}
            text={importData.replay}
            label={importData.replayLabel}
          />
        </div>
        <div>
          <p className="text-pretty text-fg">{importData.paper}</p>
          <ul
            aria-label={importData.tilesLabel}
            className="mt-6 grid gap-4 sm:grid-cols-2"
          >
            {importData.tiles.map((tile, i) => {
              const Icon = ICONS[i];
              return (
                <li
                  key={tile.label}
                  className="ld-import-tile rounded-lg border border-line bg-surface-2 p-4"
                >
                  <h3 className="flex items-center gap-2 font-ui text-base font-bold text-heading">
                    <Icon
                      className="size-4 shrink-0 text-accent-text"
                      aria-hidden="true"
                    />
                    {tile.label}
                  </h3>
                  <p className="mt-1.5 text-sm text-pretty text-muted">
                    {tile.body}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-6 text-pretty text-fg">{importData.anyTime}</p>
        </div>
      </div>
    </section>
  );
}
