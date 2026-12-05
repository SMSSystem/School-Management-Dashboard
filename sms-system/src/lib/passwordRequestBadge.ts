import type { OpenRequestState } from "@/hooks/useOpenPasswordRequests";

// The words, tooltip and colours of the People lists' password-request badge (components/PasswordRequestBadge.tsx).

export function passwordRequestBadge(state: OpenRequestState): {
  text: string;
  title: string;
  cls: string;
} {
  return state === "requested"
    ? {
        text: "Password change requested",
        title:
          "This person asked to change their password. Open Password requests to approve or reject it.",
        cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
      }
    : {
        text: "Change link sent",
        title:
          "A password change link was sent; they have not changed their password yet.",
        cls: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
      };
}
