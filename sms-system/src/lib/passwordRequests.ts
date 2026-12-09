import {
  doc,
  serverTimestamp,
  type DocumentReference,
  type FieldValue,
  type Firestore,
} from "firebase/firestore";
import { parseInstitutionLink } from "@/lib/loginEmail/loginLink";
import type {
  PasswordRequest,
  PasswordRequestStatus,
} from "@/types/passwordRequest";

// Pure helpers for forgot-password requests (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, sections
// 5 and 7). The firestore.rules block for password_requests checks the same shapes; keep the two in step.

/** A request lives 7 days from requestedAt; after that the rules let a new one replace it and admins delete it. */
export const REQUEST_LIFE_MS = 7 * 24 * 60 * 60 * 1000;

export const NOTE_MAX = 200;

/**
 * The sender of Firebase's own change-link email, named on the request page and in the heads-up email. Change it if
 * the console's custom sender domain is set up.
 */
export const CHANGE_LINK_SENDER = "noreply@school-sms-v1.firebaseapp.com";

/**
 * The sender name and subject of Firebase's change-link email, as Firebase Support set the project's Password reset
 * template on 2026-12-09 (ISSUES_AND_GAPS item 90). Only Support can change that template's wording, so change these
 * only after Support has changed it ("Scholarch Portal" once the landing page launches).
 */
export const CHANGE_LINK_SENDER_NAME = "School Portal";
export const CHANGE_LINK_SUBJECT = "Change your School Portal password";

const EMAIL_MIN = 5;
const EMAIL_MAX = 254;
const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
// Firestore reserves document ids that start and end with two underscores.
const RESERVED_ID_RE = /^__.*__$/;
// eslint-disable-next-line no-control-regex -- removing control characters is the point
const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

/** The address as the request's document id: Unicode-normalised, without control characters, trimmed, lower case. */
export function normaliseEmail(value: string): string {
  return value.normalize("NFC").replace(CONTROL_RE, "").trim().toLowerCase();
}

/** Whether a normalised address has the shape the rules accept. Not a full email check; Firebase does the rest. */
export function isPlausibleEmail(email: string): boolean {
  return (
    email.length >= EMAIL_MIN &&
    email.length <= EMAIL_MAX &&
    EMAIL_RE.test(email) &&
    !RESERVED_ID_RE.test(email)
  );
}

/** The optional message to the administrator, without control characters (line breaks kept), trimmed and capped. */
export function cleanNote(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "") // eslint-disable-line no-control-regex -- see CONTROL_RE
    .trim()
    .slice(0, NOTE_MAX);
}

export function isExpired(requestedAtMs: number, nowMs: number): boolean {
  return nowMs - requestedAtMs > REQUEST_LIFE_MS;
}

export function requestRef(
  db: Firestore,
  institutionId: string,
  email: string,
): DocumentReference {
  return doc(db, "institutions", institutionId, "password_requests", email);
}

type PublicRequest = Pick<
  PasswordRequest,
  "institutionId" | "email" | "note"
> & {
  status: Extract<PasswordRequestStatus, "requested">;
  requestedAt: FieldValue;
};

/** Exactly the keys the rules allow a signed-out visitor to write. `email` must already be normalised. */
export function buildPublicRequest(
  institutionId: string,
  email: string,
  note: string,
): PublicRequest {
  return {
    institutionId,
    email,
    note: cleanNote(note),
    status: "requested",
    requestedAt: serverTimestamp(),
  };
}

/**
 * The institution id in the continueUrl Firebase passes to the change-link page, or null. Accepted only when it is on
 * this site and is exactly /login/<institution id>; it is only ever used for an in-app link, never to redirect.
 */
export function parseContinueUrl(
  value: string | null | undefined,
  origin: string,
): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const match = /^\/login\/([^/]+)$/.exec(url.pathname);
  return match ? parseInstitutionLink({ institutionId: match[1] }) : null;
}

/** Plain words for Firebase's errors on the change-link page. Never includes the link or the code. */
export function describeActionCodeError(code: string | undefined): string {
  switch (code) {
    case "auth/expired-action-code":
    case "auth/invalid-action-code":
    case "auth/user-not-found":
    case "auth/user-disabled":
      return "This link has expired or has already been used. Ask your school for a new one.";
    case "auth/weak-password":
      return "That password is too weak. Choose a longer one.";
    case "auth/network-request-failed":
      return "Check your connection and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    default:
      return "Something went wrong. Try again, or ask your school for a new link.";
  }
}

