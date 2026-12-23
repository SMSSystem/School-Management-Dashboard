import { Link } from "react-router-dom";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import { PLATFORM_ADMIN_SENTINEL } from "@/lib/pendingLoginInstitution";
import type { DirectoryOption } from "@/lib/registrationDirectory";

// The sign-in page's "Forgot password?" link (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.1).
// It shows only when the chosen institution has turned forgot-password requests on; the email typed so far travels in
// router state, never in the address. Platform administrators are not offered the flow (decision D8). Links only: the
// e2e login() helper finds the Sign In button by a loose name match, so nothing here may be a button.

const LINK_CLS =
  "rounded-sm font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-offset-2";

// A 44px-tall tap area around the 12px text; the negative margins keep the row it sits in the same height.
const TAP_AREA_CLS = "-my-3.5 -mr-1 inline-flex min-h-11 items-center px-1";

type Props = {
  institutionId: string;
  institution: DirectoryOption | undefined;
  email: string;
};

export function ForgotPasswordLink({
  institutionId,
  institution,
  email,
}: Props) {
  if (institutionId === PLATFORM_ADMIN_SENTINEL) {
    return (
      <span className="text-xs text-slate-600">
        Platform administrators: contact the platform owner.
      </span>
    );
  }
  if (!isForgotPasswordOpen(institution)) return null;
  return (
    <Link
      to={`/password/forgot/${institutionId}`}
      state={{ email }}
      className={`${TAP_AREA_CLS} text-xs ${LINK_CLS}`}
    >
      Forgot password?
    </Link>
  );
}

/** The hint after three failed sign-ins: a link to ask for a change when the institution takes requests. */
export function ForgotPasswordHint({
  institutionId,
  institution,
  email,
}: Props) {
  if (
    institutionId !== PLATFORM_ADMIN_SENTINEL &&
    isForgotPasswordOpen(institution)
  ) {
    return (
      <p className="mt-5 text-xs text-center text-slate-600">
        Forgot your password?{" "}
        <Link
          to={`/password/forgot/${institutionId}`}
          state={{ email }}
          className={LINK_CLS}
        >
          Ask for a change
        </Link>
      </p>
    );
  }
  return (
    <p className="mt-5 text-xs text-center text-slate-500">
      Forgot password? Contact your administrator.
    </p>
  );
}
