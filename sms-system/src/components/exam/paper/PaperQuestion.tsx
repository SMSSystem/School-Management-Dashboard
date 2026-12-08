import QuestionImage from "@/components/exam/take/QuestionImage";
import { EXAM_RESULT_LABELS, paperQuestionView } from "@/lib/examPaperLogic";
import type {
  ExamQuestion,
  ExamQuestionResult,
  ExamScoringMode,
} from "@/types/exams";

const RESULT_CLS: Record<ExamQuestionResult, string> = {
  correct:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200",
  incorrect: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  unanswered: "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
  unmarked:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200",
};

// The words carry the meaning; the mark beside them is decoration (WCAG 1.4.1: never colour alone).
const RESULT_MARK: Record<ExamQuestionResult, string> = {
  correct: "✓",
  incorrect: "✗",
  unanswered: "–",
  unmarked: "?",
};

// One question of a student's paper for staff (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.1 and §11): the
// number as a heading, the text and picture, the options as a read-only list marked "Chosen" and "Correct answer", the
// result and the points. Before the student is graded there is no result.
export default function PaperQuestion({
  number,
  question,
  chosen,
  correctIds,
  scoringMode,
  result,
  pictureSrc,
}: {
  number: number;
  question: ExamQuestion;
  chosen: readonly string[] | undefined;
  correctIds: readonly string[] | undefined;
  scoringMode: ExamScoringMode | undefined;
  result: ExamQuestionResult | undefined;
  pictureSrc: string | undefined;
}) {
  const view = paperQuestionView({
    question,
    chosen,
    correctIds,
    scoringMode,
    storedResult: result,
  });
  return (
    <section
      className="flex flex-col gap-2 rounded-md p-3 ring-1 ring-gray-200 dark:ring-gray-700"
      aria-labelledby={`paper-q-${question.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id={`paper-q-${question.id}`} className="text-sm font-semibold">
          Question {number}
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {view.result && (
            <span
              className={`rounded-full px-2 py-0.5 font-semibold ${RESULT_CLS[view.result]}`}
            >
              <span aria-hidden="true">{RESULT_MARK[view.result]} </span>
              {EXAM_RESULT_LABELS[view.result]}
            </span>
          )}
          <span className="tabular-nums text-gray-600 dark:text-gray-300">
            Points: {view.result ? view.earned : "—"} / {view.points}
          </span>
        </div>
      </div>
      <p className="whitespace-pre-line text-sm">{question.text}</p>
      {question.image && !question.image.decorative && (
        <div className="max-w-md">
          {pictureSrc ? (
            <QuestionImage
              image={question.image}
              state="ready"
              src={pictureSrc}
              onRetry={() => undefined}
            />
          ) : (
            <p className="text-xs text-red-700 dark:text-red-300">
              The picture could not be loaded.
            </p>
          )}
          {question.image.alt && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {question.image.alt}
            </p>
          )}
        </div>
      )}
      <ul
        className="flex flex-col gap-1 text-sm"
        aria-label={`Options of question ${number}`}
      >
        {view.options.map((o) => (
          <li
            key={o.id}
            className={`flex flex-wrap items-center gap-2 rounded-md px-2 py-1 ${o.chosen ? "ring-1 ring-sky-400 dark:ring-sky-600" : ""}`}
          >
            <span>{o.text}</span>
            {o.chosen && (
              <span className="rounded bg-sky-100 px-1.5 text-xs font-semibold text-sky-800 dark:bg-sky-900/30 dark:text-sky-200">
                Chosen
              </span>
            )}
            {o.correct && (
              <span className="rounded bg-emerald-100 px-1.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                Correct answer
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
