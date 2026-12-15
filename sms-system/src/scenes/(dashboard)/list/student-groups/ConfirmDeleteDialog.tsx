import { useState } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_DANGER_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";

// Delete a group set (GROUP_WORK_SPEC.md 7.1). Until PR W2, no assignment can use a set, so nothing refuses the delete.
export default function ConfirmDeleteDialog({
  setName,
  groups,
  onDelete,
  onClose,
}: {
  setName: string;
  groups: number;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "That didn't delete. Try again.",
      );
      setBusy(false);
    }
  };
  return (
    <DialogShell title="Delete group set?" onClose={onClose} busy={busy} alert>
      <p className={DIALOG_TEXT_CLS}>
        &ldquo;{setName}&rdquo; and its{" "}
        {groups === 1 ? "1 group" : `${groups} groups`} will be deleted. The
        students stay in the class. This can&rsquo;t be undone.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className={DIALOG_SECONDARY_CLS}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className={DIALOG_DANGER_CLS}
        >
          {busy ? "Deleting…" : "Delete set"}
        </button>
      </div>
    </DialogShell>
  );
}
