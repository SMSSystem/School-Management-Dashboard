import DialogShell from "@/components/DialogShell";
import { DIALOG_PRIMARY_STYLE } from "@/components/dialogStyles";
import { PRIMARY_BUTTON_CLS, SECONDARY_BUTTON_CLS } from "@/components/exam/builder/builderStyles";

// "Submit your exam?" (EXAMS_FEATURE_SPEC.md §4.5): says how many questions are unanswered and flagged before the
// attempt is ended. It's the shared dialog's alert (components/DialogShell.tsx): above everything, even an
// unsupervised exam's fullscreen; role="alertdialog" with the counts as its description; no X. Escape or Go back
// returns to the exam, except while it submits; the focus starts on Go back so Enter cannot submit by accident, and
// goes back to the button that opened it.
export default function SubmitDialog({
  total,
  unanswered,
  flagged,
  submitting,
  error,
  onConfirm,
  onCancel,
}: {
  total: number;
  unanswered: number;
  flagged: number;
  submitting: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <DialogShell
      title="Submit your exam?"
      onClose={onCancel}
      busy={submitting}
      alert
      describedBy="submit-detail"
    >
      <div id="submit-detail" className="flex flex-col gap-1 text-sm text-gray-700 dark:text-gray-300">
        <p>
          You have answered {total - unanswered} of {total} question{total === 1 ? "" : "s"}.
        </p>
        {unanswered > 0 && (
          <p className="font-medium text-amber-700 dark:text-amber-300">
            {unanswered} question{unanswered === 1 ? " is" : "s are"} not answered.
          </p>
        )}
        {flagged > 0 && (
          <p className="font-medium text-amber-700 dark:text-amber-300">
            {flagged} question{flagged === 1 ? " is" : "s are"} flagged for review.
          </p>
        )}
        <p>After you submit you cannot change your answers.</p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          data-autofocus=""
          onClick={onCancel}
          disabled={submitting}
          className={SECONDARY_BUTTON_CLS}
        >
          Go back
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={submitting}
          className={PRIMARY_BUTTON_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          {submitting ? "Submitting…" : "Submit exam"}
        </button>
      </div>
    </DialogShell>
  );
}
