// The ungraded-work reminder (SUBMISSION_FILES_SPEC.md S28, section 8.1). Ungraded files are removed at the term's
// end (S18), so from 14 days before it the people who grade are told what is still ungraded, and from 3 days before
// they are warned. It cannot be dismissed, and nothing is read for it outside a term's last 14 days.

import { canEditAssignment } from "@/lib/assignmentDetailLogic";
import { hasAdminView } from "@/lib/roleCapabilities";
import { closingDayLabel } from "@/lib/submissionChecks";
import type { Role } from "@/types/people";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The reminder starts this long before the term's end. */
export const REMINDER_START_MS = 14 * DAY_MS;
/** ...and becomes a warning this long before it. */
export const WARNING_START_MS = 3 * DAY_MS;

/** A submission with one of these statuses waits for a grade; graded and returned work does not. */
export const UNGRADED_STATUSES = ["submitted", "late"] as const;

export function isUngraded(status: string | undefined | null): boolean {
  return status === "submitted" || status === "late";
}

export type ReminderStage = "info" | "warning";

/** Which reminder a term ending at termEndAtMs gets now: none, the information style, or the warning style. */
export function reminderStage(
  termEndAtMs: number | undefined | null,
  nowMs: number,
): ReminderStage | null {
  if (typeof termEndAtMs !== "number" || !Number.isFinite(termEndAtMs))
    return null;
  const left = termEndAtMs - nowMs;
  if (left < 0 || left > REMINDER_START_MS) return null;
  return left <= WARNING_START_MS ? "warning" : "info";
}

/** The term's end of an assignment (its termEndAt Timestamp) in milliseconds, or null when it has none. */
export function termEndMs(
  assignment: object | null | undefined,
): number | null {
  const end = (assignment as { termEndAt?: unknown } | null | undefined)
    ?.termEndAt;
  if (!end || typeof (end as { toMillis?: unknown }).toMillis !== "function")
    return null;
  const ms = (end as { toMillis(): number }).toMillis();
  return Number.isFinite(ms) ? ms : null;
}

/** True while the assignment's term is in its last 14 days: only then is anything counted. */
export function inReminderWindow(
  assignment: object | null | undefined,
  nowMs: number,
): boolean {
  return reminderStage(termEndMs(assignment), nowMs) !== null;
}

/**
 * Which Assignments list rows are counted for this person: none for anyone who doesn't grade (spectators, students,
 * parents: owner, 2026-12-14), only the page shown for admins (their list can hold the whole school) unless the
 * "Has ungraded work" filter is on, and every row in the window for teachers and senior teachers.
 */
export function ungradedCountScope(
  role: string | null,
  filterOn: boolean,
): "none" | "page" | "all" {
  if (!canEditAssignment(role)) return "none";
  return hasAdminView(role as Role | null) && !filterOn ? "page" : "all";
}

/** The roster with the students whose work is ungraded first, keeping the order within each group. */
export function ungradedFirst<T extends { uid: string }>(
  roster: T[],
  statusOf: (uid: string) => string | undefined,
): T[] {
  const ungraded = roster.filter((s) => isUngraded(statusOf(s.uid)));
  if (ungraded.length === 0) return roster;
  return [...ungraded, ...roster.filter((s) => !isUngraded(statusOf(s.uid)))];
}

/** "1 piece of work is" / "{n} pieces of work are". */
function piecesOfWork(n: number): string {
  return n === 1 ? "1 piece of work is" : `${n} pieces of work are`;
}

/** The banner's words for one assignment. */
export function ungradedBannerText(
  count: number,
  termEndAtMs: number,
  stage: ReminderStage,
): { heading: string; body: string } {
  const date = closingDayLabel(termEndAtMs);
  return {
    heading:
      stage === "warning"
        ? "Grade this work before the term ends"
        : "Work still to grade",
    body:
      `${piecesOfWork(count)} not graded. Term ends on ${date}.` +
      (stage === "warning" ? ` Files will be removed on ${date}.` : ""),
  };
}

/** The badge on an Assignments list row. */
export function ungradedBadgeText(count: number): string {
  return `${count} ungraded`;
}
