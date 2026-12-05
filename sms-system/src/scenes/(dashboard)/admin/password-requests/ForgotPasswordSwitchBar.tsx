import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  useForgotPasswordToggle,
  useLastSwitchChange,
} from "@/hooks/useForgotPasswordSwitch";
import { ACTION_CLS } from "./PasswordRequestRow";

// The switch at the top of the Password requests page (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// 14.2): whether people can ask for a password change from the login page. Closing asks first; opening is refused by the
// rules until the school's email settings hold the change template (D15). Spectators see the state only.

const CLOSE_MESSAGE =
  "People will not be able to ask for a password change from the login page until you reopen this. Requests already received are not affected.";

export default function ForgotPasswordSwitchBar({
  institutionId,
  institutionName,
  canAct,
  demo,
}: {
  institutionId: string;
  institutionName: string;
  canAct: boolean;
  demo: boolean;
}) {
  const toggle = useForgotPasswordToggle(institutionId, institutionName);
  const last = useLastSwitchChange(institutionId);
  const [confirming, setConfirming] = useState(false);
  const open = demo ? true : toggle.open;

  const change = async (next: boolean) => {
    if (await toggle.setOpen(next)) setConfirming(false);
  };

  return (
    <section
      id="tour-pwreq-switch"
      aria-label="Password requests from the login page"
      className="rounded-lg border border-gray-200 p-4 dark:border-gray-700"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-gray-800 dark:text-gray-100">
            Password requests from the login page:{" "}
            <strong
              className={
                open
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-gray-700 dark:text-gray-300"
              }
            >
              {toggle.loading && !demo ? "…" : open ? "Open" : "Closed"}
            </strong>
          </p>
          {last.data && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Last changed by {last.data.by} on{" "}
              {new Date(last.data.at).toLocaleDateString()}
            </p>
          )}
          <p className="text-xs text-gray-500 dark:text-gray-400">
            The login page picks this up when it is next loaded.
          </p>
        </div>
        {canAct && !demo && !toggle.loading && (
          <button
            type="button"
            onClick={() => (open ? setConfirming(true) : void change(true))}
            disabled={toggle.saving}
            className={`${ACTION_CLS} ring-1 ring-gray-300 text-gray-700 hover:bg-gray-50 dark:ring-gray-600 dark:text-gray-200 dark:hover:bg-gray-700`}
          >
            {open ? "Close" : "Open"}
          </button>
        )}
      </div>
      {toggle.error && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {toggle.error}
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="Close password requests?"
          message={CLOSE_MESSAGE}
          confirmLabel="Close requests"
          busy={toggle.saving}
          onConfirm={() => void change(false)}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
