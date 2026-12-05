import { sendPasswordResetEmail } from "firebase/auth";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { buildAuditEntry } from "@/lib/auditLog";
import { institutionCollection } from "@/lib/paths";
import {
  changeLinkContinueUrl,
  describeSendError,
  isExpired,
  requestRef,
  type VerifiedMethod,
} from "@/lib/passwordRequests";
import type { PasswordRequest } from "@/types/passwordRequest";
import type { AuditEventType } from "@/types/audit";

// The administrators' writes for forgot-password requests (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// sections 5.3, 8.1 and 14.2). Every decision is one writeBatch with its audit entry, so a decision is never
// unrecorded; the Firebase email comes only after the batch, so a failed batch sends nothing. No audit detail ever
// holds an email address.

export type Actor = { uid: string; name: string };

/** A refusal the page shows as it is (already in plain words). */
export class RequestActionError extends Error {}

const STALE_REQUEST =
  "This request has changed since the list was loaded. Refresh the list and try again.";

function auditSet(
  batch: ReturnType<typeof writeBatch>,
  institutionId: string,
  eventType: AuditEventType,
  detail: string,
  target: { uid: string; name: string },
  actor: Actor,
) {
  batch.set(
    doc(institutionCollection(institutionId, "audit_log")),
    buildAuditEntry({
      institutionId,
      eventType,
      detail,
      targetUid: target.uid,
      targetName: target.name,
      performedBy: actor.uid,
      performedByName: actor.name,
    }),
  );
}

/** The request must still be waiting and not expired: a fresh read, because the list may be minutes old. */
async function assertWaiting(institutionId: string, email: string) {
  const snap = await getDoc(requestRef(db, institutionId, email));
  const data = snap.data() as PasswordRequest | undefined;
  if (
    !data ||
    data.status !== "requested" ||
    isExpired(data.requestedAt.toMillis(), Date.now())
  )
    throw new RequestActionError(STALE_REQUEST);
}

/**
 * Asks Firebase to email the one-time change link. Returns null when sent, else the reason in plain words.
 * The continue URL (the change page's "Go to sign in") uses VITE_APP_URL, which only production sets. Elsewhere, such
 * as a Vercel preview on the production project, the link is sent without one: it still opens production's
 * /password/change (the console's action URL), which then leads to /login, never to the preview.
 */
async function sendLink(
  institutionId: string,
  email: string,
): Promise<string | null> {
  const appUrl = import.meta.env.VITE_APP_URL as string | undefined;
  try {
    if (appUrl)
      await sendPasswordResetEmail(auth, email, {
        url: changeLinkContinueUrl(appUrl, institutionId),
      });
    else await sendPasswordResetEmail(auth, email);
    return null;
  } catch (err) {
    return describeSendError((err as { code?: string }).code);
  }
}

const METHOD_WORDS: Record<VerifiedMethod, string> = {
  phone: "checked by phone",
  in_person: "checked in person",
  other: "checked another way",
};

export type ApproveInput = {
  institutionId: string;
  email: string;
  target: { uid: string; name: string; role: string };
  method: VerifiedMethod;
  actor: Actor;
};

/** Approve, then send the link. Throws when the approval itself fails; returns the send error, if any. */
export async function approveRequest(
  input: ApproveInput,
): Promise<{ sendError: string | null }> {
  const { institutionId, email, target, method, actor } = input;
  await assertWaiting(institutionId, email);
  const batch = writeBatch(db);
  batch.update(requestRef(db, institutionId, email), {
    status: "approved",
    targetUid: target.uid,
    targetName: target.name.slice(0, 120),
    targetRole: target.role,
    decidedBy: actor.uid,
    decidedAt: serverTimestamp(),
    verifiedMethod: method,
    linkSentAt: serverTimestamp(),
  });
  auditSet(
    batch,
    institutionId,
    "password_change_link_sent",
    `Approved a password change for ${target.name} (${METHOD_WORDS[method]})`,
    target,
    actor,
  );
  await batch.commit();
  return { sendError: await sendLink(institutionId, email) };
}

export type RejectInput = {
  institutionId: string;
  email: string;
  reason: string;
  // The account the request matched, if any; the audit entry names it, never the address.
  target: { uid: string; name: string } | null;
  actor: Actor;
};

/** Reject a waiting request. Nothing is emailed: a stranger may have typed the address (spec section 5.3). */
export async function rejectRequest(input: RejectInput): Promise<void> {
  const { institutionId, email, reason, target, actor } = input;
  await assertWaiting(institutionId, email);
  const batch = writeBatch(db);
  batch.update(requestRef(db, institutionId, email), {
    status: "rejected",
    decidedBy: actor.uid,
    decidedAt: serverTimestamp(),
    rejectedReason: reason,
  });
  auditSet(
    batch,
    institutionId,
    "password_change_request_rejected",
    `Rejected a password change request: ${reason}`,
    target ?? { uid: "", name: "No matching account" },
    actor,
  );
  await batch.commit();
}

/** Resend link: stamps linkSentAt (the rules refuse it within 5 minutes), then repeats the Firebase send only. */
export async function resendLink(
  institutionId: string,
  email: string,
): Promise<{ sendError: string | null }> {
  await updateDoc(requestRef(db, institutionId, email), {
    linkSentAt: serverTimestamp(),
  });
  return { sendError: await sendLink(institutionId, email) };
}

export const SWITCH_REFUSED =
  "Add the password-change email template to your email settings first.";

/**
 * Opens or closes the institution's forgot-password switch (decision D7) with its audit entry, in one batch. The rules
 * refuse opening until the email settings hold a change template and are enabled (D15); the page shows SWITCH_REFUSED.
 */
export async function setForgotPasswordOpen(input: {
  institutionId: string;
  institutionName: string;
  open: boolean;
  actor: Actor;
}): Promise<void> {
  const { institutionId, institutionName, open, actor } = input;
  const batch = writeBatch(db);
  batch.set(
    doc(db, "registration_directory", institutionId),
    {
      // The login page's list sorts entries by name, so a new entry must have one.
      name: institutionName,
      forgotPasswordOpen: open,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    },
    { merge: true },
  );
  auditSet(
    batch,
    institutionId,
    open ? "forgot_password_opened" : "forgot_password_closed",
    open
      ? "Opened password requests from the login page"
      : "Closed password requests from the login page",
    { uid: institutionId, name: institutionName },
    actor,
  );
  await batch.commit();
}

/** Deletes expired requests one by one, outside any batch (the rules allow it once a request is 7 days old). */
export async function deleteExpiredRequests(
  institutionId: string,
  emails: string[],
): Promise<void> {
  await Promise.allSettled(
    emails.map((email) => deleteDoc(requestRef(db, institutionId, email))),
  );
}
