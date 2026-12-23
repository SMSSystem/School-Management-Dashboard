import { LogIn, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import HelpTip from "@/components/HelpTip";
import PublicCard, {
  PUBLIC_ALERT_CLS,
  PUBLIC_PRIMARY_CLS,
  PUBLIC_SECONDARY_CLS,
} from "@/components/PublicCard";

// The login page's first screen: sign in to an existing account, or register as a new student. Each choice has a line
// with a help tip above its button (login page redesign L1). The tips say nothing about whether any account exists.
const LINE_CLS = "relative text-center text-sm text-ink-muted";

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
        <div className={LINE_CLS}>
          Already have an account? Sign in.
          <HelpTip label="More about signing in">
            Staff, students and parents sign in with the account their school
            created. If you don't have one, ask your school.
          </HelpTip>
        </div>
        <button
          type="button"
          onClick={onChooseLogin}
          className={`${PUBLIC_PRIMARY_CLS} flex items-center justify-center gap-2`}
        >
          <LogIn className="w-4 h-4" aria-hidden="true" /> Sign In
        </button>
        <div className={`mt-4 ${LINE_CLS}`}>
          New student? Register with your school.
          <HelpTip label="More about registering">
            Registering sends your details to your school. You can sign in once
            the school accepts you and creates your account.
          </HelpTip>
        </div>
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
