import { SUBMISSION_MAX_ATTEMPTS, SUBMISSION_NAME_MAX } from "./fileLimits";
import { errorCode } from "./reportError";

// What a student's submission must meet before it is written, kept in step with the submission rules in
// firestore.rules (SUBMISSION_FILES_SPEC.md PR A: S30 and the attempt cap; PR B2: closing and the graded lock). Pure,
// no Firebase; times are milliseconds.

/**
 * How far before the server's time `submittedAt` is set. The rules accept it only between `request.time − 2 minutes`
 * and `request.time` (S30), so it must never be ahead of the server: this margin covers the error in the offset, and
 * leaves almost two minutes for the write to arrive.
 */
export const SUBMIT_CLOCK_MARGIN_MS = 5_000;

/**
 * The `submittedAt` to write: the device's time corrected by the Realtime Database's server-time offset
 * (serverNow − clientNow, as exams use it), less the margin. Without an offset the device clock is trusted.
 */
export function submittedAtMs(
  clientNowMs: number,
  offsetMs: number | null,
): number {
  return clientNowMs + (offsetMs ?? 0) - SUBMIT_CLOCK_MARGIN_MS;
}

/** Can a student who has submitted `attempts` times submit again? */
export const hasAttemptsLeft = (attempts: number | undefined): boolean =>
  (attempts ?? 0) < SUBMISSION_MAX_ATTEMPTS;

const ATTEMPTS_USED_MESSAGE = `You've used all ${SUBMISSION_MAX_ATTEMPTS} attempts for this work.`;

/** Shown when the server refuses a submission: a wrong device clock is the cause a student can fix. */
export const SUBMIT_REFUSED_MESSAGE =
  "Could not submit this file. Check your device's date and time, then try again. If it still fails, ask your teacher.";

/** What the student sees when a submission fails for a reason other than the file itself. */
export function submitErrorMessage(err: unknown): string {
  return errorCode(err) === "permission-denied"
    ? SUBMIT_REFUSED_MESSAGE
    : "Could not submit this file. Please try again.";
}

/**
 * A file name short enough for the rules (at most 200 characters), keeping its extension: "a very long … name.pdf"
 * keeps ".pdf". A name with no usable extension is simply cut.
 */
export function fitFileName(
  name: string,
  max: number = SUBMISSION_NAME_MAX,
): string {
  const chars = Array.from(name);
  if (chars.length <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? Array.from(name.slice(dot)) : [];
  if (ext.length === 0 || ext.length > 10) return chars.slice(0, max).join("");
  return chars.slice(0, max - ext.length).join("") + ext.join("");
}

// ── Closing and the graded lock (SUBMISSION_FILES_SPEC.md PR B2: S14, S19) ──

/** The closing day in Jamaica as "December 15, 2026": submissions close at 23:59:59 there (S23, S29). */
export function closingDayLabel(closeAtMs: number): string {
  return new Date(closeAtMs).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Jamaica",
  });
}

/** Has the assignment closed to submissions? Unknown closing times count as open; the rules decide then. */
function isClosed(
  closeAtMs: number | undefined,
  nowMs: number,
): closeAtMs is number {
  return closeAtMs !== undefined && nowMs > closeAtMs;
}

export const closedMessage = (closeAtMs: number): string =>
  `Submissions for this assignment closed on ${closingDayLabel(closeAtMs)}.`;

export const GRADED_LOCK_MESSAGE =
  "This work has been graded, so it can't be resubmitted. Your teacher can return it if you need to resubmit.";

/**
 * Why the student can't submit now, or null: closed (S14), graded (S19) or out of attempts, in that order. The rules
 * refuse the same writes; this says why in plain words first.
 */
export function submitBlockedReason(p: {
  status: string | undefined;
  attempts: number | undefined;
  closeAtMs: number | undefined;
  nowMs: number;
}): string | null {
  if (isClosed(p.closeAtMs, p.nowMs)) return closedMessage(p.closeAtMs);
  if (p.status === "graded") return GRADED_LOCK_MESSAGE;
  if (!hasAttemptsLeft(p.attempts)) return ATTEMPTS_USED_MESSAGE;
  return null;
}

/** The grade fields grading writes (grading.ts), all removed by a Return (returnSubmission.ts). */
export const GRADE_FIELDS = [
  "grade",
  "maxGrade",
  "feedback",
  "gradedBy",
  "gradedByName",
  "gradedAt",
  "rubricScores",
  "rubricTotal",
  "rubricMax",
] as const;

/**
 * The results a Return deletes: only those this assignment wrote. In gradebook mode the result is found by its column,
 * which another assignment may share, and then it may hold that assignment's grade (S36: "whose assignmentId is that
 * assignment").
 */
export function resultsOfAssignment<T extends { assignmentId?: unknown }>(
  results: T[],
  assignmentId: string,
): T[] {
  return results.filter((r) => r.assignmentId === assignmentId);
}

/**
 * Why graded work can't be returned now, or null: a Return never raises the cap of attempts (S27), and none is offered
 * once the assignment has closed, since the student couldn't resubmit (S40). The rules refuse both.
 */
export function returnBlockedReason(p: {
  attempts: number | undefined;
  closeAtMs: number | undefined;
  nowMs: number;
}): string | null {
  if (!hasAttemptsLeft(p.attempts))
    return `This student has used all ${SUBMISSION_MAX_ATTEMPTS} attempts, so the work can't be returned.`;
  if (isClosed(p.closeAtMs, p.nowMs))
    return `Submissions closed on ${closingDayLabel(p.closeAtMs)}, so the student couldn't resubmit. Return isn't available.`;
  return null;
}
