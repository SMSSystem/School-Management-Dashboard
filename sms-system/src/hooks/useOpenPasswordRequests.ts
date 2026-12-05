import { useQuery } from "@tanstack/react-query";
import { getDocs, limit, query, where } from "firebase/firestore";
import { DATA_MODE } from "@/lib/data";
import { useAuth } from "@/lib/AuthContext";
import { institutionCollection } from "@/lib/paths";
import { LIST_STALE_MS } from "@/lib/queryPolicies";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import { isExpired } from "@/lib/passwordRequests";
import { useForgotPasswordEntry } from "@/hooks/useForgotPasswordSwitch";
import type { PasswordRequest } from "@/types/passwordRequest";

// The People lists' "Password change requested" and "Change link sent" badges
// (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md D13). One query for the school's open requests,
// shared by the four lists and cached like a list (5 minutes); it sits under the 'passwordRequests' root, so approving
// or rejecting a request refreshes it. A school whose switch is closed pays nothing, and the super admin (whose
// Spectators list spans schools) gets no badges. No orderBy, so no index: a single-field filter is enough.

export type OpenRequestState = "requested" | "approved";

const OPEN_MAX = 100;

/** The school's open requests by sign-in address (lower case), without expired ones. Empty when off. */
export function useOpenPasswordRequests(): Map<string, OpenRequestState> {
  const { role, institutionId } = useAuth();
  const id =
    institutionId && institutionId !== "*" && DATA_MODE === "live"
      ? institutionId
      : null;
  const entry = useForgotPasswordEntry(
    role === "institution_admin" || role === "spectator" ? id : null,
  );
  const result = useQuery({
    queryKey: ["passwordRequests", id ?? "", "open"],
    queryFn: async () => {
      const snap = await getDocs(
        query(
          institutionCollection(id as string, "password_requests"),
          where("status", "in", ["requested", "approved"]),
          limit(OPEN_MAX),
        ),
      );
      return snap.docs.map((d) => d.data() as PasswordRequest);
    },
    enabled: !!id && isForgotPasswordOpen(entry.data),
    staleTime: LIST_STALE_MS,
    select: openRequestMap,
  });
  return result.data ?? EMPTY;
}

const EMPTY = new Map<string, OpenRequestState>();

/** Pure: the open, unexpired requests keyed by address. */
export function openRequestMap(
  requests: Pick<PasswordRequest, "email" | "status" | "requestedAt">[],
  nowMs = Date.now(),
): Map<string, OpenRequestState> {
  const map = new Map<string, OpenRequestState>();
  for (const r of requests) {
    if (r.status !== "requested" && r.status !== "approved") continue;
    if (isExpired(r.requestedAt.toMillis(), nowMs)) continue;
    map.set(r.email.toLowerCase(), r.status);
  }
  return map;
}

/** The badge state for one person, by their stored address (a users document field, so not always a string). */
export function openRequestFor(
  requests: Map<string, OpenRequestState>,
  email: unknown,
): OpenRequestState | undefined {
  return typeof email === "string"
    ? requests.get(email.trim().toLowerCase())
    : undefined;
}
