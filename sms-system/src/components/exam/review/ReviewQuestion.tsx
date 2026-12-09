import QuestionImage from "@/components/exam/take/QuestionImage";
import type { ReviewQuestionView } from "@/lib/examReview";
import type { ExamQuestion, ExamQuestionResult } from "@/types/exams";

// One question of a student's review (EXAM_PAPER_REVIEW_SPEC.md §8.4): the text, its picture and alt text, each option
// with "Your answer" on the ones the student chose, and the result word. Never the correct option or the points (R5).

const RESULT_COLOURS: Record<ExamQuestionResult, string> = {
  correct:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200",
  incorrect: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-200",
  unanswered:
    "bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100",
  unmarked: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
};

export default function ReviewQuestion({
  view,
  image,
  pictureSrc,
}: {
  view: ReviewQuestionView;
  image: ExamQuestion["image"];
  pictureSrc: string | undefined;
}) {
  return (
    <section
      aria-labelledby={`review-q-${view.id}`}
      className="flex flex-col gap-2 rounded-md p-3 ring-1 ring-gray-200 dark:ring-gray-700"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`review-q-${view.id}`} className="text-sm font-semibold">
          Question {view.number}
        </h2>
        {view.result && view.resultLabel && (
          <span
            className={`rounded px-2 py-0.5 text-xs font-semibold ${RESULT_COLOURS[view.result]}`}
          >
            {view.resultLabel}
          </span>
        )}
      </div>
      <p className="whitespace-pre-line break-words text-sm">{view.text}</p>
      {image && !image.decorative && (
        <div className="max-w-md">
          {pictureSrc ? (
            <QuestionImage
              image={image}
              state="ready"
              src={pictureSrc}
              onRetry={() => undefined}
            />
          ) : (
            <p className="text-xs text-red-700 dark:text-red-300">
              The picture could not be loaded.
            </p>
          )}
          {image.alt && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {image.alt}
            </p>
          )}
        </div>
      )}
      <ul
        className="flex flex-col gap-1 text-sm"
        aria-label={`Options of question ${view.number}`}
      >
        {view.options.map((o) => (
          <li
            key={o.id}
            className={`flex flex-wrap items-center gap-2 rounded-md px-2 py-1 ${o.chosen ? "ring-1 ring-sky-400 dark:ring-sky-600" : ""}`}
          >
            <span className="break-words">{o.text}</span>
            {o.chosen && (
              <span className="rounded bg-sky-100 px-1.5 text-xs font-semibold text-sky-800 dark:bg-sky-900/30 dark:text-sky-200">
                Your answer
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
