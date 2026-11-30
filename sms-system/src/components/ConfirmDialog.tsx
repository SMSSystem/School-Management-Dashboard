import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_DANGER_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";

// A question in a dialog instead of the browser's own pop-up: what is about to happen, a Cancel button that has the focus
// (so Enter cannot confirm by accident), and a confirm button, red when the action destroys something. Escape and the X
// cancel. The frame (focus kept inside, given back on close) is DialogShell.
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "neutral",
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "neutral" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <DialogShell title={title} onClose={onCancel} busy={busy}>
      <p className={DIALOG_TEXT_CLS}>{message}</p>
      <div className={DIALOG_ACTIONS_CLS}>
        <button type="button" onClick={onCancel} disabled={busy} className={DIALOG_SECONDARY_CLS}>
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={tone === "danger" ? DIALOG_DANGER_CLS : DIALOG_PRIMARY_CLS}
          style={tone === "danger" ? undefined : { backgroundColor: "var(--brand-button-bg, #0284c7)" }}
        >
          {confirmLabel}
        </button>
      </div>
    </DialogShell>
  );
}
