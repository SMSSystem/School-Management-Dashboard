// The ungraded-work reminder (SUBMISSION_FILES_SPEC.md S28, section 8.1). Ungraded files are removed at the term's
// end (S18), so from 14 days before it the people who grade are told what is still ungraded, and from 3 days before
// they are warned. It cannot be dismissed, and nothing is read for it outside a term's last 14 days.

import { termEndMoment } from "@/lib/assignmentDates";
import { isIsoDateString } from "@/lib/isoDate";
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

// ── Home (PR E4b) ──

export type EndingTerm = {
  id: string;
  name: string;
  endMs: number;
  stage: ReminderStage;
};

/** The terms in their last 14 days, soonest first: only these are read for on Home. */
export function endingTerms(
  terms: { id: string; name?: string; endDate?: unknown }[] | undefined,
  nowMs: number,
): EndingTerm[] {
  const out: EndingTerm[] = [];
  for (const t of terms ?? []) {
    if (!isIsoDateString(t.endDate)) continue;
    const endMs = termEndMoment(t.endDate).getTime();
    const stage = reminderStage(endMs, nowMs);
    if (stage) out.push({ id: t.id, name: t.name?.trim() ?? "", endMs, stage });
  }
  return out.sort((a, b) => a.endMs - b.endMs);
}

/** "1 assignment" / "{n} assignments". */
function assignmentsWord(n: number): string {
  return n === 1 ? "1 assignment" : `${n} assignments`;
}

/**
 * A Home banner's words for one ending term: with the number of assignments for teachers, without it for admins
 * (their count covers the whole school in one query).
 */
export function homeBannerText(
  count: number,
  assignmentCount: number | null,
  term: EndingTerm,
): { heading: string; body: string } {
  const date = closingDayLabel(term.endMs);
  const what =
    assignmentCount === null
      ? `${count === 1 ? "1 piece of work is" : `${count} pieces of work are`} not graded.`
      : `${count === 1 ? "1 piece of work" : `${count} pieces of work`} in ${assignmentsWord(assignmentCount)} ${count === 1 ? "is" : "are"} not graded.`;
  // A term without a name reads "this term" / "The term" rather than a blank.
  const named = term.name !== "";
  return {
    heading:
      term.stage === "warning"
        ? `Grade before ${named ? term.name : "this term"} ends`
        : `Work still to grade ${named ? `in ${term.name}` : "this term"}`,
    body:
      `${what} ${named ? term.name : "The term"} ends on ${date}.` +
      (term.stage === "warning" ? ` Files will be removed on ${date}.` : ""),
  };
}

/** The assignments with the most ungraded work first (then by title), at most `max` of them. */
export function topAssignments<T extends { id: string; title?: string }>(
  list: T[],
  counts: Record<string, number | undefined>,
  max: number,
): T[] {
  return list
    .filter((a) => (counts[a.id] ?? 0) > 0)
    .sort(
      (a, b) =>
        (counts[b.id] ?? 0) - (counts[a.id] ?? 0) ||
        (a.title ?? "").localeCompare(b.title ?? ""),
    )
    .slice(0, max);
}

/** The Assignments list opened with "Has ungraded work" ticked. */
export const UNGRADED_LIST_URL = "/dashboard/list/assignments?ungraded=1";
