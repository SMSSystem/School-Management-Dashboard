import type { Timestamp } from "firebase/firestore";

// A forgot-password request: institutions/{institutionId}/password_requests/{normalised email}
// (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, section 7.1). There is no stored expiry: a request
// is expired once requestedAt is more than 7 days old (REQUEST_LIFE_MS in src/lib/passwordRequests.ts).

export type PasswordRequestStatus =
  | "requested" // made on the public page
  | "approved" // an administrator approved it and asked Firebase to email the link
  | "rejected" // an administrator turned it down
  | "changed" // the person chose a new password through the link
  | "notified"; // an administrator sent the "password changed" notice

export type PasswordRequest = {
  // Written by the public page; the rules allow exactly these keys at create.
  institutionId: string;
  email: string;
  note: string;
  status: PasswordRequestStatus;
  requestedAt: Timestamp;
  // Written by an administrator (PR C).
  targetUid?: string;
  targetName?: string;
  targetRole?: string;
  decidedBy?: string;
  decidedAt?: Timestamp;
  verifiedMethod?: "phone" | "in_person" | "other";
  rejectedReason?: string;
  // When Firebase was last asked to email the link: set at approval and by Resend link (the rules allow a resend 5
  // minutes after it).
  linkSentAt?: Timestamp;
  headsUpSentAt?: Timestamp;
  // Written by the change-link page.
  changedAt?: Timestamp;
  // Written by an administrator when the notice is sent (PR C).
  notifiedAt?: Timestamp;
  notifiedBy?: string;
  // Written by the account holder at their next sign-in (PR C).
  activityLoggedAt?: Timestamp;
};
