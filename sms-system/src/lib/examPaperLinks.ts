import type { ResultRow } from "./examResultsRows";

/**
 * The results table's View paper links (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.1): a student has a paper to
 * open once they have started (before grading it shows the attempt), except on an exam finalized before papers were
 * kept. Previous / Next on the paper follow the table's order, which is passed on as `paperOrder`.
 */
export function paperLinks(
  exam: { id: string; status?: string; papersKept?: boolean },
  rows: readonly Pick<ResultRow, "studentId" | "name" | "status">[],
): {
  paperHref: (row: Pick<ResultRow, "studentId" | "status">) => string | null;
  paperOrder: { id: string; name: string }[];
} {
  const shown = exam.status !== "finalized" || exam.papersKept === true;
  const paperHref = (row: Pick<ResultRow, "studentId" | "status">) =>
    shown && row.status !== "Not started"
      ? `/dashboard/list/exams/${exam.id}/results/${row.studentId}`
      : null;
  return {
    paperHref,
    paperOrder: rows
      .filter((row) => paperHref(row) !== null)
      .map((row) => ({ id: row.studentId, name: row.name })),
  };
}
