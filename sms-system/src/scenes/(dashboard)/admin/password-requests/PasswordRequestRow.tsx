import { getRoleLabel } from "@/types/people";
import {
  RESEND_COOLDOWN_MS,
  approveBlockReason,
  canResend,
  timeAgo,
} from "@/lib/passwordRequests";
import {
  useMatchedAccount,
  type MatchedAccount,
  type RequestRow,
} from "@/hooks/usePasswordRequests";
import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import RowEmailActions from "./RowEmailActions";
import { rowEmailKind } from "@/lib/passwordChange/eligibility";
import type { EmailKind } from "./useRequestDecisions";

// One request on the Password requests page (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, 14.2).
// Everything a stranger typed (the address and the note) is shown as text, never as HTML. The account is looked up by
// the address, one query per row; without one, only Reject is offered.

export const ACTION_CLS =
  "inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-md px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";
const QUIET_CLS = `${ACTION_CLS} ring-1 ring-gray-300 text-gray-700 hover:bg-gray-50 dark:ring-gray-600 dark:text-gray-200 dark:hover:bg-gray-700`;

type Props = {
  row: RequestRow;
  institutionName: string;
  actorRole: string | null;
  canAct: boolean;
  /** The super admin's all-institutions view lists administrator accounts only (D9). */
  adminAccountsOnly: boolean;
  /** Mock mode passes the account instead of looking it up. */
  demoAccount?: MatchedAccount | null;
  first: boolean;
  /** Resend link is running for this row. */
  resending?: boolean;
  /** Its heads-up or notice is being sent. */
  emailing?: boolean;
  now: number;
  onApprove: (row: RequestRow, account: MatchedAccount) => void;
  onReject: (row: RequestRow, account: MatchedAccount | null) => void;
  onResend: (row: RequestRow) => void;
  onEmail: (
    kind: EmailKind,
    row: RequestRow,
    account: MatchedAccount,
    settings: InstitutionEmailSettings | null,
  ) => void;
};

function AccountLine({
  account,
  loading,
  institutionName,
}: {
  account: MatchedAccount | null | undefined;
  loading: boolean;
  institutionName: string;
}) {
  if (loading)
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Looking up the account…
      </p>
    );
  if (!account)
    return (
      <p className="text-sm text-amber-700 dark:text-amber-300">
        No account with this address in {institutionName}.
      </p>
    );
  return (
    <p className="text-sm text-gray-700 dark:text-gray-200">
      <span className="font-medium">{account.name}</span>
      {" · "}
      {getRoleLabel(account.role)}
      {account.department ? ` · ${account.department}` : ""}
      {account.status === "inactive" && (
        <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-xs dark:bg-gray-700">
          Inactive
        </span>
      )}
    </p>
  );
}

function StatusLine({ row, now }: { row: RequestRow; now: number }) {
  const at = (t?: { toMillis(): number }) =>
    t ? timeAgo(t.toMillis(), now) : "";
  switch (row.status) {
    case "approved":
      return (
        <>
          Link sent {at(row.linkSentAt ?? row.decidedAt)}
          {row.headsUpSentAt ? " · heads-up sent" : ""}
        </>
      );
    case "rejected":
      return (
        <>
          Rejected {at(row.decidedAt)}: {row.rejectedReason}
        </>
      );
    case "changed":
      return <>Password changed {at(row.changedAt)}</>;
    case "notified":
      return <>Notice sent {at(row.notifiedAt)}</>;
    default:
      return null;
  }
}

function WaitingActions({
  row,
  account,
  canApprove,
  loading,
  first,
  onApprove,
  onReject,
}: Pick<Props, "row" | "first" | "onApprove" | "onReject"> & {
  account: MatchedAccount | null | undefined;
  canApprove: boolean;
  loading: boolean;
}) {
  return (
    <div className="mt-3 flex flex-col gap-2 sm:flex-row md:mt-0 md:shrink-0">
      {account && canApprove && (
        <button
          type="button"
          id={first ? "tour-pwreq-approve" : undefined}
          onClick={() => onApprove(row, account)}
          className={`${ACTION_CLS} text-white`}
          style={{ backgroundColor: "var(--brand-button-bg, #027cbb)" }}
        >
          Approve
        </button>
      )}
      <button
        type="button"
        id={first ? "tour-pwreq-reject" : undefined}
        onClick={() => onReject(row, account ?? null)}
        disabled={loading}
        className={QUIET_CLS}
      >
        Reject
      </button>
    </div>
  );
}

