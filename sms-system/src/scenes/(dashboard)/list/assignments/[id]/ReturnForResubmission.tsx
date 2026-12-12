import { useState } from "react";
import type { Submission } from "@/lib/assignmentDetailLogic";
import { closingDayLabel, returnBlockedReason } from "@/lib/submissionChecks";
import { DIALOG_SECONDARY_CLS } from "@/components/dialogStyles";

// Return for resubmission, in the grade dialog for graded work (SUBMISSION_FILES_SPEC.md S19). It asks once more
// before removing the grade. Off, with the reason beside it, at the attempt cap (S27) or once the assignment has closed
// (S40).
export function ReturnForResubmission({
  submission,
  closeAtMs,
  onReturn,
  disabled,
}: {
  submission: Submission;
  closeAtMs: number | undefined;
  onReturn: () => Promise<void>;
  disabled: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = returnBlockedReason({
    attempts: submission.currentAttemptNumber,
    closeAtMs,
    nowMs: Date.now(),
  });

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onReturn();
    } catch {
      setError("Could not return this work. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t border-gray-200 dark:border-gray-700 pt-3">
      {blocked ? (
        <>
          <button
            type="button"
            className={DIALOG_SECONDARY_CLS}
            disabled
            aria-describedby="return-blocked"
          >
            Return for resubmission
          </button>
          <p
            id="return-blocked"
            className="text-xs text-gray-600 dark:text-gray-300"
          >
            {blocked}
          </p>
        </>
      ) : confirming ? (
        <>
          <p className="text-sm text-gray-700 dark:text-gray-200">
            Return this work? The grade, feedback and rubric scores are removed,
            and the student can resubmit
            {closeAtMs !== undefined
              ? ` until ${closingDayLabel(closeAtMs)}`
              : ""}
            .
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={DIALOG_SECONDARY_CLS}
              onClick={confirm}
              disabled={busy || disabled}
            >
              {busy ? "Returning…" : "Confirm return"}
            </button>
            <button
              type="button"
              className={DIALOG_SECONDARY_CLS}
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Keep the grade
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          className={`${DIALOG_SECONDARY_CLS} self-start`}
          onClick={() => setConfirming(true)}
          disabled={disabled}
        >
          Return for resubmission
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}
