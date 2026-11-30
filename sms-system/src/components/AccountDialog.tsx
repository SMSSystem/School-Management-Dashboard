import type { ReactNode } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_SECONDARY_CLS,
} from "@/components/dialogStyles";

// The confirm dialog of the three account buttons (Deactivate / Reactivate, Clear sign-in session, Delete). Each is a
// consequential choice, so it's the shared dialog's alert (components/DialogShell.tsx): role="alertdialog", above
// everything, no X; Cancel or Escape backs out, except while `busy` (the change is being saved). The body goes in
// `children`; AccountDialogActions closes it with the error line and the Cancel / confirm buttons.
export function AccountDialog({
  title,
  onClose,
  busy = false,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <DialogShell title={title} onClose={onClose} busy={busy} alert>
      {children}
    </DialogShell>
  );
}

// The error line (when there is one) and the button row: Cancel, then the page's own confirm button (`children`).
export function AccountDialogActions({
  error,
  onCancel,
  cancelDisabled,
  children,
}: {
  error: string | null;
  onCancel: () => void;
  cancelDisabled?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="text-[0.875em] text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      )}
      <div className={DIALOG_ACTIONS_CLS}>
        <button
          type="button"
          className={DIALOG_SECONDARY_CLS}
          disabled={cancelDisabled}
          onClick={onCancel}
        >
          Cancel
        </button>
        {children}
      </div>
    </>
  );
}
