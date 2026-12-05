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
import { useChangeEmailSettings } from "@/hooks/useChangeEmails";
import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import { changeEmailBlockReason } from "@/lib/passwordChange/eligibility";

// The approval (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 5.3): the administrator confirms they
// checked who asked, and how. The heads-up from the school (D14) is ticked by default whenever it can be sent; it goes
// only after Firebase accepted the link request, so it never promises a link that failed.

export default function ApproveRequestDialog({
  row,
  account,
  institutionName,
  busy,
  error,
  onCancel,
  onApprove,
}: {
  row: RequestRow;
  account: MatchedAccount;
  institutionName: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  /** `headsUp` is the change template's settings when the heads-up should go, else null. */
  onApprove: (
    method: VerifiedMethod,
    headsUp: InstitutionEmailSettings | null,
  ) => void;
}) {
  const emailSetup = useChangeEmailSettings(row.institutionId, true);
  const portalName = emailSetup.settings?.portalName ?? institutionName;
  const [checked, setChecked] = useState(false);
  const [method, setMethod] = useState<VerifiedMethod | "">("");
  const [now] = useState(() => Date.now());
  const headsUpBlock =
    emailSetup.reason ??
    changeEmailBlockReason(
      "heads_up",
      {
        status: account.status,
        emailedAtMs: account.changeEmailedAtMs,
        count: account.changeEmailCount,
      },
      now,
    );
  const [headsUp, setHeadsUp] = useState(true);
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

      <div>
        <label className="flex min-h-11 items-center gap-3 text-[0.875em] text-gray-800 dark:text-gray-100">
          <input
            type="checkbox"
            checked={headsUp && !headsUpBlock}
            disabled={!!headsUpBlock}
            onChange={(e) => setHeadsUp(e.target.checked)}
            className="h-5 w-5 shrink-0 disabled:opacity-50"
          />
          Also send a heads-up from {portalName} (uses 1 of this month&apos;s
          emails)
        </label>
        {headsUpBlock && (
          <p className="ml-8 text-[0.875em] text-gray-500 dark:text-gray-400">
            {headsUpBlock}
          </p>
        )}
      </div>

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
          onClick={() =>
            method &&
            onApprove(
              method,
              headsUp && !headsUpBlock ? emailSetup.settings : null,
            )
          }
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
