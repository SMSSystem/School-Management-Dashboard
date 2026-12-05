import { useId, useState } from "react";
import DialogShell from "@/components/DialogShell";
import {
  DIALOG_ACTIONS_CLS,
  DIALOG_PRIMARY_CLS,
  DIALOG_PRIMARY_STYLE,
  DIALOG_SECONDARY_CLS,
  DIALOG_TEXT_CLS,
} from "@/components/dialogStyles";
import { getRoleLabel } from "@/types/people";
import { VERIFIED_METHODS, type VerifiedMethod } from "@/lib/passwordRequests";
import type { MatchedAccount, RequestRow } from "@/hooks/usePasswordRequests";

// The approval (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.3): the administrator confirms they
// checked who asked, and how. The heads-up email from the school arrives in PR C2.

export default function ApproveRequestDialog({
  row,
  account,
  busy,
  error,
  onCancel,
  onApprove,
}: {
  row: RequestRow;
  account: MatchedAccount;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onApprove: (method: VerifiedMethod) => void;
}) {
  const [checked, setChecked] = useState(false);
  const [method, setMethod] = useState<VerifiedMethod | "">("");
  const textId = useId();
  const ready = checked && method !== "" && !busy;

  return (
    <DialogShell
      title={`Approve password change for ${account.name}?`}
      onClose={onCancel}
      busy={busy}
      describedBy={textId}
    >
      <p className={DIALOG_TEXT_CLS}>
        {account.name} · {getRoleLabel(account.role)}
        {account.department ? ` · ${account.department}` : ""}
      </p>
      <p id={textId} className={DIALOG_TEXT_CLS}>
        Firebase will email a one-time link to{" "}
        <span className="break-all font-medium">{row.email}</span>. The person
        chooses their own password. Their current password keeps working until
        then.
      </p>

      <label className="flex min-h-11 items-center gap-3 text-[0.875em] font-medium text-gray-800 dark:text-gray-100">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="h-5 w-5 shrink-0"
        />
        I have checked that this request comes from the account holder.
      </label>

      <fieldset className="space-y-1">
        <legend className="text-[0.875em] font-medium text-gray-800 dark:text-gray-100">
          How did you check?
        </legend>
        <div className="flex flex-wrap gap-x-5">
          {VERIFIED_METHODS.map((m) => (
            <label
              key={m.value}
              className="flex min-h-11 items-center gap-2 text-[0.875em] text-gray-700 dark:text-gray-200"
            >
              <input
                type="radio"
                name="verified-method"
                value={m.value}
                checked={method === m.value}
                onChange={() => setMethod(m.value)}
                className="h-5 w-5"
              />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>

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
          onClick={() => method && onApprove(method)}
          disabled={!ready}
          className={DIALOG_PRIMARY_CLS}
          style={DIALOG_PRIMARY_STYLE}
        >
          {busy ? "Approving…" : "Approve and send link"}
        </button>
      </div>
    </DialogShell>
  );
}
