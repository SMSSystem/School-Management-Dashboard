import { KeyRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { OpenRequestState } from "@/hooks/useOpenPasswordRequests";
import { passwordRequestBadge } from "@/lib/passwordRequestBadge";

// A small badge under a person's name in the People lists while they have an open forgot-password request
// (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md D13). It links to the Password requests page, which
// admins and spectators can both open (spectators read only).

export default function PasswordRequestBadge({
  state,
}: {
  state?: OpenRequestState;
}) {
  if (!state) return null;
  const { text, title, cls } = passwordRequestBadge(state);
  return (
    <Link
      to="/dashboard/admin/password-requests"
      title={title}
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium hover:underline ${cls}`}
    >
      <KeyRound className="h-3 w-3" aria-hidden="true" />
      {text}
    </Link>
  );
}
