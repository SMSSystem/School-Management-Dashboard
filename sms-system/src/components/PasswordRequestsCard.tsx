import { Link } from "react-router-dom";
import { usePasswordRequestsCount } from "@/hooks/useDashboardCounts";

// Forgot-password requests waiting for an administrator (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// 14.3): one count() aggregation, cached for five minutes. The admin home shows it only while the switch is open, so
// a closed school sees no zero card and reads nothing.
const PasswordRequestsCard = () => {
  const { data, isError } = usePasswordRequestsCount(true);
  const text = isError ? "—" : data === undefined ? "…" : data.toLocaleString();

  return (
    <div
      id="tour-home-password-requests"
      className="bg-white dark:bg-gray-800 rounded-xl p-4 flex flex-col gap-3 h-full"
    >
      <div>
        <h2 className="text-lg font-semibold">Password requests</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          People waiting for a password change link.
        </p>
      </div>
      <p className="text-3xl font-semibold text-gray-800 dark:text-gray-100">
        {text}
      </p>
      <Link
        to="/dashboard/admin/password-requests"
        className="text-sm text-sky-700 dark:text-sky-300 underline mt-auto"
      >
        Open password requests →
      </Link>
    </div>
  );
};

export default PasswordRequestsCard;
