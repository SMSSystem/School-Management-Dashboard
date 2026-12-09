import {
  describeTimeline,
  integrityCellText,
  type TimelineLine,
} from "./examActivityReport";
import { formatExamDateTime } from "./examDateTime";
import {
  EXAM_RESULT_LABELS,
  paperCounts,
  paperMethodText,
  paperNotice,
  paperQuestionView,
  paperSummaryText,
  submitReasonText,
} from "./examPaperLogic";
import { pdfImageKey } from "./examPaperPdfLogic";
import type { LoadedAttempt, ResultsExam } from "./examResultsData";
import type { GradeForRow } from "./examResultsRows";
import type {
  ExamIntegritySummary,
  ExamKeyAnswers,
  ExamPaperDocument,
  ExamQuestion,
} from "@/types/exams";

// The words of one student's part of a paper PDF (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2): the same as
// the staff paper screen (§8.1), worked out here so the PDF component only lays them out and the words are tested.

/** One student as a PDF prints them. */
export type PaperPdfStudent = {
  name: string;
  grade: GradeForRow | null;
  paper: ExamPaperDocument | null;
  /** Only before the student is graded, when there is no paper yet. */
  attempt: LoadedAttempt | null;
  activity: ExamIntegritySummary | null;
};

export type PaperPdfQuestion = {
  id: string;
  number: number;
  text: string;
  /** The picture's key in the PDF's picture map; absent when there is none or it is decorative. */
  imageKey?: string;
  alt?: string;
  options: { id: string; text: string; marks: string }[];
  /** The result word, or null before the student is graded. */
  result: string | null;
  points: string;
};

export type PaperPdfView = {
  name: string;
  scoreLine: string;
  submittedLine: string | null;
  summary: string | null;
  notice: string | null;
  questions: PaperPdfQuestion[];
  activity: {
    figures: string;
    review: boolean;
    lines: TimelineLine[];
    partial: boolean;
  } | null;
};

const optionMarks = (o: { chosen: boolean; correct: boolean }): string =>
  [o.chosen ? "Chosen" : "", o.correct ? "Correct answer" : ""]
    .filter(Boolean)
    .join(", ");

function activityView(
  summary: ExamIntegritySummary | null,
): PaperPdfView["activity"] {
  if (!summary) return null;
  const lines = describeTimeline(summary.timeline);
  const others =
    summary.acts > 0
      ? `; ${summary.acts} other thing${summary.acts === 1 ? "" : "s"} recorded (copy, print and the like)`
      : "";
  return {
    figures: `${integrityCellText(summary)}${others}`,
    review: summary.review,
    lines,
    partial: lines.length > 0 && summary.leaves + summary.acts > lines.length,
  };
}

type ViewInput = {
  exam: Pick<
    ResultsExam,
    "keyRevision" | "status" | "papersKept" | "scoringMode"
  >;
  questions: readonly ExamQuestion[];
  key: ExamKeyAnswers;
  student: PaperPdfStudent;
};

/** The score line: "Score: 8 / 10 (80%) · Marked automatically", or a dash before grading. */
function scoreLineOf(grade: GradeForRow | null): string {
  if (!grade) return `Score: — · ${paperMethodText(grade)}`;
  const pct =
    grade.maxScore > 0
      ? ` (${Math.round((grade.score / grade.maxScore) * 100)}%)`
      : "";
  return `Score: ${grade.score} / ${grade.maxScore}${pct} · ${paperMethodText(grade)}`;
}

/** "Submitted <time>, <how>", with what is known; null when nothing is. */
function submittedLineOf(student: PaperPdfStudent): string | null {
  const { grade, attempt } = student;
  const ms = grade?.submittedAtMs ?? attempt?.submittedAtMs ?? null;
  const reason = submitReasonText(grade?.submitReason ?? attempt?.submitReason);
  if (ms === null && !reason) return null;
  const when =
    ms !== null ? `Submitted ${formatExamDateTime(ms)}` : "Submitted";
  return reason ? `${when}, ${reason}` : when;
}

/** One question as the PDF prints it. */
function questionOf(
  p: ViewInput,
  q: ExamQuestion,
  index: number,
  chosen: readonly string[] | undefined,
): PaperPdfQuestion {
  const view = paperQuestionView({
    question: q,
    chosen,
    correctIds: p.key[q.id],
    scoringMode: p.exam.scoringMode,
    storedResult: p.student.paper?.results[q.id],
  });
  const picture = q.image && !q.image.decorative ? q.image : null;
  return {
    id: q.id,
    number: index + 1,
    text: q.text,
    ...(picture ? { imageKey: pdfImageKey(picture), alt: picture.alt } : {}),
    options: view.options.map((o) => ({
      id: o.id,
      text: o.text,
      marks: optionMarks(o),
    })),
    result: view.result ? EXAM_RESULT_LABELS[view.result] : null,
    points: `Points: ${view.result ? view.earned : "—"} / ${view.points}`,
  };
}

/** One student's part of a paper PDF, from what the paper screen shows. */
export function paperPdfView(p: ViewInput): PaperPdfView {
  const { grade, paper, attempt } = p.student;
  const notice = paperNotice({
    hasPaper: !!paper,
    paperKeyRevision: paper?.keyRevision,
    examKeyRevision: p.exam.keyRevision ?? 1,
    autoGradeKeyRevision:
      grade?.method === "auto" ? grade.keyRevision : undefined,
    finalized: p.exam.status === "finalized",
    papersKept: p.exam.papersKept === true,
    hasGrade: !!grade,
    attempt,
  });
  const answers =
    !notice || notice.showAnswers
      ? (paper?.answers ?? attempt?.answers)
      : undefined;
  return {
    name: p.student.name,
    scoreLine: scoreLineOf(grade),
    submittedLine: submittedLineOf(p.student),
    summary: paper
      ? paperSummaryText(paperCounts(paper.results, p.questions))
      : null,
    notice: notice?.text ?? null,
    questions:
      !notice || notice.showQuestions
        ? p.questions.map((q, i) => questionOf(p, q, i, answers?.[q.id]))
        : [],
    activity: activityView(p.student.activity),
  };
}

/** The line under the exam's title: class, subject and date, with what is known. */
export function examPdfSubtitle(
  exam: Pick<ResultsExam, "className" | "subjectName" | "date">,
): string {
  return [exam.className, exam.subjectName, exam.date]
    .filter(Boolean)
    .join(" · ");
}
