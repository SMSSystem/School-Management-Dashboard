import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { inactivityTimeoutMs } from '@/lib/inactivityTimeout';
import { activityEffect, inactivityState } from '@/lib/inactivityClock';
import { onActivity } from '@/lib/activityBus';
import { deviceOnline } from '@/lib/connectionStatus';
import { idleAction, idleLockState, lockTab, subscribeIdleLock } from '@/lib/offline/idleLock';
import { inactivityText, type IdleAction } from '@/lib/inactivityText';

/** Offline as the connection banner sees it (lib/connectionStatus.ts deviceOnline): decides lock versus sign-out. */
const deviceOffline = () => !deviceOnline();

const TICK_MS = 1000;
// Things the person does. Mouse and keyboard events inside an iframe (a PDF viewer) never reach the page;
// those viewers report through lib/activityBus.ts instead (hooks/useKeepAliveWhileOpen.ts).
// Captured on the window, so scrolling or pressing inside an inner scroll container, a modal or a table counts too
// (scroll does not bubble).
const ACTIVITY_EVENTS = ['mousemove', 'keydown', 'click', 'scroll', 'wheel', 'pointerdown', 'touchstart'] as const;
const ACTIVITY_OPTIONS = { passive: true, capture: true } as const;
// Coming back to the tab is not activity, but it is the moment to look at the clock: a hidden tab's timers
// are throttled and a sleeping laptop's stop, so the tick may not have run for a long time.
const WAKE_EVENTS = ['focus', 'pageshow'] as const;

/** The countdown the dialog shows (components/InactivityWarningDialog.tsx): seconds left, and what happens at zero. */
export type InactivityWarning = { secondsLeft: number; action: IdleAction };

const sameWarning = (a: InactivityWarning | null, b: InactivityWarning | null) =>
  a === b || (!!a && !!b && a.secondsLeft === b.secondsLeft && a.action === b.action);

const noop = () => {};

/**
 * Signs the person out (or locks the tab, offline staff) after the role's idle limit, and returns the countdown for the
 * last 30 seconds (docs/miscellaneous-specs/INACTIVITY_WARNING_SPEC.md). Mounted once, by components/InactivityGuard.tsx.
 *
 * Before the countdown any activity resets the clock. Once it shows, only `stay()` does (the dialog's Stay signed in or
 * Escape): a nudged mouse or a keep-alive ping no longer keeps the session.
 */
export function useInactivityLogout(): {
  warning: InactivityWarning | null;
  stay: () => void;
  signOutNow: () => void;
} {
  const { user, role, signOut } = useAuth();
  // While the tab is locked (offline, slice D) nothing counts: the timer starts afresh once it is unlocked.
  const locked = useSyncExternalStore(subscribeIdleLock, idleLockState, idleLockState) !== null;
  const [warning, setWarning] = useState<InactivityWarning | null>(null);
  // The effect's stay() and signOutNow(), for the dialog; no-ops while no timer runs.
  const stayRef = useRef<() => void>(noop);
  const signOutRef = useRef<() => void>(noop);

  // The functions the effect calls, kept in a ref: signOut is a new function on every render of the provider, and an
  // effect that depended on it would restart the timer (and the warning) each time the provider re-rendered.
  const latest = useRef({ signOut, uid: user?.uid });
  useEffect(() => {
    latest.current = { signOut, uid: user?.uid };
  });

  useEffect(() => {
    // Per role (lib/inactivityTimeout.ts): 5 min for staff, 30 min for students and parents.
    const timeoutMs = inactivityTimeoutMs(role);
    if (timeoutMs === null || locked) return;

    // When the person last did something. Compared with the clock on every tick and on every wake-up,
    // so a throttled or sleeping tab signs out as soon as it runs again instead of when its timer fires.
    let lastActivity = Date.now();
    // Whether the countdown is showing: from then on only stay() resets the clock.
    let warned = false;
    let signingOut = false;

    // Re-renders only when the countdown changes: nothing renders before its last 30 seconds.
    const show = (next: InactivityWarning | null) => {
      warned = next !== null;
      setWarning((prev) => (sameWarning(prev, next) ? prev : next));
    };

    const check = async () => {
      if (signingOut) return;
      const { state, secondsLeft } = inactivityState(lastActivity, Date.now(), timeoutMs);
      if (state === 'expired') {
        signingOut = true;
        show(null);
        // Staff who work offline lock instead while the device is offline (slice D): a sign-out then would delete the
        // device's drafts and leave a sign-in page that can't sign anyone in until the connection returns. The lock
        // screen replaces the page.
        const uid = latest.current.uid;
        if (uid && idleAction({ role, offline: deviceOffline() }) === 'lock') {
          lockTab(uid);
          return;
        }
        try {
          // The sign-out purges the session and reloads to the login page (lib/AuthContext.tsx), which says why.
          await latest.current.signOut(inactivityText.signedOut);
        } catch (err) {
          // Still signed in: try again on the next tick instead of leaving the session open and the timer stopped.
          signingOut = false;
          console.warn('Inactivity sign-out did not finish; trying again', err);
        }
        return;
      }
      if (state === 'warning') {
        // Says what will happen: lock or sign out, as decided at expiry (the connection can change meanwhile).
        show({ secondsLeft, action: idleAction({ role, offline: deviceOffline() }) });
        return;
      }
      show(null);
    };

    // Activity, or the dialog's Stay signed in (`fromStay`). The clock is judged first, so neither revives a session that
    // has already run out; while the countdown shows only Stay counts (lib/inactivityClock.ts activityEffect).
    const respond = (fromStay: boolean) => {
      if (signingOut) return;
      const effect = activityEffect({ lastActivityMs: lastActivity, nowMs: Date.now(), timeoutMs, warned, fromStay });
      if (effect === 'check') {
        void check();
        return;
      }
      if (effect === 'ignore') return;
      lastActivity = Date.now();
      if (warned) show(null);
    };
    const markActive = () => respond(false);
    stayRef.current = () => respond(true);

    // The person pressed Sign Out in the dialog. The timer stands down first: a countdown that reached zero while that
    // sign-out was still finishing would sign out a second time and tell the login page it was for inactivity.
    signOutRef.current = () => {
      if (signingOut) return;
      signingOut = true;
      latest.current.signOut().catch((err) => {
        // Still signed in: the timer takes over again.
        signingOut = false;
        console.warn('Sign-out did not finish', err);
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check();
    };
    const onWake = () => {
      void check();
    };

    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, markActive, ACTIVITY_OPTIONS));
    WAKE_EVENTS.forEach((e) => window.addEventListener(e, onWake));
    document.addEventListener('visibilitychange', onVisibility);
    const stopListening = onActivity(markActive);
    const tick = setInterval(() => void check(), TICK_MS);

    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, markActive, ACTIVITY_OPTIONS));
      WAKE_EVENTS.forEach((e) => window.removeEventListener(e, onWake));
      document.removeEventListener('visibilitychange', onVisibility);
      stopListening();
      clearInterval(tick);
      stayRef.current = noop;
      signOutRef.current = noop;
      show(null);
    };
  }, [role, locked]);

  const stay = useCallback(() => stayRef.current(), []);
  const signOutNow = useCallback(() => signOutRef.current(), []);
  return { warning, stay, signOutNow };
}
