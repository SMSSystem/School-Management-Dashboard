import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  collection,
  collectionGroup,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DATA_MODE } from "@/lib/data";
import { institutionCollection } from "@/lib/paths";
import { LIST_STALE_MS, REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import {
  REQUEST_TABS,
  isExpired,
  type RequestTab,
} from "@/lib/passwordRequests";
import { deleteExpiredRequests } from "@/lib/passwordRequestActions";
import { toMillis } from "@/lib/loginLinkStatus";
import type { PasswordRequest } from "@/types/passwordRequest";
import type { Role } from "@/types/people";

// Reads for the Password requests page (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, section 14.2).
// One query per tab when it is first opened (at most 50, newest first) and one account lookup per row shown; the
// switch's reads are in useForgotPasswordSwitch.ts. Requests hold an email address, so the 'passwordRequests' root is
// kept in memory only (it is not in queryPersistence.ts's allow-list).

const PASSWORD_REQUESTS_ROOT = "passwordRequests";

/** The super admin's view of waiting requests for administrator accounts in every institution (D9). */
export const ALL_ADMIN_ACCOUNTS = "__all_admin_accounts__";

const PAGE_SIZE = 50;
const CLEANUP_MAX = 20;

export type RequestRow = PasswordRequest & { id: string };

function live(): boolean {
  return DATA_MODE === "live";
}

async function fetchTab(scope: string, tab: RequestTab): Promise<RequestRow[]> {
  const statuses = REQUEST_TABS.find((t) => t.id === tab)!.statuses;
  const source =
    scope === ALL_ADMIN_ACCOUNTS
      ? collectionGroup(db, "password_requests")
      : institutionCollection(scope, "password_requests");
  const snap = await getDocs(
    query(
      source,
      where("status", "in", statuses),
      orderBy("requestedAt", "desc"),
      limit(PAGE_SIZE),
    ),
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as PasswordRequest) }));
}

/** One tab's requests: the rows to show, and the ids of expired ones (hidden, and left for the cleanup). `scope` is an
 *  institution id or ALL_ADMIN_ACCOUNTS. */
export function usePasswordRequestTab(scope: string | null, tab: RequestTab) {
  return useQuery({
    queryKey: [PASSWORD_REQUESTS_ROOT, scope ?? "", tab],
    queryFn: () => fetchTab(scope as string, tab),
    enabled: !!scope && live(),
    staleTime: LIST_STALE_MS,
    select: (all) => {
      const now = Date.now();
      const expired = (r: RequestRow) =>
        isExpired(r.requestedAt.toMillis(), now);
      return {
        rows: all.filter((r) => !expired(r)),
        expiredIds: all.filter(expired).map((r) => r.id),
      };
    },
  });
}

export function useInvalidatePasswordRequests() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [PASSWORD_REQUESTS_ROOT] });
}

export type MatchedAccount = {
  uid: string;
  name: string;
  role: Role;
  status?: string;
  department?: string;
  /** The password-change email counters (heads-up and notice), for their cooldown and cap. */
  changeEmailedAtMs?: number | null;
  changeEmailCount?: number;
};

/** The account a request's address belongs to in that institution, or null. One query per row, cached. */
export function useMatchedAccount(institutionId: string, email: string) {
  return useQuery({
    queryKey: [PASSWORD_REQUESTS_ROOT, "account", institutionId, email],
    queryFn: async (): Promise<MatchedAccount | null> => {
      const snap = await getDocs(
        query(
          collection(db, "users"),
          where("institutionId", "==", institutionId),
          where("email", "==", email),
          limit(1),
        ),
      );
      const d = snap.docs[0];
      if (!d) return null;
      const u = d.data();
      return {
        uid: d.id,
        name: (u.name as string) || "(no name)",
        role: u.role as Role,
        status: u.status as string | undefined,
        department: u.department as string | undefined,
        changeEmailedAtMs: toMillis(u.changeEmailedAt),
        changeEmailCount: (u.changeEmailCount as number | undefined) ?? 0,
      };
    },
    enabled: live() && !!institutionId && !!email,
    staleTime: REFERENCE_STALE_MS,
  });
}

/**
 * The first time each tab is opened on a visit, an administrator's browser deletes up to 20 expired requests from the
 * rows it has already read (spec section 14.2), so expired addresses do not linger. Spectators cannot delete, so they skip this.
 */
export function useExpiredCleanup(
  institutionId: string | null,
  tab: RequestTab,
  expiredIds: string[] | undefined,
  canDelete: boolean,
) {
  // Once per institution and tab, so the expired rows of every tab the administrator opens are removed, not only the
  // first one's.
  const done = useRef(new Set<string>());
  useEffect(() => {
    if (!canDelete || !expiredIds || !live()) return;
    if (!institutionId || institutionId === ALL_ADMIN_ACCOUNTS) return;
    const key = `${institutionId}/${tab}`;
    if (done.current.has(key)) return;
    done.current.add(key);
    const ids = expiredIds.slice(0, CLEANUP_MAX);
    if (ids.length) void deleteExpiredRequests(institutionId, ids);
  }, [institutionId, tab, expiredIds, canDelete]);
}
