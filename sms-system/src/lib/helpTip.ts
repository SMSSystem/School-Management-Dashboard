// When a help tip (components/HelpTip.tsx) is open: a pure reducer, so the rules can be tested without a DOM.
// WCAG 1.4.13 (content on hover or focus): the bubble opens on mouse hover, keyboard focus and tap; it stays open
// while the pointer is over the button or the bubble; Escape closes it without moving focus. A click or tap pins it
// open, so a mouse user who clicks a tip that hover already opened keeps it, and it stays when the mouse moves away;
// a second click, Escape, a press outside or a tap on the bubble closes it. A tip closed on purpose stays closed while
// the pointer is still over it, so it doesn't reopen under the mouse.

export type HelpTipState = {
  open: boolean;
  /** Opened or kept open by a click or tap: leaving with the mouse doesn't close it. */
  pinned: boolean;
  /** Closed on purpose (a click, a tap or Escape) while the mouse is still over it: hovering doesn't reopen it. */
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
  | "bubbleTap" // the bubble itself was clicked or tapped (it can cover the button under it)
  | "escape"
  | "outside"; // a press anywhere outside the button and the bubble

export const HELP_TIP_CLOSED: HelpTipState = {
  open: false,
  pinned: false,
  dismissed: false,
  hovered: false,
};

const closedOnPurpose = (state: HelpTipState): HelpTipState => ({
  ...state,
  open: false,
  pinned: false,
  dismissed: true,
});

export function helpTipReducer(
  state: HelpTipState,
  event: HelpTipEvent,
): HelpTipState {
  switch (event) {
    case "hoverStart":
      return { ...state, hovered: true, open: state.open || !state.dismissed };
    case "hoverEnd":
      return state.pinned ? { ...state, hovered: false } : HELP_TIP_CLOSED;
    case "outside":
      return HELP_TIP_CLOSED;
    case "blur":
      // Clicking the bubble's text takes focus off the button; the pointer is still on the tip, so it stays open.
      return state.hovered ? state : HELP_TIP_CLOSED;
    case "keyboardFocus":
      return { ...state, open: true, dismissed: false };
    case "tap":
      // Closed, or open only because of hover or focus: pin it open. Already pinned: close it.
      return state.open && state.pinned
        ? closedOnPurpose(state)
        : { ...state, open: true, pinned: true, dismissed: false };
    case "bubbleTap":
      return closedOnPurpose(state);
    case "escape":
      return state.open ? closedOnPurpose(state) : state;
  }
}
