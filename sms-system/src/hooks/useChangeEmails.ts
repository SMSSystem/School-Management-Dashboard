import { useQuery } from "@tanstack/react-query";
import { getCountFromServer, orderBy, query, where } from "firebase/firestore";
import { DATA_MODE } from "@/lib/data";
import { institutionCollection } from "@/lib/paths";
import { COUNT_STALE_MS, REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { EMAIL_EVENT_TYPES } from "@/lib/auditEvents";
import { loadEmailSettings } from "@/lib/loginEmail/settings";
import {
  changeNoticeSettings,
  type InstitutionEmailSettings,
} from "@/lib/loginEmail/emailSettings";
import { changeEmailsEnabled } from "@/lib/passwordChangeEmails";
import { monthStartIso } from "@/lib/passwordChange/eligibility";

// Reads for the password-change emails on the Password requests page (internal/regarding-forgot-password-feat/
// FORGOT_PASSWORD_SPEC.md §10 and §14.2): the institution's settings aimed at the change template, and this month's
// email count. Both are for administrators only (spectators cannot read email_settings).

const NOT_SET_UP = "Email is not set up for this site.";
// loadEmailSettings reads null both when the template is missing and when the read failed, so this says both.
const NO_TEMPLATE =
  "No password-change email template was found. Add it to your email settings, or refresh the page if you already have.";

export type ChangeEmailSetup = {
  settings: InstitutionEmailSettings | null;
  /** Why nothing can be sent, or null when it can. */
  reason: string | null;
};

/** The change template's settings for one institution: one cached read, shared by every row of that institution. */
export function useChangeEmailSettings(
  institutionId: string,
  canAct: boolean,
): ChangeEmailSetup {
  const enabled = changeEmailsEnabled();
  const q = useQuery({
    queryKey: ["passwordRequests", "emailSettings", institutionId],
    queryFn: async () =>
      changeNoticeSettings(await loadEmailSettings(institutionId)),
    enabled: DATA_MODE === "live" && canAct && enabled && !!institutionId,
    staleTime: REFERENCE_STALE_MS,
  });
  // Demo data: the buttons show as usable, and the page sends nothing.
  if (DATA_MODE !== "live") return { settings: null, reason: null };
  if (!enabled) return { settings: null, reason: NOT_SET_UP };
  if (q.isLoading)
    return { settings: null, reason: "Checking email settings…" };
  return q.data
    ? { settings: q.data, reason: null }
    : { settings: null, reason: NO_TEMPLATE };
}

/**
 * EmailJS emails recorded this month (sign-in links, heads-ups and notices share the plan's 200 a month): one count
 * query, billed one read per 1,000 entries, on the audit log's existing eventType + timestamp index.
 */
export function useMonthEmailCount(
  institutionId: string | null,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["passwordRequests", "monthEmails", institutionId ?? ""],
    queryFn: async () =>
      (
        await getCountFromServer(
          query(
            institutionCollection(institutionId as string, "audit_log"),
            where("eventType", "in", EMAIL_EVENT_TYPES),
            where("timestamp", ">=", monthStartIso()),
            orderBy("timestamp", "desc"),
          ),
        )
      ).data().count,
    enabled: DATA_MODE === "live" && enabled && !!institutionId,
    staleTime: COUNT_STALE_MS,
  });
}
