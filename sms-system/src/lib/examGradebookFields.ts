import { rescaleScore } from "./gradebookRescale";

// An online exam's score written into a Gradebook column (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 4.4, 5):
// the score is rescaled to the column's out-of and rounded to one decimal place (EG21), and the entry carries the
// column, its weight and `source: 'gradebook'`, so the Gradebook shows it and the report card counts it.

/** The column an exam's scores go to, as the sync needs it. */
export type ExamGradebookColumn = {
  id: string;
  maxScore: number;
  columnWeight: number;
};

/** Rounds to one decimal place (EG21), the precision the Exams average uses too (EG8). */
export const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The score fields of a `results` entry: the exam's own score and out-of with no column, or the column's out-of, the
 * rescaled score and the Gradebook fields with one. The same fields are written when the entry is made and when a
 * re-grade or override updates it, so an update never puts the exam's raw out-of back into a column.
 */
export function examScoreFields(
  score: number,
  maxScore: number,
  column: ExamGradebookColumn | null | undefined,
): Record<string, unknown> {
  if (!column) return { score, maxScore };
  const scaled =
    column.maxScore === maxScore
      ? score
      : round1(rescaleScore(score, maxScore, column.maxScore));
  return {
    score: Math.min(scaled, column.maxScore),
    maxScore: column.maxScore,
    gradebookColumnId: column.id,
    columnWeight: column.columnWeight,
    // The Gradebook's own results carry both weights, and its weight change updates both.
    weight: column.columnWeight,
    source: "gradebook",
  };
}
