import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { DATA_MODE } from "@/lib/data";
import { REQUEST_TABS, type RequestTab } from "@/lib/passwordRequests";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import { useAllInstitutions } from "@/hooks/useAllInstitutions";
import { schoolInstitutions } from "@/lib/systemInstitutions";
import {
  ALL_ADMIN_ACCOUNTS,
  useExpiredCleanup,
  usePasswordRequestTab,
} from "@/hooks/usePasswordRequests";
import { useForgotPasswordEntry } from "@/hooks/useForgotPasswordSwitch";
import { useMonthEmailCount } from "@/hooks/useChangeEmails";
import ForgotPasswordSwitchBar from "./ForgotPasswordSwitchBar";
import PasswordRequestRow from "./PasswordRequestRow";
import ApproveRequestDialog from "./ApproveRequestDialog";
import RejectRequestDialog from "./RejectRequestDialog";
import {
  InstitutionPicker,
  ListState,
  NoticeLine,
  PageHeading,
  MonthEmailCount,
  RequestTabs,
} from "./PageParts";
import { rowKey, useRequestDecisions } from "./useRequestDecisions";
import { DEMO_ACCOUNTS, DEMO_ROWS } from "./demoRequests";

// The Password requests page (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, section 14.2):
// administrators approve or reject requests from /password/forgot and open or close the switch; spectators see the
// same lists without the buttons. The super admin picks an institution, or the "Administrator accounts" view (D9).

/** Ticks every 30 seconds, so "Requested 5 minutes ago" and the resend wait stay current. */
function useNow(): [number, () => void] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return [now, () => setNow(Date.now())];
}

/** Institution names by id: the platform list for the super admin, else the admin's own institution. */
function useInstitutionNames(demo: boolean, isSuper: boolean) {
  const { institutionId, institution } = useAuth();
  const institutions = useAllInstitutions(isSuper);
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of institutions.data ?? []) map.set(i.id, i.name || i.id);
    if (institutionId && institution?.name)
      map.set(institutionId, institution.name);
    return map;
  }, [institutions.data, institutionId, institution?.name]);
  // The picker lists the schools only, not the system records (src/lib/systemInstitutions.ts).
  const list = useMemo(
    () => schoolInstitutions(institutions.data ?? []),
    [institutions.data],
  );
  const fallback = demo ? "Demo School" : "this institution";
  return {
    list,
    nameOf: (id: string) => names.get(id) ?? fallback,
  };
}

/** The open tab's rows (fixtures in demo mode), its loading state, and whether the school's switch is closed. */
function useTabRows(
  scope: string | null,
  tab: RequestTab,
  demo: boolean,
  canAct: boolean,
) {
  const allAdmins = scope === ALL_ADMIN_ACCOUNTS;
  const list = usePasswordRequestTab(demo ? null : scope, tab);
  useExpiredCleanup(scope, tab, list.data?.expiredIds, canAct);
  const entry = useForgotPasswordEntry(allAdmins ? null : scope);
  const statuses = REQUEST_TABS.find((t) => t.id === tab)!.statuses;
  const rows = demo
    ? DEMO_ROWS.filter((r) => statuses.includes(r.status))
    : (list.data?.rows ?? []);
  return {
    rows,
    loading: !demo && list.isLoading,
    failed: !demo && list.isError,
    empty: (demo || list.isSuccess) && rows.length === 0,
    closed: entry.data !== undefined && !isForgotPasswordOpen(entry.data),
  };
}

// The tour spotlights the switch bar, the tabs and, for a school administrator, this month's email count (the same
// cached count query as MonthEmailCount), so its button waits for the count (lib/passwordRequestsTourSteps.ts).
function useTourReady(
  role: string | null,
  demo: boolean,
  scope: string | null,
) {
  const adminScope = role === "institution_admin" && !demo ? scope : null;
  const quota = useMonthEmailCount(adminScope, true);
  return adminScope === null || quota.data !== undefined;
}

export default function PasswordRequestsPage() {
  const { role, institutionId } = useAuth();
  const demo = DATA_MODE !== "live";
  const isSuper = role === "super_admin";
  const canAct = isSuper || role === "institution_admin";
  const { list: institutions, nameOf } = useInstitutionNames(demo, isSuper);
  const [picked, setPicked] = useState(ALL_ADMIN_ACCOUNTS);
  const scope = isSuper ? picked : institutionId;
  const allAdmins = scope === ALL_ADMIN_ACCOUNTS;
  const [tab, setTab] = useState<RequestTab>("waiting");
  const [now, tick] = useNow();
  const decisions = useRequestDecisions(demo, nameOf);

  const { rows, ...listState } = useTabRows(scope, tab, demo, canAct);
  const { dialog } = decisions;
  const showTour = useTourReady(role, demo, scope);

  return (
    <div className="m-4 flex-1 space-y-4 rounded-md bg-white p-4 dark:bg-gray-800">
      <PageHeading showTour={showTour} />

      {isSuper && (
        <InstitutionPicker
          value={picked}
          institutions={institutions}
          onChange={setPicked}
        />
      )}
      {scope && !allAdmins && (
        <ForgotPasswordSwitchBar
          institutionId={scope}
          institutionName={nameOf(scope)}
          canAct={canAct}
          demo={demo}
        />
      )}
      {allAdmins && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Only requests for administrator accounts are shown here. Pick an
          institution to see all of its requests.
        </p>
      )}

      <MonthEmailCount scope={scope} canAct={canAct} demo={demo} />
      <RequestTabs tab={tab} onChange={setTab} />
      <NoticeLine notice={decisions.notice} />
      <ListState {...listState} tab={tab} />

      <ul className="space-y-3">
        {rows.map((row, i) => (
          <PasswordRequestRow
            key={rowKey(row)}
            row={row}
            institutionName={nameOf(row.institutionId)}
            actorRole={role}
            canAct={canAct}
            adminAccountsOnly={allAdmins && !demo}
            demoAccount={demo ? (DEMO_ACCOUNTS[row.email] ?? null) : undefined}
            first={i === 0}
            resending={decisions.resendingId === rowKey(row)}
            emailing={decisions.emailingId === rowKey(row)}
            now={now}
            onApprove={(r, account) =>
              decisions.setDialog({ kind: "approve", row: r, account })
            }
            onReject={(r, account) =>
              decisions.setDialog({ kind: "reject", row: r, account })
            }
            onResend={(r) => {
              tick();
              decisions.resend(r);
            }}
            onEmail={(kind, r, account, settings) => {
              tick();
              decisions.email(kind, r, account, settings);
            }}
          />
        ))}
      </ul>

      {dialog?.kind === "approve" && (
        <ApproveRequestDialog
          row={dialog.row}
          account={dialog.account}
          institutionName={nameOf(dialog.row.institutionId)}
          busy={decisions.busy}
          error={decisions.dialogError}
          onCancel={decisions.close}
          onApprove={decisions.approve}
        />
      )}
      {dialog?.kind === "reject" && (
        <RejectRequestDialog
          row={dialog.row}
          busy={decisions.busy}
          error={decisions.dialogError}
          onCancel={decisions.close}
          onReject={decisions.reject}
        />
      )}
    </div>
  );
}
