// When a help tip (components/HelpTip.tsx) is open: a pure reducer, so the rules can be tested without a DOM.
// WCAG 1.4.13 (content on hover or focus): the bubble opens on mouse hover, keyboard focus and tap; it stays open
// while the pointer is over the button or the bubble; Escape closes it without moving focus. A tip closed by a tap or
// by Escape stays closed while the pointer is still over it, so it doesn't reopen under the mouse.

export type HelpTipState = {
  open: boolean;
  /** Closed on purpose (a tap or Escape) while the mouse is still over it: hovering doesn't reopen it. */
  dismissed: boolean;
  /** The mouse is over the button or the bubble. */
  hovered: boolean;
};

export type HelpTipEvent =
  | "hoverStart" // a mouse moved onto the button or the bubble
  | "hoverEnd" // the mouse left both (after the short grace delay)
  | "keyboardFocus" // the button got focus that shows a focus ring (Tab, not a tap)
  | "blur" // the button lost focus
  | "tap" // the button was clicked, tapped or pressed with Enter or Space
  | "escape"
  | "outside"; // a press anywhere outside the button and the bubble

export const HELP_TIP_CLOSED: HelpTipState = {
  open: false,
  dismissed: false,
  hovered: false,
};

export function helpTipReducer(
  state: HelpTipState,
  event: HelpTipEvent,
): HelpTipState {
  switch (event) {
    case "hoverStart":
      return { ...state, hovered: true, open: state.open || !state.dismissed };
    case "hoverEnd":
    case "outside":
      return HELP_TIP_CLOSED;
    case "blur":
      // Clicking the bubble's text takes focus off the button; the pointer is still on the tip, so it stays open.
      return state.hovered ? state : HELP_TIP_CLOSED;
    case "keyboardFocus":
      return { ...state, open: true, dismissed: false };
    case "tap":
      return { ...state, open: !state.open, dismissed: state.open };
    case "escape":
      return state.open ? { ...state, open: false, dismissed: true } : state;
  }
}
