import type { ExamGradebookMode } from "@/types/exams";

// Choosing where an online exam's scores go in the Gradebook, on the exam form (docs/miscellaneous-specs/
// EXAMS_IN_GRADEBOOK_SPEC.md 3.1, PRs EG-A2 and EG-B1): which columns may be picked, when to warn that the subject's
// report card will switch to the Gradebook, the exam fields to write, the columns to mark or clear, and the column made
// at publish (the exam's own, or the Exams column). Pure, so each rule is unit-tested; the form and the publish step do the reading and writing.

/** The choices the form offers: every mode (the Exams column came with EG-B1). */
export type FormGradebookMode = ExamGradebookMode;

/** What the form's Gradebook section holds. */
export type GradebookChoice = {
  mode: FormGradebookMode;
  columnId: string;
  weight: string;
};

/** What the exam holds now (the saved exam, or nothing for a new one). */
type SavedChoice = {
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
  gradebookWeight?: number;
};

type ColumnLike = {
  id: string;
  examId?: string;
  examsAverage?: true;
  examDeleted?: true;
};

/** The id of an exam's own column (EG18): fixed, so publishing twice never makes two. */
export const ownColumnIdFor = (examId: string) => `exam_${examId}`;

/** The id of a gradebook's Exams column (EG18): one per class, subject and term. */
export const EXAMS_COLUMN_ID = "exams_average";

/** Whether a choice comes with a weight: the column it makes needs one (EG3). */
const takesWeight = (mode: FormGradebookMode) =>
  mode === "own_column" || mode === "exams_average";

/** The choice the form starts with: what the exam holds, or Not in the Gradebook. */
export function choiceFrom(
  saved: SavedChoice | null | undefined,
): GradebookChoice {
  const mode = saved?.gradebookMode;
  if (mode === "column" || mode === "own_column" || mode === "exams_average") {
    return {
      mode,
      columnId: mode === "column" ? (saved?.gradebookColumnId ?? "") : "",
      weight: String(saved?.gradebookWeight ?? 0),
    };
  }
  return { mode: "none", columnId: "", weight: "0" };
}

/**
 * The columns an exam may be put in (EG14): none that another exam uses (or used, before it was deleted), not the Exams
 * column, and none in `taken`: a column holding scores, or one an assignment is graded into.
 */
export function emptyColumnsOf<C extends ColumnLike>(
  columns: readonly C[],
  taken: ReadonlySet<string>,
  examId?: string,
): C[] {
  return columns.filter(
    (c) =>
      !c.examsAverage &&
      !c.examDeleted &&
      (!c.examId || c.examId === examId) &&
      !taken.has(c.id),
  );
}

/**
 * Whether the choice gives the class's subject its first Gradebook result (EG13), so the form warns that the report
 * card will then count only Gradebook columns.
 */
export const needsFirstGradebookWarning = (
  mode: FormGradebookMode,
  gradebookResults: readonly unknown[],
): boolean => mode !== "none" && gradebookResults.length === 0;

/** A problem with the choice, or null when it can be saved. */
export function choiceProblem(
  choice: GradebookChoice,
  pickable: readonly { id: string }[],
): string | null {
  if (
    choice.mode === "column" &&
    !pickable.some((c) => c.id === choice.columnId)
  )
    return "Choose an empty Gradebook column.";
  if (takesWeight(choice.mode)) {
    const w = Number(choice.weight);
    if (choice.weight.trim() === "" || !Number.isInteger(w) || w < 0 || w > 100)
      return "The weight must be a whole number from 0 to 100.";
  }
  return null;
}

/**
 * The exam fields to write. Nothing for an exam that never had a choice and still has none, so it is saved exactly as
 * before; `remove` lists the fields to delete when the exam leaves the Gradebook or a field no longer applies.
 */
