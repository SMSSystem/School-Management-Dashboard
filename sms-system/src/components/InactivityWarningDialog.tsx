import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";
import { useAuth } from "@/lib/AuthContext";
import { useConfirmLeave } from "@/hooks/useNavigationGuard";
import { countdownLeft } from "@/lib/inactivityClock";
import { inactivityText, type IdleAction } from "@/lib/inactivityText";
import { lockTab } from "@/lib/offline/idleLock";
import { subscribeToastHosts, topToastHost } from "@/lib/toastHost";

// The countdown before an inactivity sign-out (docs/miscellaneous-specs/INACTIVITY_WARNING_SPEC.md), for the last
// 30 seconds (lib/inactivityClock.ts WARNING_LEAD_MS). Drawn by components/InactivityGuard.tsx while
// hooks/useInactivityLogout.ts reports a warning; it is loaded with the app, never on demand, because it has to show
// offline and just after a deploy, when a lazy chunk may be gone.
//
// - An alert dialog in the top layer (DialogShell `alert`), with the blurred, darker `urgent` backdrop.
// - Stay signed in has the focus; it and Escape are the only ways to keep the session (the hook ignores other activity).
// - Sign Out asks about unsaved changes first, as the header's button does, but not about unsent register saves: they
//   stay on the device and the next sign-in says so (components/attendance/OutboxSignOutDialog.tsx). Offline staff get
//   Lock now instead, since the timeout would lock the tab. The countdown keeps running underneath the question.
// - Screen readers hear the title and the description once, when it opens, and "10 seconds left" once; the big number
//   and the ring are hidden from them.

const RING_RADIUS = 45;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** The tab's title counts down too, so the warning is seen from another tab; the page's own title comes back after. */
function useCountdownTitle(secondsLeft: number, action: IdleAction): void {
  const original = useRef<string | null>(null);
  useEffect(() => {
    original.current = document.title;
    return () => {
      if (original.current !== null) document.title = original.current;
    };
  }, []);
  useEffect(() => {
    if (original.current !== null)
      document.title = inactivityText.tabTitle(
        secondsLeft,
        action,
        original.current,
      );
  }, [secondsLeft, action]);
}

/**
 * A dialog that opens by itself while the countdown shows (an expired register save, say) would cover it. When the most
 * recently opened dialog (lib/toastHost.ts) is not this one, it opens again, on top. Not after the person pressed Sign
 * Out or Lock now: the unsaved-changes question they asked for belongs on top. Once that question closes (Cancel), this
 * dialog is the top one again and goes back to staying on top.
 */
function useStayOnTop(
  mine: RefObject<HTMLElement | null>,
  allowed: RefObject<boolean>,
): number {
  const top = useSyncExternalStore(
    subscribeToastHosts,
    topToastHost,
    () => null,
  );
  const [generation, setGeneration] = useState(0);
  const mounted = useRef(false);
  useEffect(() => {
    // The first value is from before this dialog's own host was added.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const frame = mine.current?.closest("dialog");
    if (!frame || !top) return;
    if (frame.contains(top)) {
      // On top again, as after Cancel on the unsaved-changes question.
      allowed.current = true;
      return;
    }
    if (allowed.current) setGeneration((g) => g + 1);
  }, [top, mine, allowed]);
  return generation;
}

export default function InactivityWarningDialog({
  secondsLeft,
  action,
  onStay,
  onSignOut,
}: {
  secondsLeft: number;
  action: IdleAction;
  onStay: () => void;
  /** Signs out through the timer (hooks/useInactivityLogout.ts signOutNow), which stands down first. */
  onSignOut: () => void;
}) {
  const descriptionId = useId();
  const { user } = useAuth();
  const confirmLeave = useConfirmLeave();
  const content = useRef<HTMLDivElement>(null);
  const raise = useRef(true);
  const generation = useStayOnTop(content, raise);
  useCountdownTitle(secondsLeft, action);

  const leave = () => {
    raise.current = false;
    const uid = user?.uid;
    if (action === "lock") {
      if (uid) confirmLeave(() => lockTab(uid, "manual"));
      return;
    }
    // As the idle sign-out does, this leaves unsent register saves on the device for the next sign-in. It goes through
    // the timer, so a countdown that reaches zero meanwhile doesn't sign out again as "inactive".
    confirmLeave(onSignOut);
  };

  return (
    <DialogShell
      key={generation}
      title={inactivityText.title}
      onClose={onStay}
      alert
      urgent
      describedBy={descriptionId}
    >
      <div ref={content} className="inactivity-body">
        <div className="inactivity-countdown" aria-hidden="true">
          <svg
            className="inactivity-ring text-amber-600 dark:text-amber-400"
            viewBox="0 0 100 100"
            focusable="false"
          >
            <circle
              className="inactivity-ring-track"
              cx="50"
              cy="50"
              r={RING_RADIUS}
            />
            <circle
              className="inactivity-ring-bar"
              cx="50"
              cy="50"
              r={RING_RADIUS}
              strokeDasharray={RING_LENGTH}
              strokeDashoffset={RING_LENGTH * (1 - countdownLeft(secondsLeft))}
              transform="rotate(-90 50 50)"
            />
          </svg>
          <span className="inactivity-count">
            <span className="inactivity-number">{secondsLeft}</span>
            <span className="inactivity-unit">
              {inactivityText.unit(secondsLeft)}
            </span>
          </span>
        </div>
        <p
          id={descriptionId}
          className="inactivity-message text-gray-800 dark:text-gray-100"
        >
          {inactivityText.message(secondsLeft, action)}
        </p>
        <p className="sr-only" aria-live="polite">
          {secondsLeft <= 10 ? inactivityText.tenLeft : ""}
        </p>
        <div className={`inactivity-actions ${DIALOG_ACTIONS_CLS}`}>
          <button
            type="button"
            onClick={leave}
            className={DIALOG_SECONDARY_CLS}
          >
            {action === "lock"
              ? inactivityText.lockNow
              : inactivityText.signOut}
          </button>
          <button
            type="button"
            data-autofocus=""
            onClick={onStay}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            {inactivityText.stay}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}
