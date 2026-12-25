import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useReducer,
  useRef,
} from "react";
import { CircleHelp } from "lucide-react";
import { HELP_TIP_CLOSED, helpTipReducer } from "@/lib/helpTip";

// A "?" button in the card's top-right corner that shows a short explanation in a bubble under it (the login page's
// first screen, through PublicCard's `corner`). The rules for opening and closing are in lib/helpTip.ts. It is a real
// button with aria-expanded, so it works by keyboard, tap and screen reader; no Popover API, which Safari 16.4 lacks.
// The button and the bubble place themselves against the card box (PublicCard makes it `relative`). The button has no
// `title`: the bubble is its tooltip, and the browser's own would show on top of it after a second's hover.

const LEAVE_DELAY_MS = 150;

export default function HelpTip({
  label,
  children,
}: {
  /** The button's name, such as "Help with signing in and registering". Never contains another button's words. */
  label: string;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(helpTipReducer, HELP_TIP_CLOSED);
  const bubbleId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef<number | undefined>(undefined);

  // Moving from the button to the bubble crosses a small gap: wait a moment before closing.
  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(leaveTimer.current);
    dispatch("hoverStart");
  };
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(
      () => dispatch("hoverEnd"),
      LEAVE_DELAY_MS,
    );
  };
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    if (!state.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dispatch("escape");
    };
    const onPointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Node;
      if (
        !buttonRef.current?.contains(target) &&
        !bubbleRef.current?.contains(target)
      )
        dispatch("outside");
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [state.open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={state.open}
        aria-controls={bubbleId}
        onClick={() => dispatch("tap")}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible"))
            dispatch("keyboardFocus");
        }}
        onBlur={() => dispatch("blur")}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className="absolute top-2 right-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-faint hover:bg-panel hover:text-ink aria-expanded:bg-panel aria-expanded:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <CircleHelp className="h-5 w-5" aria-hidden="true" />
      </button>
      <div
        ref={bubbleRef}
        id={bubbleId}
        hidden={!state.open}
        // The bubble can cover the heading and the first line under it; a tap on the bubble closes it.
        onClick={() => dispatch("bubbleTap")}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className="help-tip-bubble absolute inset-x-4 top-14 z-20 origin-top-right space-y-2 rounded-lg border border-line bg-card px-3.5 py-2.5 text-left text-xs leading-relaxed text-ink-soft shadow-lg sm:inset-x-6"
      >
        {children}
      </div>
    </>
  );
}
