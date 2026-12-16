import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { deleteField, type WriteBatch } from "firebase/firestore";
import {
  choiceFrom,
  choiceProblem,
  gradebookFieldsFor,
  needsFirstGradebookWarning,
  type GradebookChoice,
} from "@/lib/examGradebookChoice";
import { outOfProblem, resetsForOnline } from "@/lib/examScheduleColumn";
import {
  queueGradebookLinks,
  type ExamNamesForColumn,
} from "./examGradebookLinks";
import { useExamGradebookOptions } from "@/hooks/useExamGradebookOptions";
import type { ExamGradebookMode } from "@/types/exams";

// The state of the exam form's Gradebook section (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, PR EG-A2)
// and its share of the save: the exam fields, and marking or clearing the columns it uses. Kept out of ExamForm.tsx,
// which is near the 600-line cap. A schedule-only exam (PR EG-C2a, EG6, EG10) chooses here too: no Exams column, and
// its own column is made with the save, out of what the teacher enters.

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
  const [outOf, setOutOf] = useState("100");
  // Drafts only (owner, 2026-12-15): a published exam shows its choice; changing it after scores is EG-C.
  const readOnly =
    !!saved && saved.online === true && (saved.status ?? "draft") !== "draft";
  // Ticking Online exam takes a schedule-only exam out of its column (owner, 2026-12-16): saved first, chosen again.
  const resetForOnline = resetsForOnline(saved, p.online);
  const options = useExamGradebookOptions({
    institutionId: p.institutionId,
    classId: p.classId,
    subjectId: p.subjectId,
    termId: p.termId,
    examId: p.examId || undefined,
    // A schedule-only exam's picked column holds its typed marks: offered again although it isn't empty.
    keepColumnId:
      saved?.gradebookMode === "column" ? saved.gradebookColumnId : undefined,
    enabled: !readOnly && !resetForOnline,
  });

  const key = gradebookIdOf(p.classId, p.subjectId, p.termId);
  useChoiceResets({
    key,
    resetForOnline,
    online: p.online,
    saved,
    setChoice,
    setAcknowledged,
  });

  const moved = !!saved?.classId && savedKey(saved) !== key;
  const schedule = scheduleColumnState(p.online, choice.mode, saved, moved);
  const makesScheduleColumn = schedule.makes && !resetForOnline;
  // What is saved: Not in the Gradebook while a schedule-only exam is being ticked Online.
  const toSave: GradebookChoice = resetForOnline
    ? { ...choice, mode: "none" }
    : choice;
  const active = !readOnly && !resetForOnline && options.ready;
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
    active && !options.loading
      ? (choiceProblem(choice, options.pickable) ??
        (makesScheduleColumn ? outOfProblem(outOf) : null))
      : null;
  const blocker = active
    ? blockerFor({
        mode: choice.mode,
        loading: options.loading,
        error: options.error,
        problem,
        unconfirmed: firstGradebookResult && !acknowledged,
      })
    : null;

  /** The exam fields to save (removed fields become deletes on an update). Nothing when the section can't change. */
  function examFields(
    examId: string,
    isUpdate: boolean,
  ): Record<string, unknown> {
    if (readOnly) return {};
    const { set, remove } = gradebookFieldsFor(toSave, examId, saved);
    return {
      ...set,
      ...(isUpdate
        ? Object.fromEntries(remove.map((k) => [k, deleteField()]))
        : {}),
    };
  }

  /** The column writes of the save (examGradebookLinks.ts); nothing when the section can't change. */
  function queueColumnLinks(
    batch: WriteBatch,
    institutionId: string,
    examId: string,
    names: ExamNamesForColumn,
  ): () => Promise<void> {
    if (readOnly) return async () => {};
    return queueGradebookLinks(batch, {
      institutionId,
      examId,
      saved,
      next: toSave,
      online: p.online,
      key,
      before: moved ? savedKey(saved) : key,
      makeColumn:
        makesScheduleColumn && p.subjectId
          ? {
              subjectId: p.subjectId,
              columns: options.columns,
              outOf: Number(outOf),
              names,
            }
          : null,
    });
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
      readOnly: readOnly || resetForOnline,
      resetForOnline,
      columnMade: schedule.made,
      outOf,
      onOutOfChange: setOutOf,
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

/**
 * A schedule-only exam's own column (EG6): made with the save when the exam first takes it or moves; once made, its
 * out-of and weight are edited in the Gradebook.
 */
function scheduleColumnState(
  online: boolean,
  mode: GradebookChoice["mode"],
  saved: SavedExam | undefined,
  moved: boolean,
): { makes: boolean; made: boolean } {
  if (online || mode !== "own_column") return { makes: false, made: false };
  const makes = saved?.gradebookMode !== "own_column" || moved;
  return { makes, made: !makes };
}

/** Why Save must wait, or null. */
function blockerFor(s: {
  mode: GradebookChoice["mode"];
  loading: boolean;
  error: boolean;
  problem: string | null;
  unconfirmed: boolean;
}): string | null {
  if (s.mode !== "none" && s.loading)
    return "The Gradebook's columns are still loading.";
  if (s.mode !== "none" && s.error)
    return "The Gradebook's columns could not be read. Try again, or choose Not in the Gradebook.";
  if (s.problem) return s.problem;
  return s.unconfirmed
    ? "Tick I understand under the Gradebook warning, or choose Not in the Gradebook."
    : null;
}

/**
 * Puts the choice back when the place or the online box changes: a picked column belongs to one class, subject and
 * term (EG20); ticking Online exam takes a schedule-only exam out of its column, and unticking brings the saved choice
 * back (owner, 2026-12-16); the Exams column is for online exams only (EG10).
 */
function useChoiceResets(p: {
  key: string;
  resetForOnline: boolean;
  online: boolean;
  saved: SavedExam | undefined;
  setChoice: Dispatch<SetStateAction<GradebookChoice>>;
  setAcknowledged: (value: boolean) => void;
}) {
  const { key, resetForOnline, online, setChoice, setAcknowledged } = p;
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setChoice((c) => (c.mode === "column" ? { ...c, columnId: "" } : c));
    setAcknowledged(false);
  }, [key, setChoice, setAcknowledged]);

  const savedChoice = useRef(choiceFrom(p.saved));
  useEffect(() => {
    setChoice(
      resetForOnline
        ? (c) => ({ ...c, mode: "none", columnId: "" })
        : savedChoice.current,
    );
  }, [resetForOnline, setChoice]);

  useEffect(() => {
    if (!online)
      setChoice((c) =>
        c.mode === "exams_average" ? { ...c, mode: "none" } : c,
      );
  }, [online, setChoice]);
}
