import { useId, useState, type RefObject } from "react";
import { Link } from "react-router-dom";
import {
  PUBLIC_ERROR_CLS,
  PUBLIC_INPUT_CLS,
  PUBLIC_LABEL_CLS,
  PUBLIC_PRIMARY_CLS,
  PUBLIC_SECONDARY_CLS,
} from "@/components/PublicCard";
import {
  InstitutionSelect,
  INSTITUTION_HINT,
} from "@/components/InstitutionSelect";
import {
  CHANGE_LINK_SENDER,
  CHANGE_LINK_SENDER_NAME,
  CHANGE_LINK_SUBJECT,
  NOTE_MAX,
} from "@/lib/passwordRequests";
import type { DirectoryOption } from "@/lib/registrationDirectory";

// The three steps of /password/forgot (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.2). Only
// "Back to sign in" and "Go to sign in" mention signing in, and they are links: the e2e login() helper finds the Sign In
// button by a loose name match.

/** The value of the "My school isn't listed" option. */
export const NOT_LISTED = "__not_listed__";

const LINK_CLS =
  "rounded-sm font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-offset-2";

function ClosedMessage() {
  return (
    <p
      role="status"
      className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-700"
    >
      Your school has not turned on password requests. Please contact your
      school&apos;s administrator.
    </p>
  );
}

export type RequestFields = {
  institutionId: string;
  email: string;
  note: string;
};
type FieldErrors = { institutionId?: string; email?: string };

type DetailsProps = {
  institutions: DirectoryOption[];
  fields: RequestFields;
  onChange: (patch: Partial<RequestFields>) => void;
  errors: FieldErrors;
  institutionRef: RefObject<HTMLSelectElement | null>;
  emailRef: RefObject<HTMLInputElement | null>;
  loadFailed: boolean;
};

type InstitutionFieldProps = Pick<
  DetailsProps,
  "institutions" | "institutionRef" | "loadFailed"
> & {
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

function InstitutionField({
  institutions,
  institutionRef,
  loadFailed,
  value,
  error,
  onChange,
}: InstitutionFieldProps) {
  return (
    <InstitutionSelect
      id="forgot-institution"
      selectRef={institutionRef}
      value={value}
      onChange={onChange}
      institutions={institutions}
      error={error}
      hint={INSTITUTION_HINT}
      trailingOptions={
        <option value={NOT_LISTED}>My school isn&apos;t listed</option>
      }
    >
      {loadFailed && (
        <p role="alert" className={PUBLIC_ERROR_CLS}>
          The list of schools could not be loaded. Check your connection and
          reload the page.
        </p>
      )}
    </InstitutionSelect>
  );
}

type EmailFieldProps = {
  emailRef: DetailsProps["emailRef"];
  value: string;
  error?: string;
  onChange: (value: string) => void;
};

function EmailField({ emailRef, value, error, onChange }: EmailFieldProps) {
  return (
    <div>
      <label className={PUBLIC_LABEL_CLS} htmlFor="forgot-email">
        Email Address
      </label>
      <input
        id="forgot-email"
        ref={emailRef}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "forgot-email-error" : undefined}
        placeholder="you@example.com"
        className={`${PUBLIC_INPUT_CLS} ${error ? "border-red-400" : "border-slate-300"}`}
      />
      {error && (
        <p id="forgot-email-error" role="alert" className={PUBLIC_ERROR_CLS}>
          {error}
        </p>
      )}
    </div>
  );
}

function NoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const noteHintId = useId();
  const noticeId = useId();
  return (
    <>
      <div>
        <label className={PUBLIC_LABEL_CLS} htmlFor="forgot-note">
          Message to your administrator{" "}
          <span className="font-normal text-slate-600">(optional)</span>
        </label>
        <textarea
          id="forgot-note"
          rows={3}
          maxLength={NOTE_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={`${noteHintId} ${noticeId}`}
          className={`${PUBLIC_INPUT_CLS} border-slate-300 resize-y`}
        />
        <p
          id={noteHintId}
          className="mt-1.5 flex justify-between gap-3 text-xs text-slate-600"
        >
          <span>
            For example your class or a phone number, so they can check it is
            you. Do not type your password.
          </span>
          <span aria-live="polite" className="shrink-0 tabular-nums">
            {value.length}/{NOTE_MAX}
          </span>
        </p>
      </div>
      <p id={noticeId} className="text-xs text-slate-600">
        We use your email address and message only so your school can check and
        act on this request. They are deleted after 7 days.
      </p>
    </>
  );
}

/** Step 1 has its boxes once the schools have loaded, or failed to load (the box then says so). */
const showsDetails = (
  institutions: DirectoryOption[] | null,
  loadFailed: boolean,
): institutions is DirectoryOption[] =>
  institutions !== null && (institutions.length > 0 || loadFailed);

