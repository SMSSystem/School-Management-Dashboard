import { SUBMISSION_MAX_ATTEMPTS, SUBMISSION_NAME_MAX } from "./fileLimits";
import { errorCode } from "./reportError";

// What a student's submission must meet before it is written, kept in step with the submission rules in
// firestore.rules (SUBMISSION_FILES_SPEC.md PR A: S30 and the attempt cap). Pure, no Firebase; times are milliseconds.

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

export const ATTEMPTS_USED_MESSAGE = `You've used all ${SUBMISSION_MAX_ATTEMPTS} attempts for this work.`;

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
