import {
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import { buildAuditEntry } from "./auditLog";
import {
  institutionCollection,
  institutionDoc,
  institutionSubcollection,
  institutionSubdoc,
} from "./paths";
import {
  columnLinkChanges,
  examsColumnAtPublish,
  gradebookFieldsFor,
  ownColumnAtPublish,
  ownColumnIdFor,
  type GradebookChoice,
} from "./examGradebookChoice";
import {
  batchesOf,
  entryUpdates,
  movesExamsAverage,
  ownColumnLeft,
  targetColumn,
  type MoveGrade,
} from "./examGradebookMove";
import { examGradebookDetail } from "./teacherAudit";
import { recomputeExamsAverage } from "./examsAverageSync";
import type { ExamGradebookMode } from "@/types/exams";

// Changing a published online exam's Gradebook choice (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG5, EG11,
// 5.5, PR EG-C1). It reads the gradebook's columns (one query) and the exam's `results` entries (one query); writes the
// entries in batches of up to 400; then, in one last batch, the exam's choice, its columns and an `exam_edit` audit
// entry. The exam is written last, so a run that fails part-way can simply be run again. Afterwards, best-effort: its
// own column is deleted once no score is left in it (one count; EG11), and the Exams averages are worked out again
// when the exam joins or leaves that column. Every query has only equality filters, so none needs an index.

/** The exam as the results screen has it. */
export type MovedExam = {
  id: string;
  title?: string;
  date?: string;
  classId: string;
  className?: string;
  subjectId: string;
  subjectName?: string;
  termId: string;
  departmentId?: string;
  totalPoints?: number;
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
  gradebookWeight?: number;
};

type ColumnRow = {
  id: string;
  label?: string;
  maxScore?: number;
  columnWeight?: number;
  order?: number;
};

/** Moves the exam's scores to the new choice; returns how many entries moved. */
export async function changeExamGradebook(p: {
  institutionId: string;
  exam: MovedExam;
  choice: GradebookChoice;
  grades: readonly MoveGrade[];
  actor: { uid: string; name: string };
}): Promise<number> {
  const { institutionId, exam, choice } = p;
  const gradebookId = `${exam.classId}_${exam.subjectId}_${exam.termId}`;
  const columnRef = (columnId: string) =>
    institutionSubdoc(
      institutionId,
      "gradebooks",
      gradebookId,
      "columns",
      columnId,
    );
  const [columnsSnap, entriesSnap] = await Promise.all([
    getDocs(
      institutionSubcollection(
        institutionId,
        "gradebooks",
        gradebookId,
        "columns",
      ),
    ),
    getDocs(
      query(
        institutionCollection(institutionId, "results"),
        where("examId", "==", exam.id),
      ),
    ),
  ]);
  const columns: ColumnRow[] = columnsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ColumnRow, "id">),
  }));
  const asColumn = (c: ColumnRow) => ({
    id: c.id,
    maxScore: Number(c.maxScore) || 0,
    columnWeight: Number(c.columnWeight) || 0,
  });
  const ownId = ownColumnIdFor(exam.id);
  const ownExisting = columns.find((c) => c.id === ownId);
  const column = targetColumn(
    choice,
    { id: exam.id, totalPoints: exam.totalPoints ?? 0 },
    columns.filter((c) => Number(c.maxScore) > 0).map(asColumn),
    ownExisting && choice.mode === "own_column"
      ? {
          maxScore: Math.max(1, exam.totalPoints ?? 0),
          columnWeight: Number(ownExisting.columnWeight) || 0,
        }
      : null,
  );
  if (choice.mode === "column" && !column)
    throw new Error("The chosen Gradebook column no longer exists.");

  const updates = entryUpdates(
    entriesSnap.docs.map((d) => ({
      id: d.id,
      studentId: String(d.data().studentId ?? ""),
    })),
    p.grades,
    column,
  );
  for (const chunk of batchesOf(updates)) {
    const batch = writeBatch(db);
    for (const u of chunk)
      batch.update(institutionDoc(institutionId, "results", u.id), {
        ...u.set,
        ...Object.fromEntries(u.remove.map((k) => [k, deleteField()])),
      });
    await batch.commit();
  }

  // The exam, its columns and the audit entry, together.
  const saved = {
    gradebookMode: exam.gradebookMode,
    gradebookColumnId: exam.gradebookColumnId,
    gradebookWeight: exam.gradebookWeight,
  };
  const ctx: MoveContext = { ...p, saved, columns, columnRef };
  const final = writeBatch(db);
  queueChoice(final, ctx, updates.length);
  await final.commit();
  await tidyUp(ctx);
  return updates.length;
}

