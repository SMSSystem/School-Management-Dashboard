// The inactivity logout's decision, as a pure function of three times (hooks/useInactivityLogout.ts).
//
// The hook used to count with setTimeout. A background tab's timers are throttled (to once a minute after
// five minutes hidden, in Chrome) and a sleeping laptop stops them altogether, so a staff member who left
// a tab open at lunch could come back to a signed-in session long past the five minutes. The hook now
// remembers when the person last did something and asks this function, on a one second tick and again the
// moment the tab is shown, focused or restored, how long ago that was.

export type InactivityState = 'active' | 'warning' | 'expired';

/**
 * How long before the sign-out the countdown dialog appears (components/InactivityWarningDialog.tsx). At least 20 s, so
 * the person has time to act (WCAG 2.2.1); 30 s leaves room to notice it and reach the button.
 */
export const WARNING_LEAD_MS = 30 * 1000;

export function inactivityState(
  lastActivityMs: number,
  nowMs: number,
  timeoutMs: number,
  warningLeadMs: number = WARNING_LEAD_MS,
): { state: InactivityState; secondsLeft: number } {
  // A clock set backwards is not inactivity.
  const idle = Math.max(0, nowMs - lastActivityMs);
  if (idle >= timeoutMs) return { state: 'expired', secondsLeft: 0 };
  const secondsLeft = Math.ceil((timeoutMs - idle) / 1000);
  if (idle >= timeoutMs - warningLeadMs) return { state: 'warning', secondsLeft };
  return { state: 'active', secondsLeft };
}

/** How much of the countdown is left, from 1 (all of WARNING_LEAD_MS) to 0: the dialog's ring. */
export function countdownLeft(secondsLeft: number): number {
  return Math.min(Math.max((secondsLeft * 1000) / WARNING_LEAD_MS, 0), 1);
}

/**
 * What a sign of activity does. After the deadline it only makes the hook look at the clock: activity never revives a
 * session that has run out (a laptop that slept, then a key press before the tick). While the countdown shows
 * (`warned`), only the dialog's Stay signed in or Escape (`fromStay`) keeps the session: a nudged mouse, a key press or
 * a keep-alive ping is ignored. Otherwise the clock starts again.
 */
export function activityEffect(p: {
  lastActivityMs: number;
  nowMs: number;
  timeoutMs: number;
  warned: boolean;
  fromStay: boolean;
}): 'check' | 'ignore' | 'reset' {
  if (inactivityState(p.lastActivityMs, p.nowMs, p.timeoutMs).state === 'expired') return 'check';
  if (p.warned && !p.fromStay) return 'ignore';
  return 'reset';
}
