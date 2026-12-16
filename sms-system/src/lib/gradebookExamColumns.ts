// The Gradebook's exam columns (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG4, EG15, EG19): a column an
// online exam's scores go to. Its cells are read-only (the score changes on the exam, by override or re-grade), it has
// no Delete (deleting a column deletes its results, which the exam would never write again), and its out-of is locked
// (the sync rescales into it). Pure, so the rules of what is an exam column are unit-tested.

type ColumnLike = {
  id: string;
  examId?: string;
  examsAverage?: true;
  scheduledExam?: true;
};
type ResultLike = { id: string; gradebookColumnId?: string; examId?: string };
type DirtyScores = Record<string, Record<string, number | "">>;

/** The id prefix of a student's Exams average entry (EG8, 4.4). */
const EXAMS_AVERAGE_PREFIX = "examsavg_";

/** Whether a result came from an online exam: an exam's own entry, or an Exams average. */
export const isExamResult = (r: ResultLike): boolean =>
  !!r.examId || r.id.startsWith(EXAMS_AVERAGE_PREFIX);

/**
 * The exam columns of a gradebook, column id → the exam it links to ('' for the Exams column, which links to none).
 * A column is an exam column when it says so (`examId`, `examsAverage`) or when an exam's scores are already in it.
 * A schedule-only exam's column (`scheduledExam`) isn't: its marks are typed in the Gradebook (EG6, PR EG-C2a).
 */
export function examColumnsOf(
  columns: readonly ColumnLike[],
  results: readonly ResultLike[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const col of columns) {
    if (col.scheduledExam) continue;
    if (col.examId) out[col.id] = col.examId;
    else if (col.examsAverage) out[col.id] = "";
  }
  for (const r of results) {
    if (!r.gradebookColumnId || !isExamResult(r) || r.gradebookColumnId in out)
      continue;
    out[r.gradebookColumnId] = r.examId ?? "";
  }
  return out;
}

/** The unsaved scores without any in an exam column, so a typed exam cell can never be saved. */
export function withoutExamCells(
  dirty: DirtyScores,
  examColumns: Record<string, string>,
): DirtyScores {
  const out: DirtyScores = {};
  for (const [studentId, byColumn] of Object.entries(dirty)) {
    const kept = Object.fromEntries(
      Object.entries(byColumn).filter(([colId]) => !(colId in examColumns)),
    );
    if (Object.keys(kept).length > 0) out[studentId] = kept;
  }
  return out;
}

/** The link from an exam column's heading to its exam's results, or null for the Exams column. */
export const examResultsPath = (examId: string): string | null =>
  examId ? `/dashboard/list/exams/${examId}/results` : null;

/**
 * Whether a column may be deleted by someone who is not an administrator (EG12, EG15): a deleted exam's column may,
 * once it holds none of the exam's scores, since only an administrator deletes an exam's entries in the results.
 */
export const teacherMayDeleteExamColumn = (
  columnId: string,
  results: readonly ResultLike[],
): boolean =>
  !results.some((r) => r.gradebookColumnId === columnId && isExamResult(r));

/**
 * Whether an assignment may be graded into a column (EXAMS_IN_GRADEBOOK_SPEC.md EG14): never an exam's column, or two
 * scores per student would land in it; `keep` is the column the assignment already uses, which stays on its list.
 */
export const assignmentMayUseColumn = (
  col: { id: string; examId?: string; examsAverage?: true },
  keep?: string,
): boolean => col.id === keep || (!col.examId && !col.examsAverage);
