import { LogIn, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import HelpTip from "@/components/HelpTip";
import PublicCard, {
  PUBLIC_ALERT_CLS,
  PUBLIC_PRIMARY_CLS,
  PUBLIC_SECONDARY_CLS,
} from "@/components/PublicCard";

// The login page's first screen: sign in to an existing account, or register as a new student. Each choice has a line
// above its button, and one help tip in the card's corner explains both (L1, revised 2026-12-24: one tip instead of one
// per line). The tip says nothing about whether any account exists, and its name never contains "Sign In": the e2e
// login() helper finds the Sign In button by a loose name match.
const LINE_CLS = "text-center text-sm text-ink-muted";
const LEAD_CLS = "block font-semibold text-ink";

export default function ChoiceView({
  onChooseLogin,
  onChooseRegister,
}: {
  onChooseLogin: () => void;
  onChooseRegister: () => void;
}) {
  // A session ended for a reason (displaced by another sign-in, or an inactive
  // account) sends the user back here, to the first screen, not the form: show
  // the explanation where they land.
  const { accountNotice } = useAuth();
  return (
    <PublicCard
      title="Welcome"
      corner={
        <HelpTip label="Help with signing in and registering">
          <p>
            <strong className={LEAD_CLS}>Sign In</strong>
            Use the account your school created for you. No account? Ask your
            school.
          </p>
          <p>
            <strong className={LEAD_CLS}>Register</strong>
            For new students: send your details to your school. You can sign in
            once it creates your account. Staff and parents don't register;
            your school creates your account.
          </p>
        </HelpTip>
      }
      media={
        <img
          src="/logo.png"
          alt="Platform logo"
          className="w-12 h-12 object-contain"
        />
      }
    >
      {accountNotice && (
        <div role="alert" className={`mb-5 ${PUBLIC_ALERT_CLS}`}>
          <p className="text-sm text-alert-ink">{accountNotice}</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <p className={LINE_CLS}>Already have an account? Sign in.</p>
        <button
          type="button"
          onClick={onChooseLogin}
          className={`${PUBLIC_PRIMARY_CLS} flex items-center justify-center gap-2`}
        >
          <LogIn className="w-4 h-4" aria-hidden="true" /> Sign In
        </button>
        <p className={`mt-4 ${LINE_CLS}`}>
          New student? Register with your school.
        </p>
        <button
          type="button"
          onClick={onChooseRegister}
          className={`${PUBLIC_SECONDARY_CLS} gap-2 tracking-wide`}
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" /> Register
        </button>
      </div>
    </PublicCard>
  );
}
