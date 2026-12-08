import type {
  ExamKeyAnswers,
  ExamQuestion,
  ExamQuestionResult,
  ExamScoringMode,
} from "@/types/exams";
import { EXAM_LIMITS } from "@/types/exams";
import { round2, scoreQuestion } from "./examScoring";

// A student's paper (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §4.1 and §5): what they chose for each
// question and how it compares with the key, kept in `papers/{studentUid}` after Finalize deletes the attempt. Pure
// and Firebase-free: the caller passes the server-time marker, so the app and the emulator tests build the same
// document.

/** The words for a result, on the staff paper and (later) the student's review. */
export const EXAM_RESULT_LABELS: Record<ExamQuestionResult, string> = {
  correct: "Correct",
  incorrect: "Incorrect",
  unanswered: "Not answered",
  unmarked: "Not marked",
};

const validIds = (
  question: ExamQuestion,
  ids: readonly string[] | undefined,
): string[] => {
  const valid = new Set(question.options.map((o) => o.id));
  return (ids ?? []).filter((id) => valid.has(id));
};

/**
 * One question's result and points. Blank is "unanswered" whether or not the question has a key answer; an answer to a
 * question with no usable key answer is "unmarked" (scoreQuestion gives it `correct: false`, which must not become
 * "incorrect"); a partly right multiple-answer question is "incorrect", even where partial credit gave it points.
 */
export function questionOutcome(
  question: ExamQuestion,
  chosen: readonly string[] | undefined,
  correctIds: readonly string[] | undefined,
  scoringMode: ExamScoringMode,
): { result: ExamQuestionResult; earned: number } {
  const score = scoreQuestion(question, chosen, correctIds, scoringMode);
  if (!score.answered) return { result: "unanswered", earned: 0 };
  if (validIds(question, correctIds).length === 0)
    return { result: "unmarked", earned: 0 };
  return {
    result: score.correct ? "correct" : "incorrect",
    earned: score.earned,
  };
}

/**
 * The fields of `papers/{studentUid}`: the student's chosen options (only for the exam's questions, so the map stays
 * within the rules' 100 keys) and one result per question, worked out with the key at `keyRevision`.
 */
export function paperFields(p: {
  institutionId: string;
  student: { studentId: string; studentName: string; classId: string };
  answers: Readonly<Record<string, readonly string[]>> | undefined;
  questions: readonly ExamQuestion[];
  key: ExamKeyAnswers;
  scoringMode: ExamScoringMode | undefined;
  keyRevision: number;
  writerUid: string;
  serverTime: unknown;
}): Record<string, unknown> {
  const answers: Record<string, string[]> = {};
  const results: Record<string, ExamQuestionResult> = {};
  let partialMarks = false;
  for (const q of p.questions.slice(0, EXAM_LIMITS.maxQuestions)) {
    const chosen = p.answers?.[q.id];
    // Only the question's own option ids, once each: the attempt rule cannot bound the strings a student writes,
    // and the paper is kept for good (scoring ignores anything else too).
    const kept = Array.isArray(chosen) ? [...new Set(validIds(q, chosen))] : [];
    if (kept.length > 0) answers[q.id] = kept;
    const outcome = questionOutcome(
      q,
      chosen,
      p.key[q.id],
      p.scoringMode ?? "all_or_nothing",
    );
    results[q.id] = outcome.result;
    if (outcome.result === "incorrect" && outcome.earned > 0)
      partialMarks = true;
  }
  return {
    institutionId: p.institutionId,
    studentId: p.student.studentId,
    studentName: p.student.studentName,
    classId: p.student.classId,
    answers,
    results,
    partialMarks,
    keyRevision: p.keyRevision,
    writtenBy: p.writerUid,
    writtenAt: p.serverTime,
  };
}

export type PaperCounts = Record<ExamQuestionResult, number>;

/** How many questions have each result. */
export function paperCounts(
  results: Readonly<Record<string, ExamQuestionResult>>,
  questions: readonly ExamQuestion[],
): PaperCounts {
  const counts: PaperCounts = {
    correct: 0,
    incorrect: 0,
    unanswered: 0,
    unmarked: 0,
  };
  for (const q of questions) {
    const r = results[q.id];
    if (r) counts[r] += 1;
  }
  return counts;
}

/** The summary line: "12 correct, 5 incorrect, 2 not answered, 6 not marked", leaving out a count of 0. */
export function paperSummaryText(counts: PaperCounts): string {
  const parts = (["correct", "incorrect", "unanswered", "unmarked"] as const)
    .filter((r) => counts[r] > 0)
    .map((r) => `${counts[r]} ${EXAM_RESULT_LABELS[r].toLowerCase()}`);
  return parts.length > 0 ? parts.join(", ") : "No questions";
}

/** An option as the staff paper lists it. */
export type PaperOption = {
  id: string;
  text: string;
  chosen: boolean;
  correct: boolean;
};

