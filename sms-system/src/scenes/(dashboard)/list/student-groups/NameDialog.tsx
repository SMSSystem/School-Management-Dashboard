import { useId, useState, type FormEvent } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";

// One name field in a dialog: New set, Rename set and Rename group on the Student Groups page (GROUP_WORK_SPEC.md 7.1
// and 7.2). DialogShell gives focus back to the button that opened it when it closes.
export default function NameDialog({
  title,
  label,
  initial = "",
  max,
  saveLabel = "Save",
  validate,
  onSave,
  onClose,
}: {
  title: string;
  label: string;
  initial?: string;
  max: number;
  saveLabel?: string;
  /** A problem with the name as typed (shown at once, and Save waits), or null when it will do. */
  validate?: (name: string) => string | null;
  /** Resolves when saved; a thrown error's message is shown in the dialog. */
  onSave: (name: string) => Promise<void> | void;
  onClose: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trimmed = name.trim();
  const problem = trimmed && validate ? validate(trimmed) : null;
  const shown = error || problem || "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed) return setError("Enter a name.");
    if (problem) return;
    setBusy(true);
    setError("");
    try {
      await onSave(trimmed);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "That didn't save. Try again.",
      );
      setBusy(false);
    }
  };

  return (
    <DialogShell title={title} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label
          htmlFor={id}
          className="text-sm font-medium text-gray-700 dark:text-gray-200"
        >
          {label}
        </label>
        <input
          id={id}
          data-autofocus
          value={name}
          maxLength={max}
          onChange={(e) => setName(e.target.value)}
          aria-describedby={`${id}-help${shown ? ` ${id}-error` : ""}`}
          aria-invalid={shown ? true : undefined}
          className="min-h-11 rounded-md px-3 text-sm ring-[1.5px] ring-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-gray-900 dark:text-gray-100 dark:ring-gray-600"
        />
        <p
          id={`${id}-help`}
          className="text-xs text-gray-600 dark:text-gray-300"
        >
          Up to {max} characters ({max - name.length} left).
        </p>
        {shown && (
          <p
            id={`${id}-error`}
            role="alert"
            className="text-sm text-red-700 dark:text-red-300"
          >
            {shown}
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
            type="submit"
            disabled={busy || !trimmed || !!problem}
            className={DIALOG_PRIMARY_CLS}
            style={DIALOG_PRIMARY_STYLE}
          >
            {busy ? "Saving…" : saveLabel}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}
