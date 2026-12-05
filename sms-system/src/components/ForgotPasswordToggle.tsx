import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  CLOSE_MESSAGE,
  useForgotPasswordToggle,
} from "@/hooks/useForgotPasswordSwitch";

// The second checkbox under Student Registration on Institution Profile (internal/regarding-forgot-password-feat/
// FORGOT_PASSWORD_SPEC.md, 14.4). It writes through the same useForgotPasswordToggle as the Password requests page's
// switch bar, so the audit entry and the email-template check (D15) are the same in both places. Like the bar, it asks
// before closing; opening is immediate.

export default function ForgotPasswordToggle() {
  const { institutionId, institution } = useAuth();
  const toggle = useForgotPasswordToggle(
    institutionId,
    institution?.name ?? "",
  );
  const [confirming, setConfirming] = useState(false);

  const close = async () => {
    if (await toggle.setOpen(false)) setConfirming(false);
  };

  return (
    <div className="bg-white dark:bg-gray-950 rounded-lg border border-gray-200 dark:border-gray-800 p-4 sm:p-6 mt-4">
      <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
        Password requests
      </h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        When enabled, people who forgot their password can ask for a change from
        the login page. You check each request on the{" "}
        <Link
          to="/dashboard/admin/password-requests"
          className="text-sky-700 dark:text-sky-300 underline"
        >
          Password requests
        </Link>{" "}
        page.
      </p>
      <label className="flex min-h-11 items-center gap-3 mt-2 cursor-pointer">
        <input
          type="checkbox"
          checked={toggle.open}
          disabled={toggle.loading || toggle.saving}
          onChange={(e) =>
            e.target.checked ? void toggle.setOpen(true) : setConfirming(true)
          }
          className="accent-sky-500 w-4 h-4 disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200">
          Allow password requests from the login page
        </span>
      </label>
      {toggle.error && (
        <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
          {toggle.error}
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="Close password requests?"
          message={CLOSE_MESSAGE}
          confirmLabel="Close requests"
          busy={toggle.saving}
          onConfirm={() => void close()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
