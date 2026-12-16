import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { actorName, staffFallback } from "@/lib/auditLog";
import {
  choiceFrom,
  choiceProblem,
  needsFirstGradebookWarning,
  type GradebookChoice,
} from "@/lib/examGradebookChoice";
import {
  changeBlocker,
  moveSummary,
  movedNotice,
  sameAsSaved,
} from "@/lib/examGradebookMove";
import {
  changeExamGradebook,
  type MovedExam,
} from "@/lib/examGradebookMoveRun";
import { useExamGradebookOptions } from "./useExamGradebookOptions";
import { useExamTermStatus } from "./useExamTermStatus";

// Put in Gradebook and Change Gradebook choice on a published online exam's results screen
// (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG5, EG11, 3.2, PR EG-C1). For those who run the exam, until
// its term is completed (one read, shared with Excused marks). Opening the dialog reads what the exam form's Gradebook
// section reads; saving moves the released scores (examGradebookMoveRun.ts) through the screen's `run`, which reloads
// it and shows how many moved. Locked while the exam is open, so no submission is copied under the old choice.

/** The exam as the results screen has it. */
export type ChangeableExam = MovedExam & {
  online?: boolean;
  status?: string;
};

export function useExamGradebookChange(p: {
  exam: ChangeableExam;
  grades: readonly {
    studentId: string;
    score: number;
    maxScore: number;
    resultSynced?: boolean;
  }[];
  canManage: boolean;
  phase: string;
  /** The results screen's step runner: null when it worked, otherwise the message. */
  run: (work: () => Promise<string>) => Promise<string | null>;
}) {
  const { exam } = p;
  const { user, role, displayName, institutionId } = useAuth();
  const shown =
    exam.online === true && (exam.status ?? "draft") !== "draft" && p.canManage;
  const term = useExamTermStatus(institutionId, exam.termId, shown);
  const termDone = term.data === "completed";
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<GradebookChoice>(() => choiceFrom(exam));
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = exam.gradebookMode ?? "none";
  const options = useExamGradebookOptions({
    institutionId,
    classId: exam.classId,
    subjectId: exam.subjectId,
    termId: exam.termId,
    examId: exam.id,
    keepColumnId: current === "column" ? exam.gradebookColumnId : undefined,
    enabled: shown && open,
  });

  const unchanged = sameAsSaved(exam, choice);
  const settled = open && !options.loading;
  const firstGradebookResult =
    settled &&
    !unchanged &&
    !options.error &&
    needsFirstGradebookWarning(
      choice.mode,
      options.hasGradebookResults ? [1] : [],
    );
  const problem = settled ? choiceProblem(choice, options.pickable) : null;
  const blocker = changeBlocker({
    unchanged,
    mode: choice.mode,
    loading: options.loading,
    error: options.error,
    problem,
    unacknowledged: firstGradebookResult && !acknowledged,
  });

  const labelOf = (id?: string) =>
    options.pickable.find((c) => c.id === id)?.label;
  const summary = moveSummary({
    from: exam.gradebookMode,
    fromLabel: labelOf(exam.gradebookColumnId),
    to: choice.mode,
    toLabel: labelOf(choice.columnId),
    released: p.grades.filter((g) => g.resultSynced).length,
  });

  const start = () => {
    setChoice(choiceFrom(exam));
    setAcknowledged(false);
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    if (!user || !institutionId || blocker || busy) return;
    setBusy(true);
    setError(null);
    const failed = await p.run(async () =>
      movedNotice(
        await changeExamGradebook({
          institutionId,
          exam,
          choice,
          grades: p.grades,
          actor: {
            uid: user.uid,
            name: actorName(displayName, user.email, staffFallback(role)),
          },
        }),
        choice.mode,
        labelOf(choice.columnId),
      ),
    );
    setBusy(false);
    if (failed) setError(failed);
    else setOpen(false);
  };

  return {
    shown,
    label: current === "none" ? "Put in Gradebook" : "Change Gradebook choice",
    disabledReason: termDone
      ? "The term is completed, so the Gradebook choice can't change."
      : p.phase === "open"
        ? "The exam is still open. Change its Gradebook choice once it closes."
        : null,
    open,
    start,
    close: () => setOpen(false),
    save,
    busy,
    error,
    blocker,
    summary,
    fieldsProps: {
      online: true,
      published: true,
      choice,
      onChange: setChoice,
      pickable: options.pickable,
      examsColumn: options.examsColumn,
      loading: options.loading,
      error: options.error,
      ready: options.ready,
      readOnly: false,
      totalPoints: Number(exam.totalPoints ?? 0),
      subjectName: exam.subjectName ?? "",
      className: exam.className ?? "",
      firstGradebookResult,
      acknowledged,
      onAcknowledge: setAcknowledged,
      problem,
    },
  };
}
