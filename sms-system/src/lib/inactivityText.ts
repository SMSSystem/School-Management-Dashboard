// The inactivity countdown's wording (components/InactivityWarningDialog.tsx, hooks/useInactivityLogout.ts,
// docs/miscellaneous-specs/INACTIVITY_WARNING_SPEC.md). Kept in one place so it can be read and tested together.
// `action` is what happens when the time runs out: staff who work offline lock while offline, everyone else signs out
// (lib/offline/idleLock.ts idleAction).

export type IdleAction = "lock" | "sign-out";

const seconds = (n: number) => (n === 1 ? "1 second" : `${n} seconds`);

export const inactivityText = {
  title: "Are you still there?",
  /** The dialog's description, read by screen readers when it opens. */
  message: (secondsLeft: number, action: IdleAction) =>
    action === "lock"
      ? `You've been inactive, so the screen will lock in ${seconds(secondsLeft)}.`
      : `You've been inactive, so you'll be signed out in ${seconds(secondsLeft)}.`,
  /** The word under the big number. */
  unit: (secondsLeft: number) => (secondsLeft === 1 ? "second" : "seconds"),
  stay: "Stay signed in",
  signOut: "Sign Out",
  lockNow: "Lock now",
  /** Spoken once, by a polite live region, when ten seconds are left. */
  tenLeft: "10 seconds left.",
  /** The browser tab's title while the countdown shows, so it's seen from another tab: "(0:25) Signing out · …". */
  tabTitle: (secondsLeft: number, action: IdleAction, original: string) =>
    `(0:${String(secondsLeft).padStart(2, "0")}) ${action === "lock" ? "Locking" : "Signing out"} · ${original}`,
  /** Shown on the login page after an inactivity sign-out (lib/sessionPurge.ts stashAccountNotice). */
  signedOut: "You were signed out because you were inactive.",
};
