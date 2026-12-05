import {
  EMAIL_COOLDOWN_MS,
  EMAIL_LIFETIME_CAP,
} from "@/lib/loginEmail/eligibility";

// Whether a password-change email may go to an account (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md
// §10.4). Each one uses one of the institution's 200 EmailJS emails a month, so an account gets at most 12 for life and
// one heads-up a day. The notice skips the daily wait: it follows its own request's heads-up, and the two are one
// conversation. Pure, so the page and the tests share the rule. Returns the first reason that blocks a send, or null.

export type ChangeEmailKind = "heads_up" | "notice";

export type ChangeEmailTarget = {
  status?: string;
  /** When the last heads-up or notice went to this account (ms since the epoch), if ever. */
  emailedAtMs?: number | null;
  /** Lifetime count of heads-ups and notices sent to this account. */
  count?: number | null;
};

export function changeEmailBlockReason(
  kind: ChangeEmailKind,
  target: ChangeEmailTarget,
  nowMs: number,
): string | null {
  if (target.status === "inactive") return "This account is deactivated.";
  if ((target.count ?? 0) >= EMAIL_LIFETIME_CAP) {
    return `This account has already had ${EMAIL_LIFETIME_CAP} password emails.`;
  }
  if (
    kind === "heads_up" &&
    target.emailedAtMs != null &&
    nowMs - target.emailedAtMs < EMAIL_COOLDOWN_MS
  ) {
    return "A password email went to this account in the last 24 hours.";
  }
  return null;
}

/**
 * Only the super admin emails an administrator account (D9): the rules refuse anyone else the account's counters, so
 * such a send would leave no count behind and the cap could never apply.
 */
export function adminAccountEmailBlock(
  targetRole: string | undefined,
  actorRole: string | null | undefined,
): string | null {
  return targetRole === "institution_admin" && actorRole !== "super_admin"
    ? "Only the platform owner can email administrator accounts."
    : null;
}

/** The first moment of this month, local time, as the audit log's ISO timestamp (for the month's email count). */
export function monthStartIso(now = new Date()): string {
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

/** Which email a request's row offers: a heads-up while an approved request has none, a notice once it is changed. */
export function rowEmailKind(request: {
  status: string;
  headsUpSentAt?: unknown;
}): ChangeEmailKind | null {
  if (request.status === "approved" && !request.headsUpSentAt)
    return "heads_up";
  if (request.status === "changed") return "notice";
  return null;
}
