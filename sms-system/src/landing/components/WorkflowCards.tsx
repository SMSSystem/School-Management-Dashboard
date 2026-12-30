import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ArrowRight } from "lucide-react";
import { SectionHeader } from "./Headings";
import { AssignmentMock } from "./mocks/AssignmentMock";
import { ExamMock } from "./mocks/ExamMock";
import { GradebookMock } from "./mocks/GradebookMock";
import { PlanMock } from "./mocks/PlanMock";
import { ReportCardMock } from "./mocks/ReportCardMock";
import { useInView } from "../hooks/useInView";
import { type WorkflowId, workflows } from "../content";

// The workflow cards (LANDING_REDESIGN_SPEC.md, 7.5, LR17, LR18, LR40): five disclosures, Plan → Assignments → Exams →
// Gradebook → Report cards. One is open at a time, the first at the start; a card opens on click, tap, Enter or
// Space, never on hover, and nothing moves on its own. Left, Right, Up, Down, Home and End move focus between the
// card buttons without opening one.
//
// Keep the mocks true: each copies an app page (the lesson plan, an assignment's rubric grading, an online exam's
// marked attempt, the Gradebook, the report card; each mock's file names its source). Re-check them whenever those
// pages' labels or layout change.
//
// Hydration (7.9). The prerendered HTML has every card open, so without JavaScript every card shows, stacked, and
// every button says it is expanded. With JavaScript, CSS shows only the first card from the first paint
// (`html.js .ld-flow:not([data-ready])`), so nothing flashes; after hydration an effect sets `ready`, the state takes
// over, and the closed panels get `hidden="until-found"` (plain `hidden` where it is not supported), set outside
// React's props so React never undoes it. Find-in-page opens a closed card through `beforematch`.
//
// Mocks play once each time their card opens, in under 2 s: CSS keyframes in landing-motion.css ("Workflow cards"),
// started by `data-play` on the panel, restarted by remounting the mock (`key`). The first card's plays when the
// section is first well on screen; until then, with JavaScript and motion allowed, it waits empty. With reduced
// motion, without JavaScript, in the collapsed cards' peeks and in the error fallback (`still`), every mock shows its
// final state.
const MOCKS: Record<WorkflowId, () => ReactNode> = {
  plan: PlanMock,
  assignments: AssignmentMock,
  exams: ExamMock,
  gradebook: GradebookMock,
  reportCards: ReportCardMock,
};

