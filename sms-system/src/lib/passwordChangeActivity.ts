import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normaliseEmail, requestRef } from "@/lib/passwordRequests";
import type { PasswordRequest } from "@/types/passwordRequest";

// The "Changed password" entry in My activity (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md D18).
// The change itself happens signed out, on the change page, so nothing can be written to the person's activity log
// then. At their next sign-in the app reads their own request and, if the password was changed through the link,
// writes the entry and stamps activityLoggedAt on the request in one batch, so it is written once.
//
// Cost (accepted by the owner, 2026-12-05): this runs inside AuthContext's once-per-tab sign-in block, so every
// sign-in by a school account pays one read of its request document, found or not, plus one read that the rules
// spend on the user document to check the institution. sessionStorage holds the once-per-tab flag, so a new tab
// pays again. About 500 sign-ins a day would be 1,000 reads, 2% of the free 50,000. The two writes happen once per
// changed request. Kept small on purpose: no query, no listener, and nothing at all for the super admin.

/** The entry's detail: when the password was changed, if known. The rules allow at most 200 characters. */
export function passwordChangeDetail(changedAt: Date | null): string {
  const when = changedAt
    ? ` on ${changedAt.toLocaleDateString(undefined, { dateStyle: "long" })}`
    : "";
  return `Changed through a password change link${when}; recorded at the next sign-in`;
}

/** Whether this request still needs its activity entry. */
export function needsActivityEntry(
  request: Pick<PasswordRequest, "status" | "activityLoggedAt"> | undefined,
): boolean {
  return (
    !!request &&
    (request.status === "changed" || request.status === "notified") &&
    !request.activityLoggedAt
  );
}

/**
 * Writes the "Changed password" entry once, at sign-in. Never throws and never blocks sign-in: the caller does not
 * await it, and any failure (no request, a refused rule, offline) is ignored.
 */
export async function recordPasswordChangeActivity(
  uid: string,
  institutionId: string,
  authUser: { email: string | null } | null,
): Promise<void> {
  const authEmail = authUser?.email;
  if (!uid || !institutionId || institutionId === "*" || !authEmail) return;
  try {
    const ref = requestRef(db, institutionId, normaliseEmail(authEmail));
    const snap = await getDoc(ref);
    const request = snap.exists()
      ? (snap.data() as PasswordRequest)
      : undefined;
    if (!needsActivityEntry(request)) return;
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "users", uid, "activity_log")), {
      eventType: "password_change",
      detail: passwordChangeDetail(request?.changedAt?.toDate() ?? null),
      timestamp: new Date().toISOString(),
      recordedAt: serverTimestamp(),
      uid,
      institutionId,
    });
    batch.update(ref, { activityLoggedAt: serverTimestamp() });
    await batch.commit();
  } catch {
    // Non-critical, like the sign_in entry: a missed entry is retried at the next sign-in in a new tab.
  }
}