/** One question of the staff paper: its options marked chosen and correct, the result and the points. */
export function paperQuestionView(p: {
  question: ExamQuestion;
  chosen: readonly string[] | undefined;
  correctIds: readonly string[] | undefined;
  scoringMode: ExamScoringMode | undefined;
  /** The stored result, when a paper exists; otherwise the screen shows no result (not graded yet). */
  storedResult?: ExamQuestionResult;
}): {
  options: PaperOption[];
  result: ExamQuestionResult | null;
  earned: number;
  points: number;
} {
  const chosen = new Set(p.chosen ?? []);
  const correct = new Set(validIds(p.question, p.correctIds));
  const outcome = questionOutcome(
    p.question,
    p.chosen,
    p.correctIds,
    p.scoringMode ?? "all_or_nothing",
  );
  return {
    options: p.question.options.map((o) => ({
      id: o.id,
      text: o.text,
      chosen: chosen.has(o.id),
      correct: correct.has(o.id),
    })),
    result: p.storedResult ?? null,
    earned: round2(outcome.earned),
    points: p.question.points,
  };
}

/**
 * Which students need a paper written: every finished attempt (submitted, or in progress past its deadline and the
 * submit grace, as planGrading counts it) whose paper is missing or was worked out with an older key.
 */
export function planPapers(input: {
  attempts: readonly {
    studentId: string;
    status: "in_progress" | "submitted";
    deadlineAtMs: number;
  }[];
  /** Student id -> the keyRevision of their stored paper. */
  papers: ReadonlyMap<string, number>;
  keyRevision: number;
  nowMs: number;
}): string[] {
  const graceMs = EXAM_LIMITS.submitGraceSeconds * 1000;
  return input.attempts
    .filter(
      (a) => a.status === "submitted" || input.nowMs > a.deadlineAtMs + graceMs,
    )
    .filter((a) => {
      const revision = input.papers.get(a.studentId);
      return revision === undefined || revision < input.keyRevision;
    })
    .map((a) => a.studentId);
}

/** How a score was made, for the paper's header. */
export function paperMethodText(
  grade: {
    method: "auto" | "manual";
    manualReason?: string;
    gradedByName?: string;
  } | null,
): string {
  if (!grade) return "Not graded yet";
  const by = grade.gradedByName ? ` by ${grade.gradedByName}` : "";
  if (grade.method === "auto") return "Marked automatically";
  return grade.manualReason
    ? `Changed${by}: ${grade.manualReason}`
    : `Entered${by}`;
}

const SUBMIT_REASON_TEXT: Record<"student" | "timeout" | "expired", string> = {
  student: "handed in by the student",
  timeout: "handed in when the time ran out",
  expired: "left unfinished and marked expired",
};

/** How the attempt ended, for the paper's header; empty when nothing is known. */
export function submitReasonText(
  reason: "student" | "timeout" | "expired" | undefined,
): string {
  return reason ? SUBMIT_REASON_TEXT[reason] : "";
}

/**
 * What the staff paper says instead of, or above, the questions' results (EXAM_PAPER_REVIEW_SPEC.md §8.1). Null when
 * the paper is there and current.
 */
export function paperNotice(p: {
  hasPaper: boolean;
  paperKeyRevision?: number;
  examKeyRevision: number;
  /** The key revision of an automatic score; a teacher's score does not follow the key. */
  autoGradeKeyRevision?: number;
  finalized: boolean;
  papersKept: boolean;
  hasGrade: boolean;
  attempt: { status: "in_progress" | "submitted" } | null;
}): { text: string; showQuestions: boolean; showAnswers: boolean } | null {
  if (p.hasPaper) {
    if ((p.paperKeyRevision ?? 0) < p.examKeyRevision)
      return {
        text: "These answers were marked with an earlier answer key. Grade now brings them up to date.",
        showQuestions: true,
        showAnswers: true,
      };
    // The paper is on the new key but the automatic score is not yet, so the points shown may not add up to it.
    return (p.autoGradeKeyRevision ?? p.examKeyRevision) < p.examKeyRevision
      ? {
          text: "The score was worked out with an earlier answer key, so the points below may not add up to it. Grade now brings it up to date.",
          showQuestions: true,
          showAnswers: true,
        }
      : null;
  }
  if (p.finalized && !p.papersKept) {
    return {
      text: "This student's answers were not kept: the exam was finalized before papers were saved.",
      showQuestions: false,
      showAnswers: false,
    };
  }
  if (p.attempt) {
    return p.attempt.status === "in_progress"
      ? {
          text: "Not graded yet: this student has not handed in.",
          showQuestions: true,
          showAnswers: true,
        }
      : { text: "Not graded yet.", showQuestions: true, showAnswers: true };
  }
  if (p.hasGrade)
    return {
      text: "Score entered by a teacher; this student did not sit the exam online.",
      showQuestions: true,
      showAnswers: false,
    };
  return {
    text: "This student has not sat this exam.",
    showQuestions: false,
    showAnswers: false,
  };
}
