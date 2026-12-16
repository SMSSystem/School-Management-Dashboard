import DialogShell from "@/components/DialogShell";
import ExamGradebookFields from "@/components/forms/exam/ExamGradebookFields";
import {
  PRIMARY_BUTTON_CLS,
  SECONDARY_BUTTON_CLS,
} from "@/components/exam/builder/builderStyles";
import {
  useExamGradebookChange,
  type ChangeableExam,
} from "@/hooks/useExamGradebookChange";

// The results screen's Put in Gradebook / Change Gradebook choice button and its dialog
// (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG5, 3.2, PR EG-C1): the exam form's four choices, then what
// will happen, before saving. Shown only to those who run a published online exam; disabled while it is open and once the
// term is completed.
export default function ExamGradebookChange(p: {
  exam: ChangeableExam;
  grades: readonly {
    studentId: string;
    score: number;
    maxScore: number;
    resultSynced?: boolean;
  }[];
  canManage: boolean;
  phase: string;
  run: (work: () => Promise<string>) => Promise<string | null>;
}) {
  const c = useExamGradebookChange(p);
  if (!c.shown) return null;
  return (
    <>
      <button
        type="button"
        onClick={c.start}
        disabled={c.disabledReason !== null}
        title={c.disabledReason ?? undefined}
        className={SECONDARY_BUTTON_CLS}
      >
        {c.label}
      </button>
      {c.disabledReason && <span className="sr-only">{c.disabledReason}</span>}
      {c.open && (
        <DialogShell title={c.label} onClose={c.close} busy={c.busy}>
          <ExamGradebookFields {...c.fieldsProps} />
          {/* The section shows its own problem; anything else that holds Save back is said here. */}
          {c.blocker && c.blocker !== c.fieldsProps.problem && (
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {c.blocker}
            </p>
          )}
          {!c.blocker && (
            <div
              role="status"
              className="rounded-md bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-900/20 dark:text-sky-100"
            >
              {c.summary.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {c.error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {c.error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={c.close}
              disabled={c.busy}
              className={SECONDARY_BUTTON_CLS}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void c.save()}
              disabled={c.busy || c.blocker !== null}
              title={c.blocker ?? undefined}
              className={PRIMARY_BUTTON_CLS}
              style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
            >
              {c.busy ? "Saving…" : "Save"}
            </button>
          </div>
        </DialogShell>
      )}
    </>
  );
}
