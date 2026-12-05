import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { actorName } from "@/lib/auditLog";
import type { VerifiedMethod } from "@/lib/passwordRequests";
import {
  RequestActionError,
  approveRequest,
  rejectRequest,
  resendLink,
} from "@/lib/passwordRequestActions";
import {
  sendChangedNotice,
  sendHeadsUp,
  type ChangeEmailInput,
} from "@/lib/passwordChangeEmails";
import type { InstitutionEmailSettings } from "@/lib/loginEmail/emailSettings";
import type { ChangeEmailKind } from "@/lib/passwordChange/eligibility";
import {
  useInvalidatePasswordRequests,
  type MatchedAccount,
  type RequestRow,
} from "@/hooks/usePasswordRequests";

// The Password requests page's decisions: which dialog is open, the approve, reject and resend calls, the two
// password-change emails, and the notice that reports how they went. In demo mode nothing is written or sent.

type Dialog =
  | { kind: "approve"; row: RequestRow; account: MatchedAccount }
  | { kind: "reject"; row: RequestRow; account: MatchedAccount | null };

export type Notice = { tone: "ok" | "warn"; text: string };

const DEMO_NOTICE: Notice = {
  tone: "ok",
  text: "Demo mode: nothing was saved or sent.",
};

/** A row's key across institutions (the super admin's view lists several). */
export const rowKey = (row: RequestRow) => `${row.institutionId}/${row.id}`;

function failure(err: unknown): string {
  if (err instanceof RequestActionError) return err.message;
  return (err as { code?: string }).code === "permission-denied"
    ? "This was refused. Refresh the list and try again."
    : "Could not save. Check your connection and try again.";
}

/** `headsUp`: undefined when not asked for, null when sent, else why it failed. */
function approvedNotice(
  name: string,
  sendError: string | null,
  headsUp?: string | null,
): Notice {
  if (sendError)
    return {
      tone: "warn",
      text: `Approved, but the link could not be sent: ${sendError} Use Resend link on the Link sent tab.${headsUp === undefined ? "" : " No heads-up was sent."}`,
    };
  const sent = `Approved. Firebase is emailing ${name} a one-time link`;
  if (headsUp === undefined) return { tone: "ok", text: `${sent}.` };
  return headsUp === null
    ? { tone: "ok", text: `${sent}, and the heads-up is on its way.` }
    : {
        tone: "warn",
        text: `${sent}, but the heads-up could not be sent: ${headsUp} You can send it from the Link sent tab.`,
      };
}

export type EmailKind = ChangeEmailKind;

const EMAIL_SENT: Record<EmailKind, string> = {
  heads_up: "The heads-up was sent.",
  notice: "The notice was sent.",
};

export function useRequestDecisions(
  demo: boolean,
  nameOf: (institutionId: string) => string,
) {
  const { user, displayName } = useAuth();
  const refresh = useInvalidatePasswordRequests();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The request whose link is being sent again; its button stays disabled until the call settles, so a second click
  // can't be refused by the rules' 5-minute wait and replace the success notice.
  const [resendingId, setResendingId] = useState<string | null>(null);
  // The request whose heads-up or notice is being sent, for the same reason.
  const [emailingId, setEmailingId] = useState<string | null>(null);

  const actor = () => ({
    uid: user!.uid,
    name: actorName(displayName, user!.email),
  });
  const close = () => {
    setDialog(null);
    setDialogError(null);
  };
  const run = async (work: () => Promise<Notice>) => {
    setBusy(true);
    setDialogError(null);
    try {
      setNotice(demo ? DEMO_NOTICE : await work());
      close();
      void refresh();
    } catch (err) {
      setDialogError(failure(err));
    } finally {
      setBusy(false);
    }
  };

  const emailInput = (
    row: RequestRow,
    account: MatchedAccount,
    settings: InstitutionEmailSettings,
  ): ChangeEmailInput => ({
    institutionId: row.institutionId,
    institutionName: nameOf(row.institutionId),
    email: row.email,
    account: { uid: account.uid, name: account.name },
    settings,
    actor: actor(),
  });

  // The order is the spec's: the decision batch, then Firebase's link, then (only if the link went) the heads-up.
  const approve = (
    method: VerifiedMethod,
    headsUp: InstitutionEmailSettings | null,
  ) => {
    if (dialog?.kind !== "approve") return;
    const { row, account } = dialog;
    void run(async () => {
      const { sendError } = await approveRequest({
        institutionId: row.institutionId,
        email: row.email,
        target: { uid: account.uid, name: account.name, role: account.role },
        method,
        actor: actor(),
      });
      if (!headsUp) return approvedNotice(account.name, sendError);
      if (sendError) return approvedNotice(account.name, sendError, "");
      const headsUpError = await sendHeadsUp(
        emailInput(row, account, headsUp),
      ).catch(failure);
      return approvedNotice(account.name, null, headsUpError);
    });
  };

  const reject = (reason: string) => {
    if (dialog?.kind !== "reject") return;
    const { row, account } = dialog;
    void run(async () => {
      await rejectRequest({
        institutionId: row.institutionId,
        email: row.email,
        reason,
        target: account ? { uid: account.uid, name: account.name } : null,
        actor: actor(),
      });
      return { tone: "ok", text: "Request rejected. Nothing was emailed." };
    });
  };

  const resend = (row: RequestRow) => {
    if (resendingId) return;
    setNotice(null);
    if (demo) return setNotice(DEMO_NOTICE);
    setResendingId(rowKey(row));
    resendLink(row.institutionId, row.email)
      .then(
        ({ sendError }) => {
          setNotice(
            sendError
              ? {
                  tone: "warn",
                  text: `The link could not be sent: ${sendError}`,
                }
              : { tone: "ok", text: "The link was sent again." },
          );
          void refresh();
        },
        (err) => setNotice({ tone: "warn", text: failure(err) }),
      )
      .finally(() => setResendingId(null));
  };

  const email = (
    kind: EmailKind,
    row: RequestRow,
    account: MatchedAccount,
    settings: InstitutionEmailSettings | null,
  ) => {
    if (emailingId) return;
    setNotice(null);
    if (demo) return setNotice(DEMO_NOTICE);
    if (!settings) return;
    setEmailingId(rowKey(row));
    const send = kind === "heads_up" ? sendHeadsUp : sendChangedNotice;
    send(emailInput(row, account, settings))
      .then(
        (error) => {
          setNotice(
            error
              ? { tone: "warn", text: `The email could not be sent: ${error}` }
              : { tone: "ok", text: EMAIL_SENT[kind] },
          );
          void refresh();
        },
        (err) => setNotice({ tone: "warn", text: failure(err) }),
      )
      .finally(() => setEmailingId(null));
  };

  return {
    dialog,
    setDialog,
    busy,
    dialogError,
    notice,
    close,
    approve,
    reject,
    resend,
    resendingId,
    email,
    emailingId,
  };
}