const KEYS: Record<string, (i: number, n: number) => number> = {
  ArrowRight: (i, n) => (i + 1) % n,
  ArrowDown: (i, n) => (i + 1) % n,
  ArrowLeft: (i, n) => (i - 1 + n) % n,
  ArrowUp: (i, n) => (i - 1 + n) % n,
  Home: () => 0,
  End: (_, n) => n - 1,
};

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function WorkflowCards({ still = false }: { still?: boolean }) {
  const { cards } = workflows;
  const [ref, seen] = useInView<HTMLDivElement>(
    "0px 0px -25% 0px",
    false,
    true,
  );
  // The peeks are drawn only once the section is within a screen of the window, so they cost nothing on first load.
  const [nearRef, near] = useInView<HTMLElement>("100% 0px", false, true);
  const { ready, open, play, openCard } = useFlowState(still, seen);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const panels = useRef<(HTMLDivElement | null)[]>([]);

  useFindablePanels(panels, ready, open, openCard);

  // Arrow keys, Home and End move focus between the card buttons; they never open a card.
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, from: number) {
    const move = KEYS[e.key];
    if (!move) return;
    e.preventDefault();
    buttons.current[move(from, cards.length)]?.focus();
  }

  return (
    <section
      ref={nearRef}
      id="workflows"
      aria-labelledby="workflows-title"
      className="mx-auto max-w-[75rem] px-6 pt-8 pb-24 lg:px-10 lg:pb-32"
    >
      <SectionHeader
        id="workflows-title"
        kicker={workflows.kicker}
        title={workflows.title}
        align="center"
      >
        <p className="mx-auto mt-5 max-w-2xl text-lead text-pretty text-muted">
          {workflows.body}
        </p>
      </SectionHeader>
      <div
        ref={ref}
        className="ld-flow mt-12"
        data-ready={ready || undefined}
        data-seen={(ready && seen) || undefined}
        data-still={still || undefined}
      >
        {cards.map((card, i) => (
          <FlowCard
            key={card.id}
            card={card}
            number={i + 1}
            open={!ready || open === i}
            peek={ready && near}
            run={play?.card === i ? play.run : undefined}
            buttonRef={(el) => {
              buttons.current[i] = el;
            }}
            panelRef={(el) => {
              panels.current[i] = el;
            }}
            onOpen={() => openCard(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
          />
        ))}
        {/* Last, so the cards are the row's first children (the `:first-child` rules in landing-sections.css). */}
        <div className="ld-flow-line" aria-hidden="true" />
      </div>
    </section>
  );
}

// Which card is open, and which mock is playing. `ready` turns on after hydration (never in the fallback, `still`).
// `run` counts plays, so a new one remounts the mock and restarts its animations.
function useFlowState(still: boolean, seen: boolean) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(0);
  const [play, setPlay] = useState<{ card: number; run: number } | null>(null);
  const openRef = useRef(0);

  // Opening the open card again does nothing, so one card is always open.
  const openCard = useCallback((i: number) => {
    if (openRef.current === i) return;
    openRef.current = i;
    setOpen(i);
    if (!reducedMotion()) setPlay((p) => ({ card: i, run: (p?.run ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!still) setReady(true);
  }, [still]);

  // The first card's mock plays when the section is first well on screen, if that card is still the open one.
  useEffect(() => {
    if (!ready || !seen || reducedMotion()) return;
    setPlay((p) => p ?? { card: 0, run: 0 });
  }, [ready, seen]);

  return { ready, open, play, openCard };
}

// Closed panels stay findable by find-in-page where the browser can (hidden="until-found"; plain `hidden` elsewhere),
// set outside React's props so React never undoes it. When the browser reveals one (find-in-page, or going to an
// element inside it), `beforematch` opens its card.
function useFindablePanels(
  panels: RefObject<(HTMLDivElement | null)[]>,
  ready: boolean,
  open: number,
  openCard: (i: number) => void,
) {
  useEffect(() => {
    if (!ready) return;
    const findable = "onbeforematch" in document.body;
    panels.current.forEach((el, i) => {
      if (!el) return;
      if (i === open) el.removeAttribute("hidden");
      else el.setAttribute("hidden", findable ? "until-found" : "");
    });
  }, [panels, ready, open]);

  useEffect(() => {
    if (!ready) return;
    const off = panels.current.map((el, i) => {
      const onMatch = () => openCard(i);
      el?.addEventListener("beforematch", onMatch);
      return () => el?.removeEventListener("beforematch", onMatch);
    });
    return () => off.forEach((f) => f());
  }, [panels, ready, openCard]);
}

type Card = (typeof workflows.cards)[number];

// One card: its button (in an h3), a peek of its mock for the closed row layout (`peek`, after hydration), and its
// panel. `run` is set while its
// mock plays; a new run remounts the mock, which restarts its animations.
function FlowCard({
  card,
  number,
  open,
  peek,
  run,
  buttonRef,
  panelRef,
  onOpen,
  onKeyDown,
}: {
  card: Card;
  number: number;
  open: boolean;
  peek: boolean;
  run: number | undefined;
  buttonRef: (el: HTMLButtonElement | null) => void;
  panelRef: (el: HTMLDivElement | null) => void;
  onOpen: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const Mock = MOCKS[card.id];
  return (
    <div
      className="ld-flow-card rounded-lg border border-line bg-surface-2 p-4 shadow-raised sm:p-5"
      data-open={open}
    >
      <h3>
        <button
          ref={buttonRef}
          type="button"
          id={`flow-${card.id}`}
          aria-expanded={open}
          aria-controls={`flow-${card.id}-panel`}
          onClick={onOpen}
          onKeyDown={onKeyDown}
          className="ld-flow-button flex w-full min-h-11 items-center gap-3 rounded-md text-left font-ui text-base font-bold text-heading"
        >
          <span className="ld-badge tabular inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-mark text-sm font-extrabold text-on-mark">
            {number}
          </span>
          {card.label}
        </button>
      </h3>
      {/* Only after hydration, near the section: peeks show only in the JavaScript row, and leaving them out of the
          prerendered HTML and the first render keeps the first load lighter. The row's height is fixed, so they appear
          without moving anything. */}
      {peek && (
        <div className="ld-flow-peek" inert aria-hidden="true">
          <Mock />
        </div>
      )}
      <div
        ref={panelRef}
        id={`flow-${card.id}-panel`}
        role="region"
        aria-labelledby={`flow-${card.id}`}
        className="ld-flow-panel"
        data-play={run === undefined ? undefined : true}
      >
        <p className="mt-4 font-display text-xl font-semibold text-heading">
          {card.title}
        </p>
        <p className="mt-2 text-pretty text-muted">{card.body}</p>
        {card.unshipped && (
          <p className="mt-2 text-pretty text-muted">{card.unshipped}</p>
        )}
        <div
          role="img"
          aria-label={card.description}
          className="ld-flow-mock mt-4 overflow-hidden rounded-md border border-line"
        >
          <div aria-hidden="true">
            <Mock key={run ?? "still"} />
          </div>
        </div>
        <p className="mt-4 flex items-center gap-1.5 font-ui text-sm font-semibold text-fg">
          {card.next ? (
            <>
              {workflows.feedsInto}
              <ArrowRight className="size-4" aria-hidden="true" />
              {card.next}
            </>
          ) : (
            card.last
          )}
        </p>
      </div>
    </div>
  );
}
