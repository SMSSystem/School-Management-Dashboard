// When a downward swipe on a bottom sheet's handle closes it (components/SheetHandle.tsx,
// docs/miscellaneous-specs/DIALOGS_SPEC.md): a long enough drag, or a short quick flick, as phones' own sheets do.
// Pure, so the thresholds can be tested.

/** A drag at least this far down closes the sheet. */
export const SWIPE_CLOSE_PX = 80;
/** A quicker flick closes it from this far... */
export const FLICK_MIN_PX = 30;
/** ...when it's at least this fast (pixels per millisecond, about 0.5 m/s on a phone). */
export const FLICK_SPEED = 0.5;

/** Whether a drag that moved `dy` pixels down (negative is up) over `ms` milliseconds closes the sheet. */
export function swipeCloses(dy: number, ms: number): boolean {
  if (dy >= SWIPE_CLOSE_PX) return true;
  return dy >= FLICK_MIN_PX && ms > 0 && dy / ms >= FLICK_SPEED;
}

/** How far the sheet follows the finger while dragging: down only, never above where it rests. */
export function sheetOffset(dy: number): number {
  return Math.max(0, dy);
}
