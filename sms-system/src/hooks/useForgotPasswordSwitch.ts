import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DATA_MODE } from "@/lib/data";
import { useAuth } from "@/lib/AuthContext";
import { actorName } from "@/lib/auditLog";
import { institutionCollection } from "@/lib/paths";
import { REFERENCE_STALE_MS } from "@/lib/queryPolicies";
import { isForgotPasswordOpen } from "@/lib/forgotPasswordSwitch";
import {
  SWITCH_REFUSED,
  setForgotPasswordOpen,
} from "@/lib/passwordRequestActions";
import type { RegistrationDirectoryEntry } from "@/types/registration";

// The institution's forgot-password switch (decision D7), shared by the Password requests page's bar, the Institution
// Profile checkbox and the home card: one read of the directory entry, and one audit read for "last changed by".

const SWITCH_ROOT = "forgotPasswordSwitch";

function realInstitution(id: string | null | undefined): id is string {
  return !!id && id !== "*" && DATA_MODE === "live";
}

/** Whether the switch is open: the directory entry, read once and cached. */
export function useForgotPasswordEntry(institutionId: string | null) {
  return useQuery({
    queryKey: [SWITCH_ROOT, "entry", institutionId ?? ""],
    queryFn: async () => {
      const snap = await getDoc(
        doc(db, "registration_directory", institutionId as string),
      );
      return snap.exists() ? (snap.data() as RegistrationDirectoryEntry) : null;
    },
    enabled: realInstitution(institutionId),
    staleTime: REFERENCE_STALE_MS,
  });
}

type SwitchChange = { by: string; at: string };

/** Who last opened or closed the switch: the newest of its two audit types (the eventType + timestamp index). */
export function useLastSwitchChange(institutionId: string | null) {
  return useQuery({
    queryKey: [SWITCH_ROOT, "lastChange", institutionId ?? ""],
    queryFn: async (): Promise<SwitchChange | null> => {
      const snap = await getDocs(
        query(
          institutionCollection(institutionId as string, "audit_log"),
          where("eventType", "in", [
            "forgot_password_opened",
            "forgot_password_closed",
          ]),
          orderBy("timestamp", "desc"),
          limit(1),
        ),
      );
      const d = snap.docs[0]?.data();
      return d
        ? { by: d.performedByName as string, at: d.timestamp as string }
        : null;
    },
    enabled: realInstitution(institutionId),
    staleTime: REFERENCE_STALE_MS,
  });
}

/** What both switches (the Password requests page's bar and Institution Profile's checkbox) ask before closing. */
export const CLOSE_MESSAGE =
  "People will not be able to ask for a password change from the login page until you reopen this. Requests already received are not affected.";

/** Open or close the switch with its audit entry, then refresh the cached entry and the "last changed" line. */
export function useForgotPasswordToggle(
  institutionId: string | null,
  institutionName: string,
) {
  const { user, displayName } = useAuth();
  const qc = useQueryClient();
  const entry = useForgotPasswordEntry(institutionId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setOpen = async (open: boolean): Promise<boolean> => {
    if (!realInstitution(institutionId) || !user) return false;
    setSaving(true);
    setError(null);
    try {
      await setForgotPasswordOpen({
        institutionId,
        institutionName,
        open,
        actor: { uid: user.uid, name: actorName(displayName, user.email) },
      });
      qc.setQueryData(
        [SWITCH_ROOT, "entry", institutionId],
        (prev: RegistrationDirectoryEntry | null | undefined) =>
          ({
            ...(prev ?? {}),
            forgotPasswordOpen: open,
          }) as RegistrationDirectoryEntry,
      );
      void qc.invalidateQueries({
        queryKey: [SWITCH_ROOT, "lastChange", institutionId],
      });
      return true;
    } catch (err) {
      const denied = (err as { code?: string }).code === "permission-denied";
      setError(
        open && denied ? SWITCH_REFUSED : "Could not save. Please try again.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    open: isForgotPasswordOpen(entry.data),
    loading: entry.isLoading,
    saving,
    error,
    setOpen,
  };
}
