import type { ExamGradebookMode } from "@/types/exams";
import {
  examScoreFields,
  type ExamGradebookColumn,
} from "./examGradebookFields";
import { ownColumnIdFor, type GradebookChoice } from "./examGradebookChoice";

// Changing a published online exam's Gradebook choice on its results screen (docs/miscellaneous-specs/
// EXAMS_IN_GRADEBOOK_SPEC.md EG5, EG11, 3.2, 5.5, PR EG-C1). Pure: what each of the exam's `results` entries becomes,
// the column its scores go to, and the summary shown before saving. examGradebookMoveRun.ts reads and writes.

/** The Gradebook fields an exam's entry loses when its scores leave a column. */
const GRADEBOOK_RESULT_FIELDS = [
  "gradebookColumnId",
  "columnWeight",
  "weight",
  "source",
] as const;

/** At most this many entries per batch (5.5), under Firestore's 500. */
const MOVE_BATCH_SIZE = 400;

/** An exam's `results` entry, as the move reads it. */
export type MoveEntry = { id: string; studentId: string };

/** The student's grade: the exam's own score and out-of, before any rescale. */
export type MoveGrade = {
  studentId: string;
  score: number;
  maxScore: number;
  resultSynced?: boolean;
};

export type EntryUpdate = {
  id: string;
  set: Record<string, unknown>;
  remove: string[];
};

/**
 * The column the exam's scores go to after the change: a picked column as the form read it, its own column (out of its
 * total points, with the weight given), or null for none and the Exams column, whose exams keep plain results (4.4).
 */
export function targetColumn(
  choice: GradebookChoice,
  exam: { id: string; totalPoints: number },
  pickable: readonly ExamGradebookColumn[],
  ownColumn?: { maxScore: number; columnWeight: number } | null,
): ExamGradebookColumn | null {
  if (choice.mode === "column")
    return pickable.find((c) => c.id === choice.columnId) ?? null;
  if (choice.mode === "own_column")
    return {
      id: ownColumnIdFor(exam.id),
      maxScore: ownColumn?.maxScore ?? Math.max(1, exam.totalPoints),
      columnWeight: ownColumn?.columnWeight ?? (Number(choice.weight) || 0),
    };
  return null;
}

/**
 * What each entry becomes (5.5): in a column, the rescaled score and the Gradebook fields, as the sync writes them; out
 * of one, the exam's own score and out-of, without the Gradebook fields. Taken from the student's grade, so a score
 * rescaled into one column is never rescaled again into the next. An entry with no grade, or whose grade changed and is
 * not yet copied to the results (`resultSynced`), is left alone, so the move publishes nothing early.
 */
export function entryUpdates(
  entries: readonly MoveEntry[],
  grades: readonly MoveGrade[],
  column: ExamGradebookColumn | null,
): EntryUpdate[] {
  const byStudent = new Map(grades.map((g) => [g.studentId, g]));
  return entries.flatMap((e) => {
    const g = byStudent.get(e.studentId);
    if (
      !g ||
      g.resultSynced !== true ||
      typeof g.score !== "number" ||
      !(g.maxScore > 0)
    )
      return [];
    return [
      {
        id: e.id,
        set: examScoreFields(g.score, g.maxScore, column),
        remove: column ? [] : [...GRADEBOOK_RESULT_FIELDS],
      },
    ];
  });
}

/** Splits the updates into batches of at most `size`. */
export function batchesOf<T>(
  items: readonly T[],
  size = MOVE_BATCH_SIZE,
): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** Whether the change touches the Exams column, so its averages are worked out again (5.5). */
export const movesExamsAverage = (
  from: ExamGradebookMode | undefined,
  to: ExamGradebookMode,
): boolean => (from === "exams_average") !== (to === "exams_average");

/** Whether the choice is the one the exam holds: nothing to save. */
export function sameAsSaved(
  saved: { gradebookMode?: ExamGradebookMode; gradebookColumnId?: string },
  choice: GradebookChoice,
): boolean {
  const mode = saved.gradebookMode ?? "none";
  if (mode !== choice.mode) return false;
  return mode !== "column" || saved.gradebookColumnId === choice.columnId;
}

/** How a choice reads in a sentence. */
function choiceName(
  mode: ExamGradebookMode | undefined,
  columnLabel?: string,
): string {
  if (mode === "column") return columnLabel ? `“${columnLabel}”` : "a column";
  if (mode === "own_column") return "its own column";
  if (mode === "exams_average") return "the Exams column";
  return "plain exam results";
}

/** The results screen's notice after saving: how many released scores moved, and where. */
export function movedNotice(
  moved: number,
  to: ExamGradebookMode,
  toLabel?: string,
): string {
  const where = choiceName(to, toLabel);
  return moved === 0
    ? `Saved. Released scores will go to ${where}.`
    : `Moved ${moved} released score${moved === 1 ? "" : "s"} to ${where}.`;
}

/**
 * The summary before saving (3.2): how many scores move and where, what happens to its own column, and whether the
 * Exams averages are worked out again.
 */
export function moveSummary(p: {
  from: ExamGradebookMode | undefined;
  fromLabel?: string;
  to: ExamGradebookMode;
  toLabel?: string;
  released: number;
}): string[] {
  const from = choiceName(p.from, p.fromLabel);
  const to = choiceName(p.to, p.toLabel);
  const lines = [
    p.released === 0
      ? `No scores have been released yet. They will go to ${to} when they are.`
      : `${p.released} released score${p.released === 1 ? "" : "s"} move${p.released === 1 ? "s" : ""} from ${from} to ${to}.`,
  ];
  if (p.from === "own_column")
    lines.push(
      "Its own column is deleted, as long as no other scores are in it.",
    );
  if (p.from === "column")
    lines.push(`${from} stays in the Gradebook as an ordinary column.`);
  if (movesExamsAverage(p.from, p.to))
    lines.push("The Exams column's averages are worked out again.");
  return lines;
}

/** The id the scores leave, when they leave a column: for the own column's delete check (EG11). */
export const ownColumnLeft = (
  saved: { gradebookMode?: ExamGradebookMode },
  examId: string,
  choice: GradebookChoice,
): string | null =>
  saved.gradebookMode === "own_column" && choice.mode !== "own_column"
    ? ownColumnIdFor(examId)
    : null;

/** Why the dialog's Save must wait, or null when it may save. */
export function changeBlocker(p: {
  unchanged: boolean;
  mode: ExamGradebookMode;
  loading: boolean;
  error: boolean;
  problem: string | null;
  unacknowledged: boolean;
}): string | null {
  if (p.unchanged) return "Choose a different place for the scores.";
  if (p.mode !== "none" && p.loading)
    return "The Gradebook's columns are still loading.";
  if (p.mode !== "none" && p.error)
    return "The Gradebook's columns could not be read. Try again.";
  if (p.problem) return p.problem;
  return p.unacknowledged
    ? "Tick I understand under the Gradebook warning."
    : null;
}
