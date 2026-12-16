import {
  deleteDoc,
  deleteField,
  getCountFromServer,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type WriteBatch,
} from "firebase/firestore";
import { institutionCollection, institutionSubdoc } from "@/lib/paths";
import {
  columnLinkChanges,
  type GradebookChoice,
} from "@/lib/examGradebookChoice";
import {
  scheduledColumnMark,
  scheduleOwnColumn,
} from "@/lib/examScheduleColumn";
import type { ExamGradebookMode } from "@/types/exams";

// The column writes of the exam form's save (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, 3.2; PRs
// EG-A2 and EG-C2a): marking a picked column and making a schedule-only exam's own column in the exam's batch, then,
// best-effort, tidying the columns the exam left. Kept out of useExamGradebookSection.ts, which holds the form state.

/** The saved exam, as the column writes need it. */
export type SavedForLinks = {
  classId?: string;
  subjectId?: string;
  termId?: string;
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
  gradebookWeight?: number;
};

/** What the save needs to make a schedule-only exam's own column. */
export type ExamNamesForColumn = {
  title?: string;
  subjectName?: string;
  date?: string;
  actorUid: string;
};

/** Takes a column the exam left back to an ordinary one. */
const UNMARK = { examId: deleteField(), scheduledExam: deleteField() };

const columnRef = (institutionId: string, gradebookId: string, id: string) =>
  institutionSubdoc(institutionId, "gradebooks", gradebookId, "columns", id);

/**
 * Queues marking a newly picked column, and making a schedule-only exam's own column (`makeColumn`), in the exam's
 * batch; returns what to try after it: a picked column the exam left is unmarked, and its own column left behind is
 * deleted once a count finds no score in it, or else unmarked and kept as an ordinary column (EG11), best-effort.
 */
export function queueGradebookLinks(
  batch: WriteBatch,
  c: {
    institutionId: string;
    examId: string;
    saved: SavedForLinks | undefined;
    next: GradebookChoice;
    online: boolean;
    /** The gradebook the exam is in now, and the one it was saved in (another when it moved). */
    key: string;
    before: string;
    makeColumn: {
      subjectId: string;
      columns: readonly { order?: number }[];
      outOf: number;
      names: ExamNamesForColumn;
    } | null;
  },
): () => Promise<void> {
  const { institutionId, examId } = c;
  const changes = columnLinkChanges(
    c.saved,
    c.next,
    examId,
    c.before !== c.key,
  );
  const deleted = new Set(
    changes.filter((x) => x.action === "delete").map((x) => x.columnId),
  );
  const later: (() => Promise<unknown>)[] = [];
  for (const change of changes) {
    const left = columnRef(institutionId, c.before, change.columnId);
    if (change.action === "mark")
      batch.update(
        columnRef(institutionId, c.key, change.columnId),
        c.online ? { examId } : scheduledColumnMark(examId),
      );
    else if (change.action === "delete")
      later.push(() => tidyOwnColumn(institutionId, c.saved ?? {}, left));
    // The own column keeps its mark until the tidy-up: the rules let the exam's staff delete it only while marked.
    else if (!deleted.has(change.columnId))
      later.push(() => updateDoc(left, UNMARK).catch(() => undefined));
  }
  if (c.makeColumn) {
    const m = c.makeColumn;
    const plan = scheduleOwnColumn(
      { id: examId, institutionId, subjectId: m.subjectId, ...m.names },
      m.columns,
      m.names.actorUid,
      m.outOf,
      Number(c.next.weight),
    );
    batch.set(columnRef(institutionId, c.key, plan.columnId), {
      ...plan.create,
      createdAt: serverTimestamp(),
    });
  }
  return async () => {
    for (const run of later) await run();
  };
}

/**
 * An own column the exam left (EG11): deleted once a count finds no score in it, else unmarked and kept as an
 * ordinary column (a schedule-only exam's typed marks stay). Best-effort: a failure leaves the column as it was.
 */
async function tidyOwnColumn(
  institutionId: string,
  saved: SavedForLinks,
  ref: ReturnType<typeof institutionSubdoc>,
): Promise<void> {
  await getCountFromServer(
    query(
      institutionCollection(institutionId, "results"),
      where("classId", "==", saved.classId ?? ""),
      where("subjectId", "==", saved.subjectId ?? ""),
      where("termId", "==", saved.termId ?? ""),
      where("gradebookColumnId", "==", ref.id),
    ),
  )
    .then((snap) =>
      snap.data().count === 0 ? deleteDoc(ref) : updateDoc(ref, UNMARK),
    )
    .catch(() => undefined);
}
