import { useState } from "react";
import {
  PRIMARY_BUTTON_CLS,
  SECONDARY_BUTTON_CLS,
} from "@/components/exam/builder/builderStyles";
import DialogShell from "@/components/DialogShell";

// Marking a student excused from an exam in the Exams column, or removing the mark
// (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG16, PR EG-B2). The reason is optional; the app shows it to staff
// only, but the rules let the student and a linked parent read their own mark, so the hint says so.
export default function ExcusedDialog({
  studentName,
  excused,
  busy,
  error,
  onSave,
  onClose,
}: {
  studentName: string;
  /** The student is excused now, so the dialog removes the mark. */
  excused: boolean;
  busy: boolean;
  error: string | null;
  onSave: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const title = excused
    ? `Remove the excuse of ${studentName}?`
    : `Excuse ${studentName}?`;

  return (
    <DialogShell title={title} onClose={onClose} busy={busy}>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        {excused
          ? "This exam will count in their Exams average again. Once the exam is finalized, a missed exam counts as 0."
          : "This exam won't count in their Exams average. Their scores and the exam's figures don't change."}
      </p>
      {!excused && (
        <div className="flex flex-col gap-1">
          <label
            htmlFor="excused-reason"
            className="text-xs text-gray-500 dark:text-gray-300"
          >
            Reason (optional)
          </label>
          <input
            id="excused-reason"
            type="text"
            maxLength={200}
            aria-describedby="excused-reason-hint"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="ring-[1.5px] ring-gray-300 p-2 rounded-md text-sm w-full dark:ring-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
          <p
            id="excused-reason-hint"
            className="text-xs text-gray-500 dark:text-gray-300"
          >
            The student and their parents may be able to see it. Don't include
            health details.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className={SECONDARY_BUTTON_CLS}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave(reason)}
          disabled={busy}
          className={PRIMARY_BUTTON_CLS}
          style={{ backgroundColor: "var(--brand-button-bg, #0284c7)" }}
        >
          {busy ? "Saving…" : excused ? "Remove excused" : "Mark excused"}
        </button>
      </div>
    </DialogShell>
  );
}
