import { useId, useState } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_DANGER_CLS,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import {
  OTHER_REASON,
  REJECT_REASONS,
  REJECT_REASON_MAX,
  rejectReasonText,
} from "@/lib/passwordRequests";
import type { RequestRow } from "@/hooks/usePasswordRequests";

// Turning a request down (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.3). Nothing is emailed:
// anyone could have typed the address, so it must never receive the school's mail on a rejection.

const FIELD_CLS =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-[0.875em] dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

export default function RejectRequestDialog({
  row,
  busy,
  error,
  onCancel,
  onReject,
}: {
  row: RequestRow;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onReject: (reason: string) => void;
}) {
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const reasonId = useId();
  const otherId = useId();
  const textId = useId();
  const reason = rejectReasonText(choice, other);

  return (
    <DialogShell
      title="Reject this request?"
      onClose={onCancel}
      busy={busy}
      describedBy={textId}
    >
      <p id={textId} className={DIALOG_TEXT_CLS}>
        The request from{" "}
        <span className="break-all font-medium">{row.email}</span> will be
        closed. Nothing is emailed to this address.
      </p>
      <div>
        <label
          htmlFor={reasonId}
          className="mb-1 block text-[0.875em] font-medium text-gray-800 dark:text-gray-100"
        >
          Reason
        </label>
        <select
          id={reasonId}
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          className={`${FIELD_CLS} min-h-11`}
        >
          <option value="">Choose a reason</option>
          {REJECT_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value={OTHER_REASON}>Other</option>
        </select>
      </div>
      {choice === OTHER_REASON && (
        <div>
          <label
            htmlFor={otherId}
            className="mb-1 block text-[0.875em] font-medium text-gray-800 dark:text-gray-100"
          >
            Other reason
          </label>
          <input
            id={otherId}
            type="text"
            maxLength={REJECT_REASON_MAX}
            value={other}
            onChange={(e) => setOther(e.target.value)}
            className={`${FIELD_CLS} min-h-11`}
          />
        </div>
      )}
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
          onClick={onCancel}
          disabled={busy}
          className={DIALOG_SECONDARY_CLS}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => reason && onReject(reason)}
          disabled={!reason || busy}
          className={DIALOG_DANGER_CLS}
        >
          {busy ? "Rejecting…" : "Reject request"}
        </button>
      </div>
    </DialogShell>
  );
}
