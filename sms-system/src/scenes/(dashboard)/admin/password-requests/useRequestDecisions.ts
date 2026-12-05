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
  useInvalidatePasswordRequests,
  type MatchedAccount,
  type RequestRow,
} from "@/hooks/usePasswordRequests";

// The Password requests page's decisions: which dialog is open, the approve, reject and resend calls, and the notice
// that reports how they went. In demo mode nothing is written or sent.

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

function approvedNotice(name: string, sendError: string | null): Notice {
  return sendError
    ? {
        tone: "warn",
        text: `Approved, but the link could not be sent: ${sendError} Use Resend link on the Link sent tab.`,
      }
    : {
        tone: "ok",
        text: `Approved. Firebase is emailing ${name} a one-time link.`,
      };
}

export function useRequestDecisions(demo: boolean) {
  const { user, displayName } = useAuth();
  const refresh = useInvalidatePasswordRequests();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The request whose link is being sent again; its button stays disabled until the call settles, so a second click
  // can't be refused by the rules' 5-minute wait and replace the success notice.
  const [resendingId, setResendingId] = useState<string | null>(null);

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

  const approve = (method: VerifiedMethod) => {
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
      return approvedNotice(account.name, sendError);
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
  };
}
