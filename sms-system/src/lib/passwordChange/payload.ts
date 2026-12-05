import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import { CHANGE_LINK_SENDER } from "@/lib/passwordRequests";

// The two password-change emails' variables (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §10.2).
// One EmailJS template serves both: the wording that differs travels as variables, because the template checker
// refuses conditional sections (a broken section once corrupted every live email). Neither email ever holds the
// Firebase link or a password: the browser never sees the link, and nobody's password is known. EmailJS escapes
// {{double}} braces, so every value is plain text.

export type ChangeEmailParams = {
  to_email: string;
  to_name: string;
  portal_name: string;
  logo_url: string;
  reply_to: string;
  subject: string;
  headline: string;
  intro: string;
  body_1: string;
  body_2: string;
  button_label: string;
  button_url: string;
};

type Common = {
  appUrl: string;
  institutionId: string;
  institutionName: string;
  /** The request's address (lower case), which is the account's sign-in address. */
  email: string;
  name: string;
  settings: InstitutionEmailSettings;
};

function shared(input: Common) {
  const base = input.appUrl.replace(/\/+$/, "");
  return {
    to_email: input.email.trim(),
    to_name: input.name,
    portal_name: input.settings.portalName,
    logo_url: input.settings.logoUrl ?? `${base}/apple-touch-icon.png`,
    reply_to: input.settings.replyTo ?? "",
    button_label: "Go to sign in",
    button_url: `${base}/login/${encodeURIComponent(input.institutionId)}`,
  };
}

/** Sent at approval, after Firebase accepted the link request: says a separate email with the link is coming. */
export function buildHeadsUpParams(input: Common): ChangeEmailParams {
  const portal = input.settings.portalName;
  return {
    ...shared(input),
    subject: `Your ${portal} password change link is on its way`,
    headline: "A password change link is on its way",
    intro: `${input.institutionName} approved your request to change the password for ${input.email}.`,
    body_1: `In the next few minutes you will get a separate email from ${CHANGE_LINK_SENDER} with a link. The link works once and for about one hour. Open it, confirm, and choose a new password.`,
    body_2:
      "We will never ask for your password. If you did not ask for this, ignore both emails: your password stays the same.",
  };
}

/** Sent after the password was changed through the link: "was this you?". */
export function buildChangedNoticeParams(
  input: Common & { changedOn: string },
): ChangeEmailParams {
  const replyTo = input.settings.replyTo;
  return {
    ...shared(input),
    subject: `Your ${input.settings.portalName} password was changed`,
    headline: "Your password was changed",
    intro: `The password for your account (${input.email}) was changed on ${input.changedOn}.`,
    body_1: "If you did this, you don't need to do anything.",
    body_2: replyTo
      ? `If you did not change it, contact ${input.institutionName} straight away at ${replyTo}.`
      : `If you did not change it, contact ${input.institutionName} straight away.`,
  };
}
