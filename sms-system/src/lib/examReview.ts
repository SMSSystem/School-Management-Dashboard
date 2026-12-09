import {
  EXAM_LIMITS,
  type ExamQuestion,
  type ExamQuestionResult,
} from "@/types/exams";
import { millisOf } from "./examListLogic";
import { EXAM_RESULT_LABELS } from "./examPaperLogic";

// A student's review of their own paper (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §6 and §8.4). Pure and
// Firebase-free; times are milliseconds since 1970. firestore.rules (examReviewOpenFor) is what enforces the opening
// time: reviewOpensAt() is the same test for the screens. A student sees what they chose and the result word for each
// question, never the correct option or the points (R5).

const MINUTE_MS = 60_000;

/**
 * When the review opens: the later of the score's release and the close plus the longest extra time, so nobody can
 * still be sitting it (§6). Null when the exam has review off or the score has no release time (not released yet, or
 * released only when the teacher presses Release).
 */
export function reviewOpensAt(p: {
  review: boolean | undefined;
  closesAtMs: number | undefined;
  releaseAtMs: number | null | undefined;
}): number | null {
  if (p.review !== true || p.closesAtMs === undefined) return null;
  if (p.releaseAtMs === null || p.releaseAtMs === undefined) return null;
  return Math.max(
    p.releaseAtMs,
    p.closesAtMs + EXAM_LIMITS.maxExtraMinutes * MINUTE_MS,
  );
}

/** Is the review open now? */
export function reviewOpen(
  p: Parameters<typeof reviewOpensAt>[0],
  nowMs: number,
): boolean {
  const at = reviewOpensAt(p);
  return at !== null && at <= nowMs;
}

/**
 * What the student's finished screen and Exams list offer (§8.4): the review link once it is open, "from <time>" while
 * the score is released or scheduled but the review is not open yet, and nothing when review is off or there is no
 * release time.
 */
export type ReviewEntry =
  | { open: true }
  | { open: false; opensAtMs: number }
  | null;

export function reviewEntry(
  p: Parameters<typeof reviewOpensAt>[0],
  nowMs: number,
): ReviewEntry {
  const at = reviewOpensAt(p);
  if (at === null) return null;
  return at <= nowMs ? { open: true } : { open: false, opensAtMs: at };
}

/** The review entry for a student's own released grade (or none without one), from what the screen already read. */
export function gradeReviewEntry(
  exam: { review?: boolean; closesAt?: unknown },
  grade: { releaseAt?: { toMillis(): number } | null } | null,
  nowMs: number,
): ReviewEntry {
  if (!grade) return null;
  return reviewEntry(
    {
      review: exam.review,
      closesAtMs: millisOf(exam.closesAt),
      releaseAtMs: grade.releaseAt?.toMillis() ?? null,
    },
    nowMs,
  );
}

/** How long the review page waits before asking again after the server refused while the device clock said open. */
export const REVIEW_SOON_RETRY_MS = 30_000;
const REVIEW_REFETCH_MARGIN_MS = 1_000;
/** Longer than this, the page does not wait: the student comes back to it another day. */
const REVIEW_REFETCH_MAX_MS = 24 * 60 * MINUTE_MS;

/**
 * When the review page, showing "not open yet", should read again (§8.4): just after the opening time, or after
 * REVIEW_SOON_RETRY_MS when the server's clock is behind the device's (`soon`). Null when that is more than a day away.
 */
export function reviewRefetchDelay(
  later: { opensAtMs: number; soon: boolean },
  nowMs: number,
): number | null {
  if (later.soon) return REVIEW_SOON_RETRY_MS;
  const wait = Math.max(0, later.opensAtMs - nowMs) + REVIEW_REFETCH_MARGIN_MS;
  return wait > REVIEW_REFETCH_MAX_MS ? null : wait;
}

/** The student's review page of an exam. */
export const reviewHref = (examId: string) =>
  `/dashboard/list/exams/${examId}/review`;

/** The notes above the questions, each only when it applies, in the spec's order (§8.4). */
export function reviewNotes(p: {
  /** The exam's Auto-Grade; false means the teacher marked it by hand. */
  autoGrade: boolean | undefined;
  grade: { method: "auto" | "manual"; manualReason?: string };
  /** A paper exists: the student sat the exam. Without one, the score was entered by hand (R10). */
  hasPaper: boolean;
  partialMarks: boolean;
}): string[] {
  const notes: string[] = [];
  const byHand = p.autoGrade === false;
  if (!p.hasPaper) notes.push("Your score was entered by your teacher.");
  else if (byHand) notes.push("Your teacher marked this exam by hand.");
  else if (p.grade.method === "manual" && !p.grade.manualReason)
    notes.push("Your score was marked by your teacher.");
  if (p.grade.manualReason) notes.push("Your teacher changed this score.");
  if (p.hasPaper && p.partialMarks)
    notes.push("Some incorrect answers earned part marks.");
  return notes;
}

/** An option as the student's review lists it: the text and whether they chose it. No correct mark (R5). */
export type ReviewOption = { id: string; text: string; chosen: boolean };

export type ReviewQuestionView = {
  id: string;
  number: number;
  text: string;
  options: ReviewOption[];
  /** The result word, or null with no paper (R10: the questions only). */
  result: ExamQuestionResult | null;
  resultLabel: string | null;
};

/** The questions in the teacher's order (R3), each with the student's choices and the stored result. */
export function reviewQuestions(
  questions: readonly ExamQuestion[],
  paper: {
    answers: Readonly<Record<string, readonly string[]>>;
    results: Readonly<Record<string, ExamQuestionResult>>;
  } | null,
): ReviewQuestionView[] {
  return questions.map((q, i) => {
    const chosen = new Set(paper?.answers[q.id] ?? []);
    const result = paper ? (paper.results[q.id] ?? "unanswered") : null;
    return {
      id: q.id,
      number: i + 1,
      text: q.text,
      options: q.options.map((o) => ({
        id: o.id,
        text: o.text,
        chosen: chosen.has(o.id),
      })),
      result,
      resultLabel: result ? EXAM_RESULT_LABELS[result] : null,
    };
  });
}

/**
 * The staff's Turn on review (§8.3): shown while the exam has review off; disabled, with the reason, for an exam finalized
 * before its papers were kept (R16).
 */
export function turnOnReviewState(exam: {
  review?: boolean;
  status?: string;
  papersKept?: boolean;
}): { shown: boolean; disabledReason: string | null } {
  if (exam.review === true) return { shown: false, disabledReason: null };
  return {
    shown: true,
    disabledReason:
      exam.status === "finalized" && exam.papersKept !== true
        ? "This exam was finalized before answers were kept, so there is nothing to review."
        : null,
  };
}

/** "Show only incorrect and not answered": the questions the student may want to look at again. */
export function needsAnotherLook(q: ReviewQuestionView): boolean {
  return q.result === "incorrect" || q.result === "unanswered";
}
