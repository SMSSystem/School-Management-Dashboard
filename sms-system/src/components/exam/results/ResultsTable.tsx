import Table from "@/components/Table";
import { integrityCellText } from "@/lib/examActivityReport";
import type { ResultRow, ResultStatus } from "@/lib/examResultsRows";
import { excusedState } from "@/lib/examExcusedFields";

const CHIP: Record<ResultStatus, string> = {
  "Not started": "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
  "In progress": "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200",
  Submitted: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  Expired: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  Graded: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  "Re-grade needed": "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-200",
  Released: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200",
};

const COLUMNS = [
  { header: "Student", accessor: "name" },
  { header: "Status", accessor: "status" },
  { header: "Score", accessor: "score" },
  { header: "Integrity", accessor: "integrity", className: "hidden lg:table-cell" },
  { header: "Extra time", accessor: "extra", className: "hidden lg:table-cell" },
  { header: "Graded by", accessor: "gradedBy", className: "hidden lg:table-cell" },
  { header: "Actions", accessor: "actions" },
];

const scoreText = (r: ResultRow) => (r.score === null ? "—" : `${r.score} / ${r.maxScore}${r.percent !== null ? ` (${r.percent}%)` : ""}`);
const gradedByText = (r: ResultRow) => (r.method ? `${r.gradedByName}${r.method === "manual" ? " (by hand)" : ""}` : "—");

// What the Integrity cell says: the figures of the activity log (when the exam page was left), or the old tab count for a
// score made before the log, or a dash. "Review" is a reason to look, never a finding.
function integrityText(r: ResultRow): string {
  if (r.integrity) return integrityCellText(r.integrity);
  return r.tabSwitches === null ? "—" : `${r.tabSwitches} (no timeline)`;
}

const REVIEW_TITLE = "More leaves or time away than usual for an exam of this length. A reason to look, not a finding.";

const BTN = "rounded-md px-2 py-1 text-xs font-medium text-sky-700 ring-1 ring-sky-300 hover:bg-sky-50 dark:text-sky-300 dark:ring-sky-700 dark:hover:bg-sky-900/20";
// On a student's card the buttons are 44 px high, for a finger.
const BTN_TOUCH = `${BTN} min-h-11 px-3`;

const EXCUSED_CHIP = "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-200";

/** Excused marks, for an exam in the Exams column (EXAMS_IN_GRADEBOOK_SPEC.md EG16); absent for any other exam. */
export type ExcusedProps = {
  ids: ReadonlySet<string>;
  /** Mark excused is offered (the exam has closed, the term isn't completed, and this person runs the exam). */
  canMark: boolean;
  /** Remove excused is offered (the term isn't completed, and this person runs the exam). */
  canRemove: boolean;
  onChange: (row: ResultRow, excused: boolean) => void;
};

