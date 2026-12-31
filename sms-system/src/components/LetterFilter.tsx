import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ALL } from "@/lib/listFilters";
import { LETTERS, letterChip } from "@/lib/peopleFilters";
import { moveRovingFocus } from "@/lib/rovingFocus";

// The first-letter chips on the people lists (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, 7.2).
//
// Keyboard: the row is a toolbar with one Tab stop (a roving tabindex). Left and Right move between
// chips, Home and End jump to the ends, and Enter or Space presses the chip under focus. A letter
// nobody's first name starts with is marked aria-disabled and does nothing when pressed, but it stays
// focusable, so the arrow keys never skip unpredictably (WAI-ARIA toolbar practice). A pressed letter
// that loses its matches because another filter changed stays pressed; the count line then says so.
//
// Phones: one row you swipe sideways (scroll-snap, overscroll contained, a thin visible scrollbar and an
// edge fade, styled by .letter-filter in src/index.css). From md up the chips wrap. Targets are 44 px
// on a touch screen. No touch-action is set, so a finger on the row can still scroll the page up and down and
// pinch-zoom. The pressed chip is scrolled into view, smoothly only without reduced motion.

const CHIPS = [ALL, ...LETTERS];

const CHIP_BASE =
  "letter-chip shrink-0 snap-start inline-flex items-center justify-center gap-1 rounded-full border text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 dark:focus-visible:outline-sky-300";
// Pressed: white on sky-700 (about 5.9:1) plus a check, so it is not shown by colour alone. Dimmed: a dashed
// border and grey text that still reads at 4.5:1 or more in both themes.
const CHIP_LOOK = {
  pressed: "bg-sky-700 border-sky-700 text-white font-semibold",
  dimmed:
    "bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 border-dashed",
  normal:
    "bg-white dark:bg-gray-900 border-gray-400 dark:border-gray-500 text-gray-800 dark:text-gray-100 font-medium",
} as const;

export default function LetterFilter({
  active,
  enabled,
  onChange,
  id,
}: {
  active: string;
  /** The letters at least one row would match (the "All" chip is always enabled). */
  enabled: ReadonlySet<string>;
  onChange: (letter: string) => void;
  id?: string;
}) {
  const activeIndex = Math.max(0, CHIPS.indexOf(active));
  const [focusIndex, setFocusIndex] = useState(activeIndex);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Keep the Tab stop on the pressed chip when the choice changes from outside (Clear all).
  useEffect(() => setFocusIndex(activeIndex), [activeIndex]);

  // Bring the pressed chip into view in the swipeable row (a remembered letter far along the row). Only
  // the row scrolls, sideways; the page itself never moves.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chip = buttons.current[activeIndex];
    const box = row.current;
    if (!chip || !box || box.scrollWidth <= box.clientWidth) return;
    const left =
      chip.getBoundingClientRect().left -
      box.getBoundingClientRect().left +
      box.scrollLeft;
    if (
      left >= box.scrollLeft &&
      left + chip.offsetWidth <= box.scrollLeft + box.clientWidth
    )
      return;
    const smooth = window.matchMedia?.(
      "(prefers-reduced-motion: no-preference)",
    ).matches;
    box.scrollTo({
      left: Math.max(0, left - 8),
      behavior: smooth ? "smooth" : "auto",
    });
  }, [activeIndex]);

  // The far-edge fade shows only while more chips are hidden off the end of the row.
  const [more, setMore] = useState(false);
  useEffect(() => {
    const box = row.current;
    if (!box) return;
    const update = () =>
      setMore(box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
    update();
    box.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      box.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Move from the chip that has focus now (not the last rendered state), so quick key presses never skip.
    const current = buttons.current.indexOf(e.target as HTMLButtonElement);
    const next = moveRovingFocus(
      current >= 0 ? current : focusIndex,
      e.key,
      CHIPS.length,
    );
    if (next === null) return;
    e.preventDefault();
    setFocusIndex(next);
    buttons.current[next]?.focus();
  };

  return (
    <div
      ref={row}
      data-more={more}
      id={id}
      role="toolbar"
      aria-label="Filter by first letter"
      onKeyDown={onKeyDown}
      className="letter-filter flex gap-2 overflow-x-auto snap-x snap-proximity overscroll-x-contain p-1 md:flex-wrap md:overflow-visible"
    >
      {CHIPS.map((value, i) => {
        const chip = letterChip(value, active, enabled);
        return (
          <button
            key={value || "all"}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            tabIndex={i === focusIndex ? 0 : -1}
            aria-pressed={chip.look === "pressed"}
            aria-disabled={chip.inert || undefined}
            aria-label={chip.label}
            onFocus={() => setFocusIndex(i)}
            onClick={() => chip.next !== null && onChange(chip.next)}
            className={`${CHIP_BASE} ${CHIP_LOOK[chip.look]}`}
          >
            {chip.look === "pressed" && (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span aria-hidden="true">{chip.text}</span>
          </button>
        );
      })}
    </div>
  );
}
