import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useLocation, useParams } from "react-router-dom";
import { setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DATA_MODE } from "@/lib/data";
import { errorCode, reportError } from "@/lib/reportError";
import {
  fetchAllInstitutions,
  type DirectoryOption,
} from "@/lib/registrationDirectory";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import { parseInstitutionLink } from "@/lib/loginEmail/loginLink";
import {
  buildPublicRequest,
  isPlausibleEmail,
  normaliseEmail,
  requestRef,
} from "@/lib/passwordRequests";
import PublicCard from "@/components/PublicCard";
import {
  BackToSignIn,
  ConfirmStep,
  DetailsAside,
  DetailsBody,
  NOT_LISTED,
  ReceivedStep,
  type RequestFields,
} from "./ForgotPasswordSteps";

// /password/forgot and /password/forgot/:institutionId: ask the school for a link to choose a new password
// (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.2). The request is the second signed-out write in
// the app (after enrollment registrations); the firestore.rules block for password_requests bounds it. Every outcome
// ends on the same message, so the page never reveals whether an address has an account (decision D10).

type Step = "details" | "confirm" | "received";

const STEP_TITLES: Record<Step, string> = {
  details: "Forgot your password?",
  confirm: "Send your request",
  received: "Request received",
};

export default function ForgotPasswordPage() {
  const params = useParams<{ institutionId: string }>();
  const location = useLocation();
  const pathInstitutionId = parseInstitutionLink({
    institutionId: params.institutionId,
  });
  const carriedEmail = (location.state as { email?: unknown } | null)?.email;

  const [institutions, setInstitutions] = useState<DirectoryOption[] | null>(
    null,
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const [fields, setFields] = useState<RequestFields>({
    institutionId: "",
    email: typeof carriedEmail === "string" ? carriedEmail : "",
    note: "",
  });
  const [errors, setErrors] = useState<{
    institutionId?: string;
    email?: string;
  }>({});
  const [step, setStep] = useState<Step>("details");
  const [sending, setSending] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const institutionRef = useRef<HTMLSelectElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    fetchAllInstitutions().then(
      (list) => {
        const open = list.filter((i) => isForgotPasswordOpen(i));
        setInstitutions(open);
        // An id in the address that is unknown or closed shows the closed message.
        if (pathInstitutionId) {
          setFields((f) => ({
            ...f,
            institutionId: open.some((i) => i.id === pathInstitutionId)
              ? pathInstitutionId
              : NOT_LISTED,
          }));
        }
      },
      (err) => {
        setInstitutions([]);
        setLoadFailed(true);
        reportError(err, { what: "the list of institutions", quiet: true });
      },
    );
  }, [pathInstitutionId]);

  // Each step change moves focus to the new heading, so screen readers announce it (not on first load).
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: window.innerWidth < 640 });
  }, [step]);

  const institutionName = useMemo(
    () =>
      institutions?.find((i) => i.id === fields.institutionId)?.name ??
      "your school",
    [institutions, fields.institutionId],
  );

  const onChange = (patch: Partial<RequestFields>) => {
    setFields((f) => ({ ...f, ...patch }));
    setErrors((e) => ({
      institutionId: "institutionId" in patch ? undefined : e.institutionId,
      email: "email" in patch ? undefined : e.email,
    }));
  };

  const onContinue = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      institutionId: fields.institutionId
        ? undefined
        : "Choose your institution.",
      email: !fields.email.trim()
        ? "Email is required."
        : isPlausibleEmail(normaliseEmail(fields.email))
          ? undefined
          : "Enter a valid email address.",
    };
    setErrors(next);
    if (next.institutionId) institutionRef.current?.focus();
    else if (next.email) emailRef.current?.focus();
    else setStep("confirm");
  };

  const onSend = async () => {
    setSending(true);
    if (DATA_MODE === "live") {
      const email = normaliseEmail(fields.email);
      try {
        await setDoc(
          requestRef(db, fields.institutionId, email),
          buildPublicRequest(fields.institutionId, email, fields.note),
        );
      } catch (err) {
        // A repeat inside the cooldown, a closed switch and a network failure all end here. The address is never logged.
        console.warn("The password request was not saved:", errorCode(err));
      }
    }
    setSending(false);
    setStep("received");
  };

  const backTo =
    fields.institutionId && fields.institutionId !== NOT_LISTED
      ? `/login/${fields.institutionId}`
      : "/login";

  // Step 1 opens into the wide two-column card from a 64rem window (PublicCard layout="split"): the Institution box on
  // the left, the address, message and Continue on the right, all in one form. The two short steps after it narrow back.
  const details = step === "details";
  return (
    <PublicCard
      ref={headingRef}
      layout="split"
      wide={details}
      formProps={
        details ? { onSubmit: onContinue, noValidate: true } : undefined
      }
      footer={<BackToSignIn to={backTo} />}
      aside={
        details && (
          <DetailsAside
            institutions={institutions}
            institutionRef={institutionRef}
            loadFailed={loadFailed}
            value={fields.institutionId}
            error={errors.institutionId}
            onChange={(institutionId) => onChange({ institutionId })}
          />
        )
      }
      title={STEP_TITLES[step]}
      intro={
        details
          ? "Ask your school to send you a link to choose a new password. Your current password keeps working until you finish."
          : undefined
      }
    >
      {details && (
        <DetailsBody
          institutions={institutions}
          loadFailed={loadFailed}
          fields={fields}
          onChange={onChange}
          errors={errors}
          emailRef={emailRef}
        />
      )}
      {step === "confirm" && (
        <ConfirmStep
          institutionName={institutionName}
          sending={sending}
          onBack={() => setStep("details")}
          onSend={() => void onSend()}
        />
      )}
      {step === "received" && (
        <ReceivedStep
          institutionName={institutionName}
          demo={DATA_MODE !== "live"}
        />
      )}
    </PublicCard>
  );
}
