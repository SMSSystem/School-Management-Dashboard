import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import RouteFallback from "@/components/RouteFallback";
import ReviewQuestion from "@/components/exam/review/ReviewQuestion";
import ExamScoreBox from "@/components/exam/take/ExamScoreBox";
import { reviewPictureKey, useExamReview } from "@/hooks/useExamReview";
import { formatExamDateTime } from "@/lib/examDateTime";
import { paperCounts, paperSummaryText } from "@/lib/examPaperLogic";
import {
  needsAnotherLook,
  reviewNotes,
  reviewQuestions,
} from "@/lib/examReview";
import { scoreView } from "@/lib/examStudentLogic";

// A student's review of their own paper (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.4): the score and comment,
// the notes, the summary line, a filter, and each question with what they chose and the result word. Never the correct
// option or the points (R5). Students only; the rules decide when it opens (§6), and a parent never reaches it (R2).
const ExamReviewPage = () => {
  const { examId } = useParams();
  const r = useExamReview(examId);
  const [onlyMissed, setOnlyMissed] = useState(false);
  const data = r.data;

  const questions = useMemo(
    () =>
      data?.state === "open" ? reviewQuestions(data.questions, data.paper) : [],
    [data],
  );

  if (r.loading) return <RouteFallback />;

  const back = (
    <Link
      to="/dashboard/list/exams"
      className="text-sm text-sky-700 hover:underline dark:text-sky-300"
    >
      ← Back to exams
    </Link>
  );
  const shell = (children: React.ReactNode) => (
    <div className="m-2 flex max-w-3xl flex-1 flex-col gap-4 rounded-md bg-white p-4 sm:m-4 sm:p-5 dark:bg-gray-800">
      {back}
      {children}
    </div>
  );

  if (r.error || !data) {
    return shell(
      <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {r.error ?? "Your paper could not be loaded."}
      </p>,
    );
  }
  if (data.state === "shut") {
    return shell(
      <p role="status" className="text-sm text-gray-700 dark:text-gray-200">
        {data.message}
      </p>,
    );
  }

  const title = data.exam.title || data.exam.subjectName || "Exam";
  const subtitle = [data.exam.subjectName, data.exam.className]
    .filter(Boolean)
    .join(" · ");
  const heading = (
    <div>
      <h1 className="text-xl font-semibold">Review: {title}</h1>
      {subtitle && (
        <p className="text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
      )}
    </div>
  );
  if (data.state === "later") {
    return shell(
      <>
        {heading}
        <p role="status" className="text-sm text-gray-700 dark:text-gray-200">
          {data.soon
            ? "Your paper will be ready to review in a moment."
            : `You can review your paper from ${formatExamDateTime(data.opensAtMs)}.`}
        </p>
      </>,
    );
  }

  const score = scoreView(data.grade);
  const notes = reviewNotes({
    autoGrade: data.exam.autoGrade,
    grade: data.grade,
    hasPaper: data.paper !== null,
    partialMarks: data.paper?.partialMarks === true,
  });
  const shown = onlyMissed ? questions.filter(needsAnotherLook) : questions;
  const imageOf = new Map(data.questions.map((q) => [q.id, q.image]));

  return shell(
    <>
      {heading}
      {score && <ExamScoreBox score={score} />}
      {notes.length > 0 && (
        <ul
          role="status"
          className="flex flex-col gap-1 rounded-md bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-900/20 dark:text-sky-100"
        >
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {data.paper && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-700 dark:text-gray-200">
            {paperSummaryText(paperCounts(data.paper.results, data.questions))}
          </p>
          <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-0">
            <input
              type="checkbox"
              checked={onlyMissed}
              onChange={(e) => setOnlyMissed(e.target.checked)}
            />
            Show only incorrect and not answered
          </label>
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {onlyMissed
            ? "No incorrect or unanswered questions."
            : "This exam has no questions to show."}
        </p>
      ) : (
        shown.map((q) => {
          const image = imageOf.get(q.id);
          return (
            <ReviewQuestion
              key={q.id}
              view={q}
              image={image}
              pictureSrc={
                image ? data.pictures.get(reviewPictureKey(image)) : undefined
              }
            />
          );
        })
      )}
    </>,
  );
};

export default ExamReviewPage;
