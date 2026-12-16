import { useEffect, useRef, useState } from "react";
import {
  deleteDoc,
  deleteField,
  updateDoc,
  type WriteBatch,
} from "firebase/firestore";
import { institutionSubdoc } from "@/lib/paths";
import {
  choiceFrom,
  choiceProblem,
  columnLinkChanges,
  gradebookFieldsFor,
  needsFirstGradebookWarning,
  type GradebookChoice,
} from "@/lib/examGradebookChoice";
import { useExamGradebookOptions } from "@/hooks/useExamGradebookOptions";
import type { ExamGradebookMode } from "@/types/exams";

// The state of the exam form's Gradebook section (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, PR EG-A2)
// and its share of the save: the exam fields, and marking or clearing the columns it uses. Kept out of ExamForm.tsx,
// which is near the 600-line cap.

type SavedExam = {
  status?: string;
  online?: boolean;
  classId?: string;
  subjectId?: string;
  termId?: string;
  gradebookMode?: ExamGradebookMode;
  gradebookColumnId?: string;
  gradebookWeight?: number;
  totalPoints?: number;
};

const sameChoice = (a: GradebookChoice, b: GradebookChoice) =>
  a.mode === b.mode && (a.mode !== "column" || a.columnId === b.columnId);

const savedKey = (saved: SavedExam | undefined) =>
  saved ? `${saved.classId}_${saved.subjectId}_${saved.termId}` : "";

const gradebookIdOf = (classId: string, subjectId: string, termId: string) =>
  `${classId}_${subjectId}_${termId}`;

export function useExamGradebookSection(p: {
  institutionId: string | null | undefined;
  online: boolean;
  termId: string;
  subjectId: string;
  classId: string;
  saved: SavedExam | undefined;
  /** The saved exam's id; empty for a new one. */
  examId: string;
  subject: { name?: string } | undefined;
  classes: readonly { id: string; name?: string }[];
}) {
  const { saved } = p;
  const [choice, setChoice] = useState<GradebookChoice>(() =>
    choiceFrom(saved),
  );
  const [acknowledged, setAcknowledged] = useState(false);
  // Drafts only (owner, 2026-12-15): a published exam shows its choice; changing it after scores is EG-C.
  const readOnly =
    !!saved && saved.online === true && (saved.status ?? "draft") !== "draft";
  const options = useExamGradebookOptions({
    institutionId: p.institutionId,
    classId: p.classId,
    subjectId: p.subjectId,
    termId: p.termId,
    examId: p.examId || undefined,
    enabled: p.online && !readOnly,
  });

  // A picked column belongs to one class, subject and term: choosing another clears it (EG20).
  const key = gradebookIdOf(p.classId, p.subjectId, p.termId);
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setChoice((c) => (c.mode === "column" ? { ...c, columnId: "" } : c));
    setAcknowledged(false);
  }, [key]);

  const active = p.online && !readOnly && options.ready;
  // The teacher confirmed the warning when this choice was saved: ask again only when it changes.
  const saidBefore =
    sameChoice(choiceFrom(saved), choice) &&
    saved?.gradebookMode !== undefined &&
    key === savedKey(saved);
  const firstGradebookResult =
    active &&
    !saidBefore &&
    !options.loading &&
    !options.error &&
    needsFirstGradebookWarning(
      choice.mode,
      options.hasGradebookResults ? [1] : [],
    );
  const problem =
    active && !options.loading ? choiceProblem(choice, options.pickable) : null;
  /** Why Save must wait, or null. */
  const blocker = !active
    ? null
    : options.loading && choice.mode !== "none"
      ? "The Gradebook's columns are still loading."
      : options.error && choice.mode !== "none"
        ? "The Gradebook's columns could not be read. Try again, or choose Not in the Gradebook."
        : (problem ??
          (firstGradebookResult && !acknowledged
            ? "Tick I understand under the Gradebook warning, or choose Not in the Gradebook."
            : null));

  /** The exam fields to save (removed fields become deletes on an update). Nothing when the section can't change. */
  function examFields(
    examId: string,
    isUpdate: boolean,
  ): Record<string, unknown> {
    if (!p.online || readOnly) return {};
    const { set, remove } = gradebookFieldsFor(choice, examId, saved);
    return {
      ...set,
      ...(isUpdate
        ? Object.fromEntries(remove.map((k) => [k, deleteField()]))
        : {}),
    };
  }

  /**
   * Queues marking a newly picked column, and clearing a picked column the exam left, in the exam's batch; returns
   * what to try after it (the exam's own column left behind: deleted, or else unmarked, best-effort, EG11).
   */
  function queueColumnLinks(
    batch: WriteBatch,
    institutionId: string,
    examId: string,
  ): () => Promise<void> {
    if (!p.online || readOnly) return async () => {};
    const before = saved?.classId
      ? gradebookIdOf(saved.classId, saved.subjectId ?? "", saved.termId ?? "")
      : key;
    const col = (gradebookId: string, columnId: string) =>
      institutionSubdoc(
        institutionId,
        "gradebooks",
        gradebookId,
        "columns",
        columnId,
      );
    // Marking a picked column goes in the exam's batch (the form just read it). Columns the exam left are tidied after
    // it, best-effort, so one deleted meanwhile never blocks the save.
    const later: (() => Promise<unknown>)[] = [];
    for (const change of columnLinkChanges(
      saved,
      choice,
      examId,
      before !== key,
    )) {
      const ref = col(change.action === "mark" ? key : before, change.columnId);
      if (change.action === "mark") batch.update(ref, { examId });
      else if (change.action === "delete")
        later.push(() => deleteDoc(ref).catch(() => undefined));
      else
        later.push(() =>
          updateDoc(ref, { examId: deleteField() }).catch(() => undefined),
        );
    }
    return async () => {
      for (const run of later) await run();
    };
  }

  return {
    sectionProps: {
      choice,
      onChange: setChoice,
      pickable: options.pickable,
      examsColumn: options.examsColumn,
      loading: options.loading,
      error: options.error,
      ready: options.ready || readOnly,
      readOnly,
      firstGradebookResult,
      acknowledged,
      onAcknowledge: setAcknowledged,
      problem,
      online: p.online,
      totalPoints: Number(saved?.totalPoints ?? 0),
      subjectName: p.subject?.name ?? "",
      className: p.classes.find((c) => c.id === p.classId)?.name ?? "",
    },
    blocker,
    examFields,
    queueColumnLinks,
  };
}
