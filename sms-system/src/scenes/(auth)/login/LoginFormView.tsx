import {
  type ComponentProps,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
  useEffect,
  useState,
} from "react";
import { FirebaseError } from "firebase/app";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { onLoadError } from "@/lib/reportError";
import {
  describeSignInFailure,
  isUnexplainedSignInCode,
} from "@/lib/signInFailure";
import {
  fetchAllInstitutions,
  type DirectoryOption,
} from "@/lib/registrationDirectory";
import {
  setPendingLoginInstitution,
  PLATFORM_ADMIN_SENTINEL,
} from "@/lib/pendingLoginInstitution";
import type { LoginLink } from "@/lib/loginEmail/loginLink";
import { defaultPasswordForLinkRole } from "@/lib/roleDefaultPasswords";
import { emailPattern } from "@/lib/fieldPatterns";
import PublicCard, {
  PUBLIC_ALERT_CLS,
  PUBLIC_PRIMARY_CLS,
} from "@/components/PublicCard";
import { ButtonSpinner } from "@/components/ButtonSpinner";
import {
  InstitutionSelect,
  INSTITUTION_HINT,
} from "@/components/InstitutionSelect";
import { ForgotPasswordHint } from "@/components/ForgotPasswordLink";
import LoginCredentialFields from "./LoginCredentialFields";

const BACK_CLS =
  "mb-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-sm px-1 text-xs text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40";

function validateEmail(value: string): string | undefined {
  if (!value.trim()) return "Email is required.";
  if (!emailPattern.test(value.trim()))
    return "Please enter a valid email address.";
  return undefined;
}

function validatePassword(value: string): string | undefined {
  if (!value) return "Password is required.";
  return undefined;
}

// Under the email and password: a form-wide error, Sign In, the way out of first-login mode, and the hint after three
// failed tries.
function SignInActions({
  message,
  loading,
  linkMode,
  onOwnPassword,
  showHint,
  forgotProps,
}: {
  message: string | null | undefined;
  loading: boolean;
  linkMode: boolean;
  onOwnPassword: () => void;
  showHint: boolean;
  forgotProps: ComponentProps<typeof ForgotPasswordHint>;
}) {
  return (
    <>
      {message && (
        <div role="alert" className={PUBLIC_ALERT_CLS}>
          <p className="text-sm text-red-700">{message}</p>
        </div>
      )}

      <button type="submit" disabled={loading} className={PUBLIC_PRIMARY_CLS}>
        {loading ? <ButtonSpinner label="Signing in…" /> : "Sign In"}
      </button>

      {linkMode && (
        <button
          type="button"
          onClick={onOwnPassword}
          className="w-full min-h-11 rounded-sm text-xs text-slate-600 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40"
        >
          I already have my own password
        </button>
      )}

      {showHint && <ForgotPasswordHint {...forgotProps} />}
    </>
  );
}

