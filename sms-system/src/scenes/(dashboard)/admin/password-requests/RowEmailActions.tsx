import { useChangeEmailSettings } from "@/hooks/useChangeEmails";
import {
  adminAccountEmailBlock,
  changeEmailBlockReason,
} from "@/lib/passwordChange/eligibility";
import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import type { MatchedAccount, RequestRow } from "@/hooks/usePasswordRequests";
import type { EmailKind } from "./useRequestDecisions";

// A row's password-change email button (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §5.5 and
// §14.2): "Send heads-up" on a Link sent row that has none yet, "Send notice" on a Changed row. When it can't be sent
// the button is disabled and the reason shown: email not set up, an administrator account (super admin only), the
// account's daily wait or its lifetime cap.

const QUIET_CLS =
  "inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-md px-4 text-sm font-medium ring-1 ring-gray-300 text-gray-700 hover:bg-gray-50 dark:ring-gray-600 dark:text-gray-200 dark:hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50";

const LABELS: Record<EmailKind, string> = {
  heads_up: "Send heads-up",
  notice: "Send notice",
};

export default function RowEmailActions({
  kind,
  row,
  account,
  actorRole,
  first,
  sending,
  now,
  onEmail,
}: {
  kind: EmailKind;
  row: RequestRow;
  account: MatchedAccount | null | undefined;
  /** The signed-in administrator's role: only the super admin emails administrator accounts. */
  actorRole: string | null;
  first: boolean;
  sending: boolean;
  now: number;
  onEmail: (
    kind: EmailKind,
    row: RequestRow,
    account: MatchedAccount,
    settings: InstitutionEmailSettings | null,
  ) => void;
}) {
  const setup = useChangeEmailSettings(row.institutionId, true);
  const block =
    setup.reason ??
    (account
      ? (adminAccountEmailBlock(account.role, actorRole) ??
        changeEmailBlockReason(
          kind,
          {
            status: account.status,
            emailedAtMs: account.changeEmailedAtMs,
            count: account.changeEmailCount,
          },
          now,
        ))
      : "No account with this address.");

  return (
    <div className="flex flex-col items-stretch gap-1 sm:items-end">
      <button
        type="button"
        id={first && kind === "notice" ? "tour-pwreq-notice" : undefined}
        onClick={() => account && onEmail(kind, row, account, setup.settings)}
        disabled={!!block || sending}
        className={QUIET_CLS}
      >
        {sending ? "Sending…" : LABELS[kind]}
      </button>
      {block && !sending && (
        <p className="max-w-xs text-xs text-gray-500 dark:text-gray-400 sm:text-right">
          {block}
        </p>
      )}
    </div>
  );
}
