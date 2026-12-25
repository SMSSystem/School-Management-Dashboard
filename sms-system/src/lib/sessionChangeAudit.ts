import { MAX_AUDIT_DETAIL } from "@/lib/auditEntry";
import { shortDate } from "@/lib/blockDates";
import type { ChangeFields, PlannedAudit } from "@/lib/sessions";

// The Audit Log detail of a `session_change` entry (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.5):
// "Subject A: 1 Dec 2026 postponed to 12 Jan 2027. Reason: …", cut to the 300-character limit with the reason last,
// so a long reason is what gets cut.

/** What a change says, without the subject: "1 Dec 2026 postponed to 12 Jan 2027". */
function changeText(
  c: Pick<ChangeFields, "kind" | "originalDate" | "newDate">,
): string {
  if (c.kind === "added") return `Added on ${shortDate(c.newDate as string)}`;
  const from = shortDate(c.originalDate as string);
  if (c.kind === "cancelled") return `${from} cancelled`;
  return c.newDate
    ? `${from} postponed to ${shortDate(c.newDate)}`
    : `${from} postponed, new date TBD`;
}

/** " undone", or for a leftover ". Deleted: its class moved to another term". */
function leftoverText(leftover: string | undefined): string {
  if (!leftover) return " undone";
  const why = leftover.replace(/\.$/, "");
  return `. Deleted: ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
}

/**
 * The detail of one session's audit entry. `leftover` (SC-D2, the block's Session changes list): why a change that no
 * longer applies was deleted, said instead of "undone".
 */
export function sessionChangeAuditDetail(
  subjectName: string,
  audit: PlannedAudit,
  leftover?: string,
): string {
  const head = audit.after
    ? `${subjectName}: ${changeText(audit.after)}`
    : `${subjectName}: ${changeText(audit.before as ChangeFields)}${leftoverText(leftover)}`;
  const reason = audit.after ? audit.after.reason : "";
  const detail = reason ? `${head}. Reason: ${reason}` : `${head}.`;
  return detail.length > MAX_AUDIT_DETAIL
    ? `${detail.slice(0, MAX_AUDIT_DETAIL - 1)}…`
    : detail;
}
