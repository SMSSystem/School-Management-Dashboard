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

// A "?" button that shows a short explanation in a bubble under the line it sits on (the login page's first screen).
// The rules for opening and closing are in lib/helpTip.ts. It is a real button with aria-expanded, so it works by
// keyboard, tap and screen reader; no Popover API, which Safari 16.4 lacks. The bubble is placed against the nearest
// positioned ancestor, so put the tip inside an element with `relative` that spans the card's width.

const LEAVE_DELAY_MS = 150;

export default function HelpTip({
  label,
  children,
}: {
  /** The button's name, such as "More about registering". Never the exact words of another button on the page. */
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
        className="-my-2.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full align-middle text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
      >
        <CircleHelp className="h-4 w-4" aria-hidden="true" />
      </button>
      <div
        ref={bubbleRef}
        id={bubbleId}
        hidden={!state.open}
        // The bubble can cover the button under it; a tap on the bubble closes it.
        onClick={() => dispatch("bubbleTap")}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className="help-tip-bubble absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs leading-relaxed text-slate-700 shadow-lg"
      >
        {children}
      </div>
    </>
  );
}
