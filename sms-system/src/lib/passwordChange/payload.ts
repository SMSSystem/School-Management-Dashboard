import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import {
  CHANGE_LINK_SENDER,
  CHANGE_LINK_SENDER_NAME,
  CHANGE_LINK_SUBJECT,
} from "@/lib/passwordRequests";

// The two password-change emails' variables (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §10.2).
// One EmailJS template serves both: the wording that differs travels as variables, because the template checker
// refuses conditional sections (a broken section once corrupted every live email). Neither email ever holds the
// Firebase link or a password: the browser never sees the link, and nobody's password is known. EmailJS escapes
// {{double}} braces, so every value is plain text. Ten variables: the heading is {{subject}} and the button always reads
// "Go to sign in" in the HTML (docs/email-templates/password-change-email.html), so neither needs its own variable.

export type ChangeEmailParams = {
  to_email: string;
  to_name: string;
  portal_name: string;
  logo_url: string;
  reply_to: string;
  subject: string;
  intro: string;
  body_1: string;
  body_2: string;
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
    button_url: `${base}/login/${encodeURIComponent(input.institutionId)}`,
  };
}

/** Sent at approval, after Firebase accepted the link request: says a separate email with the link is coming. */
export function buildHeadsUpParams(input: Common): ChangeEmailParams {
  const portal = input.settings.portalName;
  return {
    ...shared(input),
    subject: `Your ${portal} password change link is on its way`,
    intro: `You've received this email because ${input.institutionName} approved a request to change the password for ${input.email}. Nothing has changed on your account yet.`,
    // Names the sender and subject of Firebase's own email, so the person can find it (or fish it out of spam).
    body_1: `In the next few minutes you'll get a separate email from ${CHANGE_LINK_SENDER_NAME} (${CHANGE_LINK_SENDER}), subject "${CHANGE_LINK_SUBJECT}", with a link to choose a new password. The link works once and expires in 1 hour.`,
    body_2:
      "If you didn't ask to change your password, you don't need to do anything: ignore both emails and your password stays the same. We will never ask for your password.",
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
    intro: `The password for your account (${input.email}) was changed on ${input.changedOn}.`,
    body_1: "If you did this, you don't need to do anything.",
    body_2: replyTo
      ? `If you did not change it, contact ${input.institutionName} straight away at ${replyTo}.`
      : `If you did not change it, contact ${input.institutionName} straight away.`,
  };
}
