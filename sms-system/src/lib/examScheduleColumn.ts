import { ownColumnIdFor } from "./examGradebookChoice";

// A schedule-only exam in the Gradebook (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG6, EG10, PR EG-C2a).
// It has no scores in the app, so its column holds marks typed in the Gradebook: an ordinary column (editable cells,
// out-of and Delete), marked with the exam (`examId`, so no other exam or assignment picks it, EG14) and
// `scheduledExam` (so the Gradebook keeps it editable and labels it "Scheduled exam"). Its own column is made when the
// exam is saved, out of what the teacher enters. Pure, so each rule is unit-tested.

/** The highest out-of the form accepts for a schedule-only exam's own column. */
export const SCHEDULE_MAX_OUT_OF = 1000;

/** The fields that mark a column as a schedule-only exam's. */
export const scheduledColumnMark = (examId: string) => ({
  examId,
  scheduledExam: true as const,
});

/** A problem with the out-of the teacher entered, or null. */
export function outOfProblem(outOf: string): string | null {
  const n = Number(outOf);
  if (
    outOf.trim() === "" ||
    !Number.isInteger(n) ||
    n < 1 ||
    n > SCHEDULE_MAX_OUT_OF
  )
    return `The out-of must be a whole number from 1 to ${SCHEDULE_MAX_OUT_OF}.`;
  return null;
}

/** The own column's label: the exam's title, or "{Subject} exam, {date}" when it has none (3.1). */
export function scheduleColumnLabel(
  title: string | undefined,
  subjectName: string | undefined,
  date: string | undefined,
): string {
  const named = (title ?? "").trim();
  if (named) return named.slice(0, 100);
  const subject = (subjectName ?? "").trim() || "Scheduled";
  return (date ? `${subject} exam, ${date}` : `${subject} exam`).slice(0, 100);
}

/**
 * The own column to make when a schedule-only exam is saved with Its own column (EG6): after the other columns, out
 * of the teacher's out-of, with the weight the form asked for (EG3).
 */
export function scheduleOwnColumn(
  exam: {
    id: string;
    institutionId: string;
    subjectId: string;
    title?: string;
    subjectName?: string;
    date?: string;
  },
  columns: readonly { order?: number }[],
  actorUid: string,
  outOf: number,
  weight: number,
): { columnId: string; create: Record<string, unknown> } {
  const order = columns.reduce((top, c) => Math.max(top, c.order ?? 0), 0) + 1;
  return {
    columnId: ownColumnIdFor(exam.id),
    create: {
      label: scheduleColumnLabel(exam.title, exam.subjectName, exam.date),
      assessmentType: "exam",
      maxScore: outOf,
      columnWeight: weight,
      order,
      ...(exam.date ? { date: exam.date } : {}),
      institutionId: exam.institutionId,
      subjectId: exam.subjectId,
      createdBy: actorUid,
      ...scheduledColumnMark(exam.id),
    },
  };
}

/**
 * Whether ticking Online exam takes a saved schedule-only exam out of its column (owner, 2026-12-16): an online exam's
 * scores would land among typed marks, so the choice goes back to Not in the Gradebook and is made again.
 */
export const resetsForOnline = (
  saved: { online?: boolean; gradebookMode?: string } | null | undefined,
  online: boolean,
): boolean =>
  online &&
  !!saved &&
  saved.online !== true &&
  (saved.gradebookMode === "column" || saved.gradebookMode === "own_column");
