import { Link, useLocation, useParams } from "react-router-dom";
import { useExamPaper, type PaperStudent } from "@/hooks/useExamPaper";
import PaperQuestion from "@/components/exam/paper/PaperQuestion";
import ActivityReport from "@/components/exam/results/ActivityReport";
import { SECONDARY_BUTTON_CLS } from "@/components/exam/builder/builderStyles";
import RouteFallback from "@/components/RouteFallback";
import { formatExamDateTime } from "@/lib/examDateTime";
import {
  paperCounts,
  paperMethodText,
  paperNotice,
  paperSummaryText,
  submitReasonText,
} from "@/lib/examPaperLogic";

/** Download PDF (§8.2), with its error under it; nothing for a spectator. */
function PaperPdfButton({
  pdf,
  name,
}: {
  pdf: ReturnType<typeof useExamPaper>["pdf"];
  name: string;
}) {
  if (!pdf.canDownload) return null;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void pdf.download(name)}
        disabled={pdf.busy}
        className={`${SECONDARY_BUTTON_CLS} max-md:min-h-11`}
      >
        {pdf.busy ? "Preparing PDF…" : "Download PDF"}
      </button>
      {pdf.error && (
        <p role="alert" className="max-w-xs text-sm text-red-700 dark:text-red-300">
          {pdf.error}
        </p>
      )}
    </div>
  );
}

// One student's paper for staff (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.1): who, the score and how it was
// made, the summary, each question in the teacher's order with what the student chose, the correct options, the result
// and the points, and the activity report. Read only, so a spectator sees the same. Previous / Next go through the class
// in the results table's order. Download PDF (§8.2) is for staff who manage the exam; a spectator has none.
const ExamPaperPage = () => {
  const { examId, studentId } = useParams();
  const state = useLocation().state as { order?: PaperStudent[] } | null;
  const p = useExamPaper(examId, studentId, state?.order);
  const resultsPath = `/dashboard/list/exams/${examId}/results`;

  if (p.loading) return <RouteFallback />;

  const back = (
    <Link
      to={resultsPath}
      className="text-sm text-sky-700 hover:underline dark:text-sky-300"
    >
      ← Back to results
    </Link>
  );
  if (p.error || !p.data) {
    return (
      <div className="m-4 flex flex-1 flex-col gap-3 rounded-md bg-white p-4 dark:bg-gray-800">
        {back}
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {p.error ?? "This paper could not be found."}
        </p>
      </div>
    );
  }

  const { exam, questions, key, grade, paper, attempt } = p.data;
  const name =
    paper?.studentName ||
    grade?.studentName ||
    attempt?.studentName ||
    p.students.find((s) => s.id === studentId)?.name ||
    "Student";
  const notice = paperNotice({
    hasPaper: !!paper,
    paperKeyRevision: paper?.keyRevision,
    examKeyRevision: exam.keyRevision ?? 1,
    autoGradeKeyRevision:
      grade?.method === "auto" ? grade.keyRevision : undefined,
    finalized: exam.status === "finalized",
    papersKept: exam.papersKept === true,
    hasGrade: !!grade,
    attempt,
  });
  const answers = paper?.answers ?? attempt?.answers;
  const submittedMs = grade?.submittedAtMs ?? attempt?.submittedAtMs ?? null;
  const reason = submitReasonText(grade?.submitReason ?? attempt?.submitReason);
  const pct =
    grade && grade.maxScore > 0
      ? Math.round((grade.score / grade.maxScore) * 100)
      : null;
  const go = (s: PaperStudent | null, label: string) =>
    s ? (
      <Link
        to={`${resultsPath}/${s.id}`}
        state={state}
        className={`${SECONDARY_BUTTON_CLS} max-md:min-h-11`}
        aria-label={`${label}: ${s.name}`}
      >
        {label}
      </Link>
    ) : null;

  return (
    <div className="m-4 flex flex-1 flex-col gap-4 rounded-md bg-white p-4 dark:bg-gray-800">
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">{name}</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {[exam.title || "Untitled exam", exam.className, exam.subjectName]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-sm">
            <span className="font-medium">Score: </span>
            {grade
              ? `${grade.score} / ${grade.maxScore}${pct !== null ? ` (${pct}%)` : ""}`
              : "—"}
            <span className="text-gray-500 dark:text-gray-400">
              {" "}
              · {paperMethodText(grade)}
            </span>
          </p>
          {(submittedMs !== null || reason) && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {submittedMs !== null
                ? `Submitted ${formatExamDateTime(submittedMs)}`
                : "Submitted"}
              {reason ? `, ${reason}` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <PaperPdfButton pdf={p.pdf} name={name} />
          <nav className="flex flex-wrap gap-2" aria-label="Other students">
            {go(p.previous, "Previous student")}
            {go(p.next, "Next student")}
          </nav>
        </div>
      </div>

      {paper && (
        <p className="text-sm font-medium" aria-live="polite">
          {paperSummaryText(paperCounts(paper.results, questions))}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-md bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-900/20 dark:text-sky-100"
        >
          {notice.text}
        </p>
      )}

      {(!notice || notice.showQuestions) && (
        <div className="flex flex-col gap-3">
          {questions.map((q, i) => (
            <PaperQuestion
              key={q.id}
              number={i + 1}
              question={q}
              chosen={
                !notice || notice.showAnswers ? answers?.[q.id] : undefined
              }
              correctIds={key[q.id]}
              scoringMode={exam.scoringMode}
              result={paper?.results[q.id]}
              pictureSrc={q.image ? p.srcOf(q.image) : undefined}
            />
          ))}
        </div>
      )}

      {p.activity && (
        <section
          className="flex flex-col gap-2"
          aria-labelledby="paper-activity"
        >
          <h2 id="paper-activity" className="text-sm font-semibold">
            When the exam page was left
          </h2>
          <ActivityReport summary={p.activity} />
        </section>
      )}
    </div>
  );
};

export default ExamPaperPage;