// ── The administrators' side (PR C1; spec sections 5.3 and 14.2) ──

/** Resend link waits this long after the last send; the rules check the same 5 minutes against linkSentAt. */
export const RESEND_COOLDOWN_MS = 5 * 60 * 1000;

export function canResend(
  linkSentAtMs: number | undefined,
  nowMs: number,
): boolean {
  return (
    linkSentAtMs === undefined || nowMs - linkSentAtMs > RESEND_COOLDOWN_MS
  );
}

/** The rules cap a rejection reason at 120 characters. */
export const REJECT_REASON_MAX = 120;

export const REJECT_REASONS = [
  "Could not confirm identity",
  "Address is not a real mailbox: we will help in person",
  "No matching account",
] as const;

/** The value of the reject dialog's "Other" choice, which takes the typed text instead. */
export const OTHER_REASON = "other";

/** The reason to store, or null while none is chosen. "Other" uses the typed text, trimmed and capped. */
export function rejectReasonText(choice: string, other: string): string | null {
  if (choice === OTHER_REASON) {
    const text = other.replace(/\s+/g, " ").trim().slice(0, REJECT_REASON_MAX);
    return text || null;
  }
  return (REJECT_REASONS as readonly string[]).includes(choice) ? choice : null;
}

export type VerifiedMethod = NonNullable<PasswordRequest["verifiedMethod"]>;

export const VERIFIED_METHODS: { value: VerifiedMethod; label: string }[] = [
  { value: "phone", label: "Phone" },
  { value: "in_person", label: "In person" },
  { value: "other", label: "Other" },
];

/**
 * Why an account cannot be approved, or null if it can. The rules refuse the same cases: an inactive account (D16) and
 * an institution_admin's own account unless the super admin approves (D9).
 */
export function approveBlockReason(
  target: { role?: string; status?: string },
  actorRole: string | null | undefined,
): string | null {
  if (target.status === "inactive") return "This account is inactive.";
  if (target.role === "institution_admin" && actorRole !== "super_admin")
    return "Only the platform owner can approve requests for administrator accounts.";
  return null;
}

export type RequestTab = "waiting" | "sent" | "changed" | "done";

export const REQUEST_TABS: {
  id: RequestTab;
  label: string;
  statuses: PasswordRequestStatus[];
}[] = [
  { id: "waiting", label: "Waiting", statuses: ["requested"] },
  { id: "sent", label: "Link sent", statuses: ["approved"] },
  { id: "changed", label: "Changed", statuses: ["changed"] },
  { id: "done", label: "Done", statuses: ["notified", "rejected"] },
];

export function requestTab(status: PasswordRequestStatus): RequestTab {
  return REQUEST_TABS.find((t) => t.statuses.includes(status))?.id ?? "waiting";
}

/** Where the change-link page's "Go to sign in" leads: the school's own sign-in page (parseContinueUrl reads it back). */
export function changeLinkContinueUrl(
  appUrl: string,
  institutionId: string,
): string {
  return `${appUrl.replace(/\/+$/, "")}/login/${encodeURIComponent(institutionId)}`;
}

/** Plain words for Firebase's errors when it is asked to email the link. The 150-a-day limit is named (section 17). */
export function describeSendError(code: string | undefined): string {
  switch (code) {
    case "auth/quota-exceeded":
      return "Firebase's limit of 150 password emails a day, shared by every school, has been reached. Try again tomorrow, or help the person another way.";
    case "auth/too-many-requests":
      return "Too many emails were asked for in a short time. Wait a few minutes, then use Resend link.";
    case "auth/network-request-failed":
      return "Check your connection, then use Resend link.";
    case "auth/invalid-email":
    case "auth/missing-email":
      return "Firebase does not accept this address.";
    case "auth/user-not-found":
      return "Firebase has no sign-in account with this address.";
    case "auth/unauthorized-continue-uri":
    case "auth/invalid-continue-uri":
      return "This site's address is not in Firebase's authorized domains.";
    default:
      return "Firebase did not send it.";
  }
}

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago": how long ago a request was made or a link sent. */
export function timeAgo(thenMs: number, nowMs: number): string {
  const minutes = Math.floor(Math.max(0, nowMs - thenMs) / 60_000);
  const say = (n: number, unit: string) =>
    `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (minutes < 1) return "just now";
  if (minutes < 60) return say(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return say(hours, "hour");
  return say(Math.floor(hours / 24), "day");
}
