import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { moveRovingFocus } from "@/lib/rovingFocus";
import { clampPage } from "@/lib/documentViewer/viewerLogic";

// The document viewer's toolbar (DOCUMENT_VIEWER_SPEC.md sections 9.2 and 12.3): the page box and the zoom controls,
// as one Tab stop. ← and → move between its controls, and Home and End go to the first and last (a roving tabindex,
// as components/LetterFilter.tsx does, DV17); in the page box the arrows move the caret, as in any text box. It wraps
// to a second row where the controls don't fit (DV29), and every control keeps its 44px target. A line parts it from
// the pages: above it on a phone, where it sits at the bottom, and below it from 768px, where it sits under the header
// (DV37).

export type ToolbarButton = {
  kind: "button";
  key: string;
  /** The accessible name and the title (DESIGN_PRINCIPLES.md: a title on every control). */
  label: string;
  icon?: ReactNode;
  /** Visible text, when the button shows words rather than an icon ("100%"). */
  text?: string;
  /** A zoom choice that is the one in use. */
  pressed?: boolean;
  /** Why it can't be pressed now, shown as its title; it stays focusable (aria-disabled). */
  disabledReason?: string;
  onPress: () => void;
};

export type ToolbarPageBox = {
  kind: "page";
  key: string;
  page: number;
  pages: number;
  onGo: (page: number) => void;
};

export type ToolbarText = { kind: "text"; key: string; text: string };

export type ToolbarItem = ToolbarButton | ToolbarPageBox | ToolbarText;

/** A control's look: slate, with a visible pressed state and a 2px focus ring (sections 12.2 and 12.5). */
export const VIEWER_BUTTON_CLS =
  "dv-button inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-sm text-slate-700 hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 aria-pressed:bg-slate-200 aria-pressed:font-semibold aria-disabled:cursor-not-allowed aria-disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-700 dark:active:bg-slate-600 dark:aria-pressed:bg-slate-600";

export default function ViewerToolbar({
  label,
  items,
}: {
  label: string;
  items: ToolbarItem[];
}) {
  const controls = items.filter((item) => item.kind !== "text");
  const [focusIndex, setFocusIndex] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const current = Math.min(focusIndex, controls.length - 1);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement) return;
    const next = moveRovingFocus(current, e.key, controls.length);
    if (next === null) return;
    e.preventDefault();
    setFocusIndex(next);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="toolbar"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="dv-toolbar flex shrink-0 flex-wrap items-center justify-center gap-x-1 gap-y-1 border-t border-slate-200 md:border-t-0 md:border-b bg-white px-2 py-1 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
    >
      {items.map((item) => {
        if (item.kind === "text")
          return (
            <span
              key={item.key}
              className="min-w-[3.5rem] text-center text-sm tabular-nums"
            >
              {item.text}
            </span>
          );
        const index = controls.indexOf(item);
        const roving = {
          tabIndex: index === current ? 0 : -1,
          onFocus: () => setFocusIndex(index),
          ref: (el: HTMLElement | null) => {
            refs.current[index] = el;
          },
        };
        return item.kind === "page" ? (
          <PageBox
            key={item.key}
            page={item.page}
            pages={item.pages}
            onGo={item.onGo}
            roving={roving}
          />
        ) : (
          <button
            key={item.key}
            type="button"
            {...roving}
            title={item.disabledReason ?? item.label}
            aria-pressed={item.pressed}
            aria-disabled={item.disabledReason ? true : undefined}
            onClick={item.disabledReason ? undefined : item.onPress}
            className={VIEWER_BUTTON_CLS}
          >
            {item.icon}
            {item.text ? <span aria-hidden="true">{item.text}</span> : null}
            <span className="sr-only">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

type Roving = {
  tabIndex: number;
  onFocus: () => void;
  ref: (el: HTMLElement | null) => void;
};

/** "Page [3] of 12": shows the page in view and takes a number to go to, on Enter or when focus leaves it. */
function PageBox({
  page,
  pages,
  onGo,
  roving,
}: Omit<ToolbarPageBox, "kind" | "key"> & { roving: Roving }) {
  const [draft, setDraft] = useState<string | null>(null);
  const go = () => {
    if (draft === null) return;
    const target = clampPage(Number(draft), pages);
    setDraft(null);
    onGo(target);
  };
  const label = `Page number, 1 to ${pages}`;
  return (
    <label className="inline-flex min-h-11 items-center gap-1 px-1 text-sm">
      <span aria-hidden="true">Page</span>
      <input
        {...roving}
        type="text"
        inputMode="numeric"
        enterKeyHint="go"
        autoComplete="off"
        aria-label={label}
        title={label}
        value={draft ?? String(page)}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          go();
        }}
        onBlur={go}
        size={Math.max(2, String(pages).length)}
        className="min-h-11 rounded-md border border-slate-300 bg-white px-1 text-center tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
      />
      <span aria-hidden="true">of {pages}</span>
    </label>
  );
}