export function gradebookFieldsFor(
  choice: GradebookChoice,
  examId: string,
  saved: SavedChoice | null | undefined,
): { set: Record<string, unknown>; remove: string[] } {
  const had = saved?.gradebookMode !== undefined;
  if (choice.mode === "none") {
    return had
      ? {
          set: { gradebookMode: "none" },
          remove: ["gradebookColumnId", "gradebookWeight"],
        }
      : { set: {}, remove: [] };
  }
  if (choice.mode === "column") {
    return {
      set: { gradebookMode: "column", gradebookColumnId: choice.columnId },
      remove: saved?.gradebookWeight !== undefined ? ["gradebookWeight"] : [],
    };
  }
  return {
    set: {
      gradebookMode: choice.mode,
      gradebookColumnId:
        choice.mode === "own_column" ? ownColumnIdFor(examId) : EXAMS_COLUMN_ID,
      gradebookWeight: Number(choice.weight),
    },
    remove: [],
  };
}

/** One write to a column of the exam's gradebook, alongside the exam's save. */
export type ColumnLinkChange = {
  columnId: string;
  action: "mark" | "clear" | "delete";
};

/**
 * The column writes a save needs: mark a newly picked column with the exam, clear a picked column the exam left, and
 * delete the exam's own column when the exam leaves it (EG11; the save tries it after the batch, as only its maker or
 * an admin may delete a column, and clears its mark first so a column left behind is an ordinary empty one).
 * `moved` is true when the exam now has another class, subject or term: its old column is in another gradebook.
 */
export function columnLinkChanges(
  saved: SavedChoice | null | undefined,
  next: GradebookChoice,
  examId: string,
  moved = false,
): ColumnLinkChange[] {
  const out: ColumnLinkChange[] = [];
  const before =
    saved?.gradebookMode === "column" || saved?.gradebookMode === "own_column"
      ? saved.gradebookColumnId
      : undefined;
  const after =
    next.mode === "column"
      ? next.columnId
      : next.mode === "own_column"
        ? ownColumnIdFor(examId)
        : undefined;
  const left = !!before && (moved || before !== after);
  if (left) {
    out.push({ columnId: before, action: "clear" });
    if (saved?.gradebookMode === "own_column")
      out.push({ columnId: before, action: "delete" });
  }
  if (next.mode === "column" && after && (moved || after !== before))
    out.push({ columnId: after, action: "mark" });
  return out;
}

/** The exam as the publish step needs it. */
export type PublishedExamForColumn = {
  id: string;
  institutionId: string;
  subjectId: string;
  title: string;
  date?: string;
  totalPoints: number;
  gradebookWeight?: number;
};

/**
 * The own column to write when the exam is published (EG20): made out of the exam's total points, after the other
 * columns, with the weight the form saved; or, when it exists (the exam went back to a draft and was published
 * again), only its max score brought up to date. Null when the exam has no own column.
 */
export function ownColumnAtPublish(
  exam: PublishedExamForColumn & { gradebookMode?: ExamGradebookMode },
  columns: readonly { id: string; order?: number }[],
  actorUid: string,
): {
  columnId: string;
  create?: Record<string, unknown>;
  update?: Record<string, unknown>;
} | null {
  if (exam.gradebookMode !== "own_column") return null;
  const columnId = ownColumnIdFor(exam.id);
  const maxScore = Math.max(1, exam.totalPoints);
  if (columns.some((c) => c.id === columnId))
    return { columnId, update: { maxScore } };
  const order = columns.reduce((top, c) => Math.max(top, c.order ?? 0), 0) + 1;
  return {
    columnId,
    create: {
      label: exam.title.trim().slice(0, 100) || "Online exam",
      assessmentType: "exam",
      maxScore,
      columnWeight: exam.gradebookWeight ?? 0,
      order,
      ...(exam.date ? { date: exam.date } : {}),
      institutionId: exam.institutionId,
      subjectId: exam.subjectId,
      createdBy: actorUid,
      examId: exam.id,
    },
  };
}

/**
 * The own column to bring up to date when a published exam's questions are saved before it opens (EG20, PR EG-C2b):
 * its out-of follows the exam's total points, as at publish, and EG19 keeps it from being changed in the Gradebook.
 * Null unless the save may change the questions (`full`) of a published exam in its own column.
 */