/** Step 1's left column (PublicCard's `aside`): the Institution box, once the schools have loaded. */
export function DetailsAside({
  institutions,
  ...props
}: Omit<InstitutionFieldProps, "institutions"> & {
  institutions: DirectoryOption[] | null;
}) {
  if (!showsDetails(institutions, props.loadFailed)) return null;
  return <InstitutionField institutions={institutions} {...props} />;
}

/** Step 1's right column: "Loading schools…", the closed message when no school takes requests, or the boxes. */
export function DetailsBody({
  institutions,
  loadFailed,
  ...fieldProps
}: Pick<
  DetailsProps,
  "fields" | "onChange" | "errors" | "emailRef" | "loadFailed"
> & { institutions: DirectoryOption[] | null }) {
  if (institutions === null)
    return (
      <p role="status" className="text-center text-sm text-slate-600">
        Loading schools…
      </p>
    );
  if (!showsDetails(institutions, loadFailed)) return <ClosedMessage />;
  return <DetailsFields {...fieldProps} />;
}

/** Step 1's address and message, and Continue: the right column of the wide card. The page's PublicCard is the form
 * (`formProps`), so the Institution box (InstitutionField) and these sit in one form. */
function DetailsFields({
  fields,
  onChange,
  errors,
  emailRef,
}: Pick<DetailsProps, "fields" | "onChange" | "errors" | "emailRef">) {
  if (fields.institutionId === NOT_LISTED) return <ClosedMessage />;
  return (
    <>
      <EmailField
        emailRef={emailRef}
        value={fields.email}
        error={errors.email}
        onChange={(email) => onChange({ email })}
      />
      <NoteField value={fields.note} onChange={(note) => onChange({ note })} />
      <button type="submit" className={PUBLIC_PRIMARY_CLS}>
        Continue
      </button>
    </>
  );
}

type ConfirmProps = {
  institutionName: string;
  sending: boolean;
  onBack: () => void;
  onSend: () => void;
};

/** Step 2: what happens next, and an "I understand" tick before the request is sent. */
export function ConfirmStep({
  institutionName,
  sending,
  onBack,
  onSend,
}: ConfirmProps) {
  const [understood, setUnderstood] = useState(false);
  const hintId = useId();
  return (
    <div className="space-y-5">
      <section
        aria-labelledby="forgot-before-heading"
        className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-4 text-sm text-amber-900 space-y-2"
      >
        <h2 id="forgot-before-heading" className="font-semibold">
          Before you continue
        </h2>
        <p>
          Your school&apos;s administrator will check this request. If they
          approve it, you will get <strong>two emails</strong>: one from{" "}
          {institutionName} saying a link is on its way, and one from{" "}
          <strong>{CHANGE_LINK_SENDER_NAME}</strong> (
          <span className="break-all">{CHANGE_LINK_SENDER}</span>), subject
          &ldquo;{CHANGE_LINK_SUBJECT}&rdquo;, with a link to choose a new
          password. The link works <strong>once</strong> and for about{" "}
          <strong>one hour</strong>.
        </p>
        <p>
          Nothing changes until you choose a new password. If you remember your
          password, sign in instead.
        </p>
        <p>We will never ask you for your password by email or phone.</p>
        <label className="flex min-h-11 items-center gap-2.5 font-semibold">
          <input
            type="checkbox"
            checked={understood}
            onChange={(e) => setUnderstood(e.target.checked)}
            className="h-5 w-5 accent-slate-900"
          />
          I understand
        </label>
      </section>
      {!understood && (
        <p id={hintId} className="text-xs text-slate-600">
          Tick &quot;I understand&quot; to send the request.
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row pointer-coarse:gap-4">
        <button
          type="button"
          onClick={onBack}
          className={PUBLIC_SECONDARY_CLS}
          disabled={sending}
        >
          Back
        </button>
        <button
          type="button"
          onClick={onSend}
          disabled={!understood || sending}
          aria-describedby={understood ? undefined : hintId}
          className={PUBLIC_PRIMARY_CLS}
        >
          {sending ? "Sending…" : "Send request"}
        </button>
      </div>
    </div>
  );
}

/** Step 3: the same words for every outcome, so the page never tells whether an account exists (decision D10). */
export function ReceivedStep({
  institutionName,
  demo,
}: {
  institutionName: string;
  demo: boolean;
}) {
  return (
    <div role="status" className="space-y-3 text-sm text-slate-700">
      <p>
        If an account with that email address belongs to {institutionName}, your
        administrator will review the request. If they approve it, the two
        emails will arrive. This can take a while, because a person checks it.
      </p>
      <p>
        If nothing arrives, check your spam folder, check that you typed the
        address you sign in with, or contact your school.
      </p>
      {demo && <p className="text-slate-600">(Demo mode: nothing was sent.)</p>}
    </div>
  );
}

export function BackToSignIn({ to }: { to: string }) {
  return (
    <p className="mt-6 text-center text-sm">
      <Link to={to} className={LINK_CLS}>
        Back to sign in
      </Link>
    </p>
  );
}
