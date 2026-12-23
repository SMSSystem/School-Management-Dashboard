import { LogIn, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import PublicCard, {
  PUBLIC_ALERT_CLS,
  PUBLIC_PRIMARY_CLS,
  PUBLIC_SECONDARY_CLS,
} from "@/components/PublicCard";

// The login page's first screen: sign in to an existing account, or register as a new student.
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
      intro="Sign in to an existing account, or register as a new student"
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
          <p className="text-sm text-red-700">{accountNotice}</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onChooseLogin}
          className={`${PUBLIC_PRIMARY_CLS} flex items-center justify-center gap-2`}
        >
          <LogIn className="w-4 h-4" aria-hidden="true" /> Sign In
        </button>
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
