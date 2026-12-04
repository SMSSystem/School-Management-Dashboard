import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import { FirebaseError } from "firebase/app";
import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { passwordProblem } from "@/lib/passwordPolicy";
import {
  describeActionCodeError,
  normaliseEmail,
  parseContinueUrl,
  requestRef,
} from "@/lib/passwordRequests";
import { NewPasswordFields } from "@/components/NewPasswordFields";
import PublicCard, {
  PUBLIC_PRIMARY_CLS,
  PUBLIC_SECONDARY_CLS,
} from "@/components/PublicCard";

// /password/change: the page Firebase's change-link email opens (the console's action URL; spec section 5.4 of
// internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md). The one-time code is taken out of the address bar
// before anything else runs and is kept only in memory. It is never logged, shown or reported, and nor is the URL or
// the new password. Only confirmPasswordReset spends the code, so a mail scanner that opens the link spends nothing.

type Phase =
  | { kind: "checking" }
  | { kind: "confirm"; email: string }
  | { kind: "form"; email: string }
  | { kind: "done" }
  | { kind: "failed"; message: string }
  | { kind: "wrong-link" };

type LinkParams = {
  mode: string | null;
  code: string | null;
  institutionId: string | null;
};

const TITLES: Record<Phase["kind"], string> = {
  checking: "Checking your link…",
  confirm: "Choose a new password",
  form: "Choose a new password",
  done: "Your password has been changed",
  failed: "This link can't be used",
  "wrong-link": "This link can't be used here",
};

// The parameters most recently taken from the address. Kept here as well as in state because React's Strict Mode runs
// the state initialiser twice in development, and the second run finds the address bar already cleaned.
let taken: LinkParams = { mode: null, code: null, institutionId: null };

/** Reads Firebase's query, then removes it from the address bar and history. */
function takeLinkParams(): LinkParams {
  if (window.location.search) {
    const query = new URLSearchParams(window.location.search);
    taken = {
      mode: query.get("mode"),
      code: query.get("oobCode"),
      institutionId: parseContinueUrl(
        query.get("continueUrl"),
        window.location.origin,
      ),
    };
    window.history.replaceState(null, "", "/password/change");
  }
  return taken;
}

function errorCode(err: unknown): string | undefined {
  return err instanceof FirebaseError ? err.code : undefined;
}

export default function PasswordChangeLinkPage() {
  const { user } = useAuth();
  // Read during the first render so the code leaves the address bar before any effect or child can see it.
  const [link] = useState<LinkParams>(takeLinkParams);
  const [phase, setPhase] = useState<Phase>(() =>
    link.mode === "resetPassword" && link.code
      ? { kind: "checking" }
      : link.mode
        ? { kind: "wrong-link" }
        : {
            kind: "failed",
            message: describeActionCodeError("auth/invalid-action-code"),
          },
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (phase.kind !== "checking" || !link.code) return;
    let live = true;
    verifyPasswordResetCode(auth, link.code).then(
      (email) => live && setPhase({ kind: "confirm", email }),
      (err) =>
        live &&
        setPhase({
          kind: "failed",
          message: describeActionCodeError(errorCode(err)),
        }),
    );
    return () => {
      live = false;
    };
  }, [phase.kind, link.code]);

  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: window.innerWidth < 640 });
  }, [phase.kind]);

  const signInTo = user
    ? "/dashboard"
    : link.institutionId
      ? `/login/${link.institutionId}`
      : "/login";
  const signInLabel = user ? "Go to the dashboard" : "Go to sign in";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (phase.kind !== "form" || !link.code) return;
    const newErr = newPassword
      ? (passwordProblem(newPassword) ?? undefined)
      : "New password is required.";
    const confirmErr =
      newPassword !== confirmPassword ? "Passwords do not match." : undefined;
    setFieldErrors({ newPassword: newErr, confirmPassword: confirmErr });
    if (newErr || confirmErr) return;
    setFormError(null);
    setWorking(true);
    try {
      await confirmPasswordReset(auth, link.code, newPassword);
    } catch (err) {
      const code = errorCode(err);
      setWorking(false);
      if (code === "auth/weak-password")
        setFieldErrors({ newPassword: describeActionCodeError(code) });
      else if (
        code === "auth/network-request-failed" ||
        code === "auth/too-many-requests"
      )
        setFormError(describeActionCodeError(code));
      else setPhase({ kind: "failed", message: describeActionCodeError(code) });
      return;
    }
    // Best effort: mark the school's request as changed so an administrator can send the "was this you?" notice. A
    // link from Manage Admins has no request; any failure is ignored and the person sees the same result.
    if (link.institutionId) {
      await updateDoc(
        requestRef(db, link.institutionId, normaliseEmail(phase.email)),
        {
          status: "changed",
          changedAt: serverTimestamp(),
        },
      ).catch(() => undefined);
    }
    setWorking(false);
    setPhase({ kind: "done" });
  };

  return (
    <PublicCard ref={headingRef} title={TITLES[phase.kind]}>
      {user && phase.kind !== "done" && (
        <p className="mb-5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          You are signed in as {user.email}. If this link is for your own
          account, you may be asked to sign in again afterwards.
        </p>
      )}

      {phase.kind === "checking" && (
        <p role="status" className="text-center text-sm text-slate-600">
          Checking your link…
        </p>
      )}

      {phase.kind === "confirm" && (
        <div className="space-y-5">
          <p className="text-center text-sm text-slate-700">
            Change the password for{" "}
            <strong className="break-all">{phase.email}</strong>?
          </p>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              className={PUBLIC_PRIMARY_CLS}
              onClick={() => setPhase({ kind: "form", email: phase.email })}
            >
              Yes, choose a new password
            </button>
            <Link to={signInTo} className={PUBLIC_SECONDARY_CLS}>
              No, take me back
            </Link>
          </div>
        </div>
      )}

      {phase.kind === "form" && (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {/* Lets password managers save the new password against the right account. */}
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={phase.email}
            readOnly
            hidden
          />
          <p className="text-sm text-slate-700">
            For <strong className="break-all">{phase.email}</strong>
          </p>
          <NewPasswordFields
            newPassword={newPassword}
            confirmPassword={confirmPassword}
            onNewPasswordChange={(value) => {
              setNewPassword(value);
              setFieldErrors((p) => ({ ...p, newPassword: undefined }));
            }}
            onConfirmPasswordChange={(value) => {
              setConfirmPassword(value);
              setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
            }}
            errors={fieldErrors}
          />
          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </p>
          )}
          <button
            type="submit"
            disabled={working}
            className={PUBLIC_PRIMARY_CLS}
          >
            {working ? "Changing…" : "Change password"}
          </button>
        </form>
      )}

      {phase.kind === "done" && (
        <div role="status" className="space-y-5 text-sm text-slate-700">
          <p>
            You can now sign in with your new password. If you did not ask for
            this, contact your school straight away.
          </p>
          <Link
            to={signInTo}
            className={
              PUBLIC_PRIMARY_CLS + " inline-flex items-center justify-center"
            }
          >
            {signInLabel}
          </Link>
        </div>
      )}

      {(phase.kind === "failed" || phase.kind === "wrong-link") && (
        <div className="space-y-5 text-sm text-slate-700">
          <p role="alert">
            {phase.kind === "failed"
              ? phase.message
              : "This link is not for changing a password."}
          </p>
          <Link to={signInTo} className={PUBLIC_SECONDARY_CLS}>
            {signInLabel}
          </Link>
        </div>
      )}
    </PublicCard>
  );
}