export function ownColumnAfterQuestionSave(
  exam: {
    id: string;
    status?: string;
    gradebookMode?: string;
    classId?: string;
    subjectId?: string;
    termId?: string;
  },
  mode: string,
  totalPoints: number,
): { gradebookId: string; columnId: string; maxScore: number } | null {
  if (mode !== "full" || exam.status !== "published") return null;
  if (exam.gradebookMode !== "own_column") return null;
  if (!exam.classId || !exam.subjectId || !exam.termId) return null;
  return {
    gradebookId: `${exam.classId}_${exam.subjectId}_${exam.termId}`,
    columnId: ownColumnIdFor(exam.id),
    maxScore: Math.max(1, totalPoints),
  };
}

/**
 * The Exams column to make when an exam that uses it is published (EG3, EG18): out of 100, after the other columns,
 * with the weight the form saved. Null when the exam doesn't use it, or when the gradebook already has it: another
 * exam made it, and its label and weight are the teacher's to change in the Gradebook.
 */
export function examsColumnAtPublish(
  exam: PublishedExamForColumn & { gradebookMode?: ExamGradebookMode },
  columns: readonly { id: string; order?: number }[],
  actorUid: string,
): {
  columnId: string;
  create?: Record<string, unknown>;
  update?: Record<string, unknown>;
} | null {
  if (exam.gradebookMode !== "exams_average") return null;
  if (columns.some((c) => c.id === EXAMS_COLUMN_ID)) return null;
  const order = columns.reduce((top, c) => Math.max(top, c.order ?? 0), 0) + 1;
  return {
    columnId: EXAMS_COLUMN_ID,
    create: {
      label: "Exams",
      assessmentType: "exam",
      maxScore: 100,
      columnWeight: exam.gradebookWeight ?? 0,
      order,
      institutionId: exam.institutionId,
      subjectId: exam.subjectId,
      createdBy: actorUid,
      examsAverage: true,
    },
  };
}

/** What publishing needs to make the exam's own column, taken from the exam document. */
export type OwnColumnInput = PublishedExamForColumn & {
  gradebookMode?: ExamGradebookMode;
  classId: string;
  termId: string;
};

/** The exam document as the publish step's input for its own column. */
export function publishColumnInput(
  exam: {
    id: string;
    classId: string;
    subjectId: string;
    termId: string;
    title?: string;
    date?: string;
    totalPoints?: number;
    gradebookMode?: ExamGradebookMode;
    gradebookWeight?: number;
  },
  institutionId: string,
): OwnColumnInput {
  return {
    id: exam.id,
    institutionId,
    classId: exam.classId,
    subjectId: exam.subjectId,
    termId: exam.termId,
    title: exam.title ?? "",
    date: exam.date,
    totalPoints: exam.totalPoints ?? 0,
    gradebookMode: exam.gradebookMode,
    gradebookWeight: exam.gradebookWeight,
  };
}

/**
 * What deleting an exam does to the Gradebook column it uses (EG11, EG12): a picked column of a draft holds no exam
 * scores, so it loses its mark and is an ordinary column again; any other (its own column, or a picked column that may
 * hold its scores) is marked "exam deleted", keeping the scores and allowing Delete. A schedule-only exam's column
 * holds typed marks, so it always just loses its mark (EG6, PR EG-C2a). Null when it uses no column.
 */
export function columnAfterExamDelete(exam: {
  online?: boolean;
  classId?: string;
  subjectId?: string;
  termId?: string;
  status?: string;
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
}): { gradebookId: string; columnId: string; unmark: boolean } | null {
  const { gradebookMode: mode, gradebookColumnId: columnId } = exam;
  if ((mode !== "column" && mode !== "own_column") || !columnId) return null;
  if (!exam.classId || !exam.subjectId || !exam.termId) return null;
  return {
    gradebookId: `${exam.classId}_${exam.subjectId}_${exam.termId}`,
    columnId,
    unmark:
      exam.online !== true ||
      (mode === "column" && (exam.status ?? "draft") === "draft"),
  };
}
