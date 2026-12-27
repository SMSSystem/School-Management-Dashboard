import { useInactivityLogout } from "@/hooks/useInactivityLogout";
import InactivityWarningDialog from "@/components/InactivityWarningDialog";

// The inactivity sign-out and its countdown (docs/miscellaneous-specs/INACTIVITY_WARNING_SPEC.md), mounted in the two
// places a signed-in page is drawn: the dashboard layout, and the forced change-password page that Protected.tsx renders
// full-screen for an account whose mustChangePassword flag is still on (without it a browser left there was never
// signed out). A component of its own, so the countdown's once-a-second update re-renders only this, not the layout.
export default function InactivityGuard() {
  const { warning, stay, signOutNow } = useInactivityLogout();
  if (!warning) return null;
  return (
    <InactivityWarningDialog
      secondsLeft={warning.secondsLeft}
      action={warning.action}
      onStay={stay}
      onSignOut={signOutNow}
    />
  );
}