// The students of the class and where each stands (EXAMS_FEATURE_SPEC.md §4.7). The buttons are shown only to someone who
// can change the exam; a spectator sees the table and nothing to press. A table from the large width up, cards below it.
export default function ResultsTable({
  rows,
  loading,
  canChange,
  finalized,
  onScore,
  onExtraTime,
  onRegrade,
  onTimeline,
  paperHref,
  onPaper,
  excused,
}: {
  rows: readonly ResultRow[];
  loading: boolean;
  canChange: boolean;
  finalized: boolean;
  onScore: (row: ResultRow) => void;
  onExtraTime: (row: ResultRow) => void;
  onRegrade: (row: ResultRow) => void;
  onTimeline: (row: ResultRow) => void;
  /** Where a row's paper is, or null when it has none to show (EXAM_PAPER_REVIEW_SPEC.md §8.1). Shown to a spectator too. */
  paperHref?: (row: ResultRow) => string | null;
  /** Opens a paper inside the app; a plain click only, so a new tab still works from the link. */
  onPaper?: (row: ResultRow) => void;
  excused?: ExcusedProps;
}) {
  const stateOf = (r: ResultRow) => (excused ? excusedState(r, excused.ids) : null);
  const integrity = (r: ResultRow, btn: string) => (
    <div className="flex flex-wrap items-center gap-1">
      <span>{integrityText(r)}</span>
      {r.integrity?.review && (
        <span title={REVIEW_TITLE} className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          Review
        </span>
      )}
      {r.integrity && (r.integrity.timeline.length > 0 || r.integrity.leaves > 0) && (
        <button type="button" className={btn} onClick={() => onTimeline(r)} aria-label={`When ${r.name} left the exam page`}>
          Timeline
        </button>
      )}
    </div>
  );

  // A link, not a button: it goes to a page, and a spectator, who has nothing to press, may read the paper.
  const paperLink = (r: ResultRow, btn: string) => {
    const href = paperHref?.(r);
    if (!href) return null;
    return (
      <a
        href={href}
        className={`${btn} inline-flex items-center`}
        aria-label={`View paper of ${r.name}`}
        onClick={(e) => {
          if (!onPaper || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          onPaper(r);
        }}
      >
        View paper
      </a>
    );
  };

  const excusedButton = (r: ResultRow, btn: string) => {
    const state = stateOf(r);
    if (!excused || !state || !(state === "excused" ? excused.canRemove : excused.canMark)) return null;
    return (
      <button type="button" className={btn} onClick={() => excused.onChange(r, state !== "excused")} aria-label={`${state === "excused" ? "Remove the excuse of" : "Mark excused"} ${r.name}`}>
        {state === "excused" ? "Remove excused" : "Mark excused"}
      </button>
    );
  };

  const buttons = (r: ResultRow, btn: string) => (
    <div className="flex flex-wrap gap-1">
      {paperLink(r, btn)}
      {excusedButton(r, btn)}
      {canChange && stateOf(r) !== "excused" && (
      <>
        <button type="button" className={btn} onClick={() => onScore(r)} aria-label={`${r.hasGrade ? "Change the score of" : "Enter a score for"} ${r.name}`}>
          {r.hasGrade ? "Change score" : "Enter score"}
        </button>
        {!finalized && r.status !== "Submitted" && r.status !== "Expired" && !r.hasGrade && (
          <button type="button" className={btn} onClick={() => onExtraTime(r)} aria-label={`Give ${r.name} extra time`}>
            Extra time
          </button>
        )}
        {!finalized && r.hasGrade && r.fromAttempt && (
          <button type="button" className={btn} onClick={() => onRegrade(r)} aria-label={`Re-grade ${r.name}`}>
            Re-grade
          </button>
        )}
      </>
      )}
    </div>
  );

  const chip = (r: ResultRow) =>
    stateOf(r) === "excused" ? (
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${EXCUSED_CHIP}`}>Excused</span>
    ) : (
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${CHIP[r.status]}`}>{r.status}</span>
    );

  return (
    <Table
      columns={COLUMNS}
      data={[...rows]}
      loading={loading}
      renderRow={(r: ResultRow) => (
        <tr key={r.studentId} className="border-b border-gray-200 text-sm even:bg-slate-50 dark:border-gray-700 dark:even:bg-gray-800/60">
          <td className="p-4 font-medium">{r.name}</td>
          <td>{chip(r)}</td>
          <td>{scoreText(r)}</td>
          <td className="hidden lg:table-cell">{integrity(r, BTN)}</td>
          <td className="hidden lg:table-cell">{r.extraMinutes > 0 ? `${r.extraMinutes} min` : "—"}</td>
          <td className="hidden lg:table-cell">{gradedByText(r)}</td>
          <td>{buttons(r, BTN)}</td>
        </tr>
      )}
      renderCard={(r: ResultRow) => (
        <li key={r.studentId} className="flex flex-col gap-2 rounded-md p-3 ring-1 ring-gray-200 dark:ring-gray-700">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{r.name}</span>
            {chip(r)}
          </div>
          <p className="text-sm">{scoreText(r)}</p>
          <div className="text-xs text-gray-500 dark:text-gray-400">Integrity: {integrity(r, BTN_TOUCH)}</div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {r.extraMinutes > 0 ? `Extra time: ${r.extraMinutes} min` : ""}
            {r.method ? `${r.extraMinutes > 0 ? " · " : ""}Graded by ${gradedByText(r)}` : ""}
          </p>
          {buttons(r, BTN_TOUCH)}
        </li>
      )}
    />
  );
}
