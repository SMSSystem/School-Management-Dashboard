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