// failedAttempts is lifted to LoginPage (not local to this component) so it
// survives clicking "← Back" then "Sign In" again — LoginFormView unmounts on
// Back, which would otherwise silently reset the "too many attempts" hint
// (STUDENT_REGISTRATION_FORM_CODE_REVIEW_FINDINGS.md #11). Every other field
// here stays local and does reset on remount, which is the desired behavior
// for a password field left in a form the visitor navigated away from.
export default function LoginFormView({
  onBack,
  failedAttempts,
  setFailedAttempts,
  link,
  initialInstitutionId,
}: {
  onBack: () => void;
  failedAttempts: number;
  setFailedAttempts: Dispatch<SetStateAction<number>>;
  link: LoginLink | null;
  initialInstitutionId: string | null;
}) {
  const location = useLocation();
  const { signIn, accountNotice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [globalError, setGlobalError] = useState<string | null>(
    (location.state as { error?: string } | null)?.error ?? null,
  );
  const [loading, setLoading] = useState(false);

  // Required before Email/Password appear — the selection is written to
  // sessionStorage right before signIn() and compared against the
  // resolved account's institutionId by PostLoginInstitutionGate once
  // auth completes. See docs/login/LOGIN_ARCHITECTURE.md.
  const [institutions, setInstitutions] = useState<DirectoryOption[]>([]);
  const [selectedInstitutionId, setSelectedInstitutionId] = useState(
    link?.institutionId ?? initialInstitutionId ?? "",
  );
  // The wide two-column card (from a 64rem window, PublicCard layout="split"). It opens on the first pick and then
  // stays open for the visit, even if the placeholder is picked again: on Windows the arrow keys change a closed
  // select one option at a time, so closing it would make the card flicker (login redesign L6). A sign-in link or a
  // /login/:institutionId address opens it straight away.
  const [wide, setWide] = useState(Boolean(selectedInstitutionId));
  const pickInstitution = (id: string) => {
    setSelectedInstitutionId(id);
    if (id) setWide(true);
  };

  // First-login mode (an emailed link): the password box is hidden and the
  // role's default password is used on submit. It ends, showing the normal
  // box, as soon as a sign-in with that password fails or the person asks
  // (a person who already changed their password must never be stuck behind
  // a hidden box). INSTITUTION_LOGIN_EMAILS_SPEC.md section 4.3.
  const [linkMode, setLinkMode] = useState(link !== null);

  useEffect(() => {
    fetchAllInstitutions().then((list) => {
      setInstitutions(list);
      // A link naming an institution that is not in the directory is ignored.
      if (link && !list.some((i) => i.id === link.institutionId)) {
        setSelectedInstitutionId("");
        setLinkMode(false);
      }
      // So is a /login/:institutionId address naming one.
      if (
        !link &&
        initialInstitutionId &&
        !list.some((i) => i.id === initialInstitutionId)
      ) {
        setSelectedInstitutionId("");
      }
    }, onLoadError("the list of institutions"));
  }, [link, initialInstitutionId]);

  // A deactivated account signs in successfully against Firebase Auth, then
  // AuthContext reads its profile, sees status 'inactive' and signs it back out
  // with a notice. onSubmit() returned before that happened, so the spinner is
  // still on — stop it now that there's an explanation to show.
  useEffect(() => {
    if (accountNotice) setLoading(false);
  }, [accountNotice]);

  const selectedInstitution = institutions.find(
    (i) => i.id === selectedInstitutionId,
  );
  const forgotProps = {
    institutionId: selectedInstitutionId,
    institution: selectedInstitution,
    email,
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const emailErr = validateEmail(email);
    const passErr = linkMode ? undefined : validatePassword(password);
    if (emailErr || passErr) {
      setFieldErrors({ email: emailErr, password: passErr });
      return;
    }
    setFieldErrors({});
    setGlobalError(null);
    setLoading(true);
    setPendingLoginInstitution(selectedInstitutionId);
    const { error: authError } = await signIn(
      email,
      linkMode && link ? defaultPasswordForLinkRole(link.code) : password,
    );
    if (authError) {
      const code =
        authError instanceof FirebaseError ? authError.code : undefined;
      // Only a wrong password or email says so; every other failure (too many tries, a network
      // or Firebase problem) gets its own message and does not count as a failed attempt.
      const failure = describeSignInFailure(code, linkMode);
      if (isUnexplainedSignInCode(code))
        console.warn(
          "Sign-in failed with an unexplained error:",
          code ?? "(no code)",
        );
      if (failure.leaveLinkMode) setLinkMode(false);
      if (failure.field) setFieldErrors({ [failure.field]: failure.message });
      else setGlobalError(failure.message);
      if (failure.countsAsAttempt) setFailedAttempts((n) => n + 1);
      setPassword("");
      setLoading(false);
    }
    // On success, deliberately no navigate() call here — PostLoginInstitutionGate
    // (still mounted, since this component only ever renders inside the /login
    // route) picks up the resulting AuthContext change itself, performs the
    // institution match check, and owns all post-auth navigation. Navigating
    // here directly would change the URL away from /login before that check
    // can run, bypassing it entirely. See docs/login/LOGIN_ARCHITECTURE.md.
  };

  const logo = selectedInstitution?.logoUrl;
  return (
    <PublicCard
      layout="split"
      wide={wide}
      formProps={{ onSubmit, noValidate: true }}
      title={linkMode ? "Welcome" : "Welcome back"}
      intro={
        linkMode
          ? "Enter the sign-in email address from your message."
          : "Sign in to the Portal"
      }
      media={
        <img
          src={logo || "/logo.png"}
          alt={logo ? `${selectedInstitution?.name} logo` : "Platform logo"}
          className="w-12 h-12 object-contain"
        />
      }
      top={
        <button type="button" onClick={onBack} className={BACK_CLS}>
          <span aria-hidden="true">←</span> Back
        </button>
      }
      aside={
        <InstitutionSelect
          id="institution"
          value={selectedInstitutionId}
          onChange={pickInstitution}
          institutions={institutions}
          hint={INSTITUTION_HINT}
          leadingOptions={
            <option value={PLATFORM_ADMIN_SENTINEL}>
              Platform Administration
            </option>
          }
        />
      }
    >
      {selectedInstitutionId ? (
        <>
          <LoginCredentialFields
            email={email}
            onEmailChange={(value) => {
              setEmail(value);
              if (fieldErrors.email)
                setFieldErrors((p) => ({ ...p, email: undefined }));
            }}
            onEmailBlur={() =>
              setFieldErrors((p) => ({ ...p, email: validateEmail(email) }))
            }
            password={password}
            onPasswordChange={(value) => {
              setPassword(value);
              if (fieldErrors.password)
                setFieldErrors((p) => ({ ...p, password: undefined }));
            }}
            onPasswordBlur={() =>
              setFieldErrors((p) => ({
                ...p,
                password: validatePassword(password),
              }))
            }
            errors={fieldErrors}
            linkMode={linkMode}
            forgotProps={forgotProps}
          />

          <SignInActions
            message={globalError ?? accountNotice}
            loading={loading}
            linkMode={linkMode}
            onOwnPassword={() => setLinkMode(false)}
            showHint={failedAttempts >= 3}
            forgotProps={forgotProps}
          />
        </>
      ) : (
        wide && (
          <p className="text-center text-sm text-slate-600">
            Choose your institution to continue
          </p>
        )
      )}
    </PublicCard>
  );
}
