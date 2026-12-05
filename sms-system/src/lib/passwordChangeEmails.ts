import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type UpdateData,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { buildAuditEntry } from "@/lib/auditLog";
import { institutionCollection } from "@/lib/paths";
import { sendEmail } from "@/lib/loginEmail/sendEmail";
import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import { isExpired, requestRef } from "@/lib/passwordRequests";
import {
  buildChangedNoticeParams,
  buildHeadsUpParams,
} from "@/lib/passwordChange/payload";
import { RequestActionError, type Actor } from "@/lib/passwordRequestActions";
import type { AuditEventType } from "@/types/audit";
import type { PasswordRequest } from "@/types/passwordRequest";

// The two EmailJS password-change emails (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §5.3, §5.5
// and §10): the heads-up after an approval, and the "was this you?" notice after the change. Each one is checked
// against a fresh read first, so an administrator working from an old list doesn't email the person again (two clicks
// at the same moment can still both send; the rules then refuse the second stamp); then sent; then recorded in one
// batch (the request's stamp, the account's counters and the audit entry). No audit detail holds an address.

/** EmailJS is switched on for this build, and the links have a fixed address to point at. */
export function changeEmailsEnabled(): boolean {
  return (
    import.meta.env.VITE_EMAIL_ENABLED === "true" &&
    !!(import.meta.env.VITE_APP_URL as string | undefined)?.trim()
  );
}

const ALREADY_HANDLED =
  "This request has changed since the list was loaded. Refresh the list and try again.";

export type ChangeEmailInput = {
  institutionId: string;
  institutionName: string;
  email: string;
  account: { uid: string; name: string };
  /** The institution's settings aimed at the change template (changeNoticeSettings). */
  settings: InstitutionEmailSettings;
  actor: Actor;
};

async function freshRequest(institutionId: string, email: string) {
  const data = (await getDoc(requestRef(db, institutionId, email))).data() as
    | PasswordRequest
    | undefined;
  if (!data || isExpired(data.requestedAt.toMillis(), Date.now()))
    throw new RequestActionError(ALREADY_HANDLED);
  return data;
}

// The email has gone, so the counters and the audit entry must be kept even if the batch is refused: without the
// counters the same person could be emailed again and again, and without the entry the send leaves no trace. Each
// write is then tried on its own.
async function record(
  input: ChangeEmailInput,
  requestStamp: UpdateData<PasswordRequest>,
  eventType: AuditEventType,
  detail: string,
) {
  const { institutionId, email, account, actor } = input;
  const userStamp = {
    changeEmailedAt: serverTimestamp(),
    changeEmailCount: increment(1),
  };
  const auditRef = doc(institutionCollection(institutionId, "audit_log"));
  const entry = buildAuditEntry({
    institutionId,
    eventType,
    detail,
    targetUid: account.uid,
    targetName: account.name,
    performedBy: actor.uid,
    performedByName: actor.name,
  });
  const batch = writeBatch(db);
  batch.update(requestRef(db, institutionId, email), requestStamp);
  batch.update(doc(db, "users", account.uid), userStamp);
  batch.set(auditRef, entry);
  try {
    await batch.commit();
  } catch {
    await Promise.allSettled([
      updateDoc(doc(db, "users", account.uid), userStamp),
      updateDoc(requestRef(db, institutionId, email), requestStamp),
      setDoc(auditRef, entry),
    ]);
  }
}

const appUrl = () => (import.meta.env.VITE_APP_URL as string).trim();

/** The heads-up: a separate email with the link is coming. Returns null when sent, else the reason in plain words. */
export async function sendHeadsUp(
  input: ChangeEmailInput,
): Promise<string | null> {
  const request = await freshRequest(input.institutionId, input.email);
  if (request.status !== "approved" || request.headsUpSentAt)
    throw new RequestActionError(ALREADY_HANDLED);
  const params = buildHeadsUpParams({
    ...input,
    appUrl: appUrl(),
    name: input.account.name,
  });
  const result = await sendEmail(input.settings, params);
  if (!result.ok) return result.message;
  await record(
    input,
    { headsUpSentAt: serverTimestamp() },
    "password_change_heads_up_sent",
    `Emailed a password change heads-up to ${input.account.name}`,
  );
  return null;
}

/** The changed notice. Moves the request from changed to notified. Returns null when sent, else the reason. */
export async function sendChangedNotice(
  input: ChangeEmailInput,
): Promise<string | null> {
  const request = await freshRequest(input.institutionId, input.email);
  if (request.status !== "changed" || !request.changedAt)
    throw new RequestActionError(ALREADY_HANDLED);
  const params = buildChangedNoticeParams({
    ...input,
    appUrl: appUrl(),
    name: input.account.name,
    changedOn: request.changedAt
      .toDate()
      .toLocaleDateString(undefined, { dateStyle: "long" }),
  });
  const result = await sendEmail(input.settings, params);
  if (!result.ok) return result.message;
  await record(
    input,
    {
      status: "notified",
      notifiedAt: serverTimestamp(),
      notifiedBy: input.actor.uid,
    },
    "password_changed_notice_sent",
    `Emailed a password changed notice to ${input.account.name}`,
  );
  return null;
}