type MoveContext = {
  institutionId: string;
  exam: MovedExam;
  choice: GradebookChoice;
  actor: { uid: string; name: string };
  saved: Pick<
    MovedExam,
    "gradebookMode" | "gradebookColumnId" | "gradebookWeight"
  >;
  columns: readonly ColumnRow[];
  columnRef: (columnId: string) => DocumentReference;
};

/** The exam's choice, the columns it makes, marks or leaves, and the audit entry, in the last batch. */
function queueChoice(final: WriteBatch, c: MoveContext, moved: number) {
  const { institutionId, exam, choice, saved } = c;
  const { set, remove } = gradebookFieldsFor(choice, exam.id, saved);
  final.update(institutionDoc(institutionId, "exams", exam.id), {
    ...set,
    ...Object.fromEntries(remove.map((k) => [k, deleteField()])),
  });
  const forColumn = {
    id: exam.id,
    institutionId,
    subjectId: exam.subjectId,
    title: exam.title ?? "",
    date: exam.date,
    totalPoints: exam.totalPoints ?? 0,
    gradebookMode: choice.mode,
    gradebookWeight: Number(choice.weight) || 0,
  };
  const made =
    ownColumnAtPublish(forColumn, c.columns, c.actor.uid) ??
    examsColumnAtPublish(forColumn, c.columns, c.actor.uid);
  if (made?.create) final.set(c.columnRef(made.columnId), made.create);
  else if (made?.update) final.update(c.columnRef(made.columnId), made.update);
  queueColumnMarks(final, c);
  final.set(
    doc(institutionCollection(institutionId, "audit_log")),
    buildAuditEntry({
      institutionId,
      eventType: "exam_edit",
      detail: examGradebookDetail({
        title: exam.title ?? "",
        className: exam.className,
        subjectName: exam.subjectName,
        from: exam.gradebookMode ?? "none",
        to: choice.mode,
        moved,
      }),
      targetUid: exam.id,
      targetName: exam.title ?? "",
      performedBy: c.actor.uid,
      performedByName: c.actor.name,
    }),
  );
}

/**
 * The picked columns it marks or leaves. A column deleted since is skipped, or the batch would fail; its own column keeps
 * its mark until the tidy-up, since the rule lets the exam's staff delete it only while it is marked (EG11).
 */
function queueColumnMarks(final: WriteBatch, c: MoveContext) {
  const { exam, choice, saved } = c;
  const left = ownColumnLeft(saved, exam.id, choice);
  for (const change of columnLinkChanges(saved, choice, exam.id)) {
    if (!c.columns.some((col) => col.id === change.columnId)) continue;
    if (change.action === "clear" && change.columnId === left) continue;
    if (change.action === "mark")
      final.update(c.columnRef(change.columnId), { examId: exam.id });
    else if (change.action === "clear")
      final.update(c.columnRef(change.columnId), { examId: deleteField() });
  }
}

/**
 * After the move, best-effort: its own column, once a count finds no score left in it, is deleted (EG11), or else
 * loses its mark and stays as an ordinary column; and the
 * Exams averages are worked out again when the exam joined or left that column.
 */
async function tidyUp(c: MoveContext): Promise<void> {
  const { institutionId, exam, choice } = c;
  const left = ownColumnLeft(c.saved, exam.id, choice);
  if (left && c.columns.some((col) => col.id === left)) {
    await getCountFromServer(
      query(
        institutionCollection(institutionId, "results"),
        where("classId", "==", exam.classId),
        where("subjectId", "==", exam.subjectId),
        where("termId", "==", exam.termId),
        where("gradebookColumnId", "==", left),
      ),
    )
      .then((snap) =>
        snap.data().count === 0
          ? deleteDoc(c.columnRef(left))
          : updateDoc(c.columnRef(left), { examId: deleteField() }),
      )
      .catch((err) => console.warn("Own column not deleted", err));
  }
  if (movesExamsAverage(exam.gradebookMode, choice.mode))
    await recomputeExamsAverage({
      institutionId,
      classId: exam.classId,
      className: exam.className,
      subjectId: exam.subjectId,
      termId: exam.termId,
      departmentId: exam.departmentId,
      actor: c.actor,
    }).catch((err) => console.warn("Exams average not updated", err));
}
