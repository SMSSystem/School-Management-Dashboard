import {
  Dispatch,
  FormEvent,
  SetStateAction,
  useEffect,
  useMemo,
  useState,
} from "react";
import { FirebaseError } from "firebase/app";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
import {
  parseInstitutionLink,
  parseLoginLink,
  type LoginLink,
} from "@/lib/loginEmail/loginLink";
import { defaultPasswordForLinkRole } from "@/lib/roleDefaultPasswords";
import {
  ChevronDown,
  Eye,
  EyeOff,
  Mail,
  Lock,
  LogIn,
  UserPlus,
} from "lucide-react";
import PublicPageShell from "@/components/PublicPageShell";
import {
  ForgotPasswordHint,
  ForgotPasswordLink,
} from "@/components/ForgotPasswordLink";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ChoiceView({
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
    <PublicPageShell className="py-8">
      {/* Card */}
      <div className="w-full max-w-105 animate-login-card">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl px-8 py-10 sm:px-10">
          {/* Logo */}
          <div className="flex justify-center mb-7">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
              <img
                src="/logo.png"
                alt="School logo"
                className="w-12 h-12 object-contain"
              />
            </div>
          </div>

          {/* Heading */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-slate-900 leading-tight mb-1.5">
              Welcome
            </h1>
            <p className="text-slate-500 text-sm">
              Sign in to an existing account, or register as a new student
            </p>
          </div>

          {accountNotice && (
            <div
              role="alert"
              className="mb-5 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
            >
              <p className="text-sm text-red-700">{accountNotice}</p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onChooseLogin}
              className="w-full h-11 rounded-lg font-semibold text-white text-sm tracking-wide bg-slate-900 hover:bg-slate-800 active:scale-[0.985] shadow-sm flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" /> Login
            </button>
            <button
              type="button"
              onClick={onChooseRegister}
              className="w-full h-11 rounded-lg font-semibold text-slate-700 text-sm tracking-wide bg-white border border-slate-300 hover:bg-slate-50 active:scale-[0.985] flex items-center justify-center gap-2"
            >
              <UserPlus className="w-4 h-4" /> Register
            </button>
          </div>
        </div>
      </div>
    </PublicPageShell>
  );
}

// failedAttempts is lifted to LoginPage (not local to this component) so it
// survives clicking "← Back" then "Login" again — LoginFormView unmounts on
// Back, which would otherwise silently reset the "too many attempts" hint
// (STUDENT_REGISTRATION_FORM_CODE_REVIEW_FINDINGS.md #11). Every other field
// here stays local and does reset on remount, which is the desired behavior
// for a password field left in a form the visitor navigated away from.
function LoginFormView({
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
  const [showPassword, setShowPassword] = useState(false);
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

  const validateEmail = (value: string): string | undefined => {
    if (!value.trim()) return "Email is required.";
    if (!EMAIL_RE.test(value.trim()))
      return "Please enter a valid email address.";
    return undefined;
  };

  const validatePassword = (value: string): string | undefined => {
    if (!value) return "Password is required.";
    return undefined;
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

  return (
    <PublicPageShell className="py-8">
      {/* Card */}
      <div className="w-full max-w-105 animate-login-card">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl px-8 py-10 sm:px-10">
          <button
            type="button"
            onClick={onBack}
            className="text-xs text-slate-400 hover:text-slate-600 mb-4"
          >
            ← Back
          </button>

          {/* Logo */}
          <div className="flex justify-center mb-7">
            <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
              <img
                src={selectedInstitution?.logoUrl || "/logo.png"}
                alt="School logo"
                className="w-12 h-12 object-contain"
              />
            </div>
          </div>

          {/* Heading */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-slate-900 leading-tight mb-1.5">
              {linkMode ? "Welcome" : "Welcome back"}
            </h1>
            <p className="text-slate-500 text-sm">
              {linkMode
                ? "Enter the sign-in email address from your message."
                : "Sign in to the Portal"}
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div>
              <label
                className="block text-sm font-semibold text-slate-700 mb-1.5"
                htmlFor="institution"
              >
                Institution
              </label>
              {/* A native <select> (the e2e login helper selects by label) made
                  tall enough to match the inputs: iOS ignores vertical padding on a
                  native select, so it rendered squeezed. appearance-none + a fixed
                  44px height + our own chevron gives every browser the same box. */}
              <div className="relative">
                <select
                  id="institution"
                  required
                  value={selectedInstitutionId}
                  onChange={(e) => setSelectedInstitutionId(e.target.value)}
                  className="w-full h-11 appearance-none pl-4 pr-10 rounded-lg border border-slate-200 text-slate-900 text-sm outline-none bg-slate-50 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/8"
                >
                  <option value="">Select your institution</option>
                  <option value={PLATFORM_ADMIN_SENTINEL}>
                    Platform Administration
                  </option>
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>

            {selectedInstitutionId && (
              <>
                {/* Email */}
                <div>
                  <label
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                    htmlFor="email"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                    <input
                      id="email"
                      type="email"
                      className={`w-full h-11 pl-9 pr-4 py-2.5 rounded-lg border text-slate-900 text-sm placeholder:text-slate-400 outline-none transition-all duration-150 bg-slate-50 ${
                        fieldErrors.email
                          ? "border-red-400 focus:ring-2 focus:ring-red-200"
                          : "border-slate-200 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/8"
                      }`}
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email)
                          setFieldErrors((p) => ({ ...p, email: undefined }));
                      }}
                      onBlur={() => {
                        const err = validateEmail(email);
                        setFieldErrors((p) => ({ ...p, email: err }));
                      }}
                      autoComplete="email"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1.5 text-xs text-red-500">
                      {fieldErrors.email}
                    </p>
                  )}
                  {/* First-login mode hides the password box, so the link sits under the email. */}
                  {linkMode && (
                    <div className="mt-1.5 flex justify-end">
                      <ForgotPasswordLink {...forgotProps} />
                    </div>
                  )}
                </div>

                {/* Password (hidden in first-login mode; the default is held in code, not the DOM) */}
                {!linkMode && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className="block text-sm font-semibold text-slate-700"
                        htmlFor="password"
                      >
                        Password
                      </label>
                      <ForgotPasswordLink {...forgotProps} />
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        className={`w-full h-11 pl-9 pr-10 py-2.5 rounded-lg border text-slate-900 text-sm placeholder:text-slate-400 outline-none transition-all duration-150 bg-slate-50 ${
                          fieldErrors.password
                            ? "border-red-400 focus:ring-2 focus:ring-red-200"
                            : "border-slate-200 focus:border-slate-400 focus:ring-2 focus:ring-slate-900/8"
                        }`}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (fieldErrors.password)
                            setFieldErrors((p) => ({
                              ...p,
                              password: undefined,
                            }));
                        }}
                        onBlur={() => {
                          const err = validatePassword(password);
                          setFieldErrors((p) => ({ ...p, password: err }));
                        }}
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="mt-1.5 text-xs text-red-500">
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>
                )}

                {(globalError ?? accountNotice) && (
                  <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    <p className="text-sm text-red-700">
                      {globalError ?? accountNotice}
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full h-11 rounded-lg font-semibold text-white text-sm tracking-wide transition-all duration-150 ${
                    loading
                      ? "bg-slate-400 cursor-not-allowed"
                      : "bg-slate-900 hover:bg-slate-800 active:scale-[0.985] shadow-sm"
                  }`}
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg
                        className="animate-spin h-4 w-4"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                        />
                      </svg>
                      Signing in…
                    </span>
                  ) : (
                    "Sign In"
                  )}
                </button>

                {linkMode && (
                  <button
                    type="button"
                    onClick={() => setLinkMode(false)}
                    className="w-full text-xs text-slate-500 hover:text-slate-700"
                  >
                    I already have my own password
                  </button>
                )}
              </>
            )}
          </form>

          {failedAttempts >= 3 && <ForgotPasswordHint {...forgotProps} />}
        </div>
      </div>
    </PublicPageShell>
  );
}

export default function LoginPage() {
  const [view, setView] = useState<"choice" | "login">("choice");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const navigate = useNavigate();
  // /login/:institutionId/:role (a first-login email link) opens the form
  // directly; an unknown institution id or role code is the normal login.
  const params = useParams<{ institutionId: string; role: string }>();
  const { institutionId: linkInstitutionId, role: linkRole } = params;
  const link = useMemo(
    () => parseLoginLink({ institutionId: linkInstitutionId, role: linkRole }),
    [linkInstitutionId, linkRole],
  );
  // /login/:institutionId (no role) opens the form with that institution picked.
  const preselect =
    link || linkRole
      ? null
      : parseInstitutionLink({ institutionId: linkInstitutionId });

  if (view === "login" || link || preselect) {
    return (
      <LoginFormView
        onBack={() =>
          link || preselect ? navigate("/login") : setView("choice")
        }
        failedAttempts={failedAttempts}
        setFailedAttempts={setFailedAttempts}
        link={link}
        initialInstitutionId={preselect}
      />
    );
  }
  return (
    <ChoiceView
      onChooseLogin={() => setView("login")}
      onChooseRegister={() => navigate("/register")}
    />
  );
}