function ResendAction({
  row,
  now,
  resending,
  onResend,
}: Pick<Props, "row" | "now" | "resending" | "onResend">) {
  const sentMs = row.linkSentAt?.toMillis();
  const ok = canResend(sentMs, now);
  const minutes = sentMs
    ? Math.max(1, Math.ceil((sentMs + RESEND_COOLDOWN_MS - now) / 60_000))
    : 0;
  return (
    <div className="flex flex-col items-stretch gap-1 sm:items-end">
      <button
        type="button"
        onClick={() => onResend(row)}
        disabled={!ok || resending}
        className={QUIET_CLS}
      >
        {resending ? "Sending…" : "Resend link"}
      </button>
      {!ok && !resending && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          You can resend in {minutes} minute{minutes === 1 ? "" : "s"}.
        </p>
      )}
    </div>
  );
}

function RequestDetails({
  row,
  now,
  institutionName,
  showInstitution,
}: {
  row: RequestRow;
  now: number;
  institutionName: string;
  showInstitution: boolean;
}) {
  return (
    <>
      <p className="break-all font-medium text-gray-900 dark:text-gray-100">
        {row.email}
      </p>
      {row.note && (
        <p className="whitespace-pre-line break-words text-sm text-gray-700 dark:text-gray-300">
          {row.note}
        </p>
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Requested {timeAgo(row.requestedAt.toMillis(), now)}
        {showInstitution ? ` · ${institutionName}` : ""}
        {row.status !== "requested" && (
          <>
            {" · "}
            <StatusLine row={row} now={now} />
          </>
        )}
      </p>
    </>
  );
}

/** The account the row names, from the lookup, or from the demo fixtures in mock mode. */
function useRowAccount(row: RequestRow, demoAccount?: MatchedAccount | null) {
  const lookup = useMatchedAccount(row.institutionId, row.email);
  if (demoAccount !== undefined)
    return { account: demoAccount, loading: false };
  return { account: lookup.data, loading: lookup.isLoading };
}

/** After the decision: Resend link on a Link sent row, and the row's heads-up or notice button. */
function FollowUpActions({
  props,
  account,
}: {
  props: Props;
  account: MatchedAccount | null | undefined;
}) {
  const { row } = props;
  const emailKind = rowEmailKind(row);
  if (row.status !== "approved" && !emailKind) return null;
  return (
    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start md:mt-0 md:shrink-0">
      {row.status === "approved" && (
        <ResendAction
          row={row}
          now={props.now}
          resending={props.resending}
          onResend={props.onResend}
        />
      )}
      {emailKind && (
        <RowEmailActions
          kind={emailKind}
          row={row}
          account={account}
          actorRole={props.actorRole}
          first={props.first}
          sending={!!props.emailing}
          now={props.now}
          onEmail={props.onEmail}
        />
      )}
    </div>
  );
}

export default function PasswordRequestRow(props: Props) {
  const { row, institutionName, actorRole, canAct, adminAccountsOnly } = props;
  const { account, loading } = useRowAccount(row, props.demoAccount);
  if (adminAccountsOnly && !loading && account?.role !== "institution_admin")
    return null;
  const block = account ? approveBlockReason(account, actorRole) : null;
  const waiting = row.status === "requested";

  return (
    <li
      id={props.first ? "tour-pwreq-row" : undefined}
      className="rounded-lg border border-gray-200 p-4 dark:border-gray-700 md:flex md:items-start md:justify-between md:gap-6"
    >
      <div className="min-w-0 space-y-1">
        <RequestDetails
          row={row}
          now={props.now}
          institutionName={institutionName}
          showInstitution={adminAccountsOnly}
        />
        <AccountLine
          account={account}
          loading={loading}
          institutionName={institutionName}
        />
        {block && waiting && (
          <p className="text-sm text-amber-700 dark:text-amber-300">{block}</p>
        )}
      </div>
      {canAct && waiting && (
        <WaitingActions
          row={row}
          account={account}
          canApprove={!block}
          loading={loading}
          first={props.first}
          onApprove={props.onApprove}
          onReject={props.onReject}
        />
      )}
      {canAct && <FollowUpActions props={props} account={account} />}
    </li>
  );
}
