import { useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { AccountDialog, AccountDialogActions } from "@/components/AccountDialog";
import { doc, getDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { actorName, buildAuditEntry } from "@/lib/auditLog";
import { useAuth } from "@/lib/AuthContext";
import { institutionCollection } from "@/lib/paths";
import { queryClient } from "@/lib/queryClient";
import type { InstitutionUserDoc } from "@/hooks/useInstitutionUsers";
import { isAccountInactive, nextStatus, statusAuditEvent } from "@/lib/accountStatus";
import { classIdsOf } from "@/lib/studentClasses";
import { populationDelta } from "@/lib/classPopulationDelta";
import { addPopulationDelta } from "@/lib/classPopulationWrite";
import { fetchInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { membershipAfterStatus } from "@/lib/membership";

// Deactivate / reactivate a teacher, student or parent account (admin only).
// An inactive account can no longer use the app: firestore.rules stop matching
// it for every role and institution check, and it is signed out with a clear
// message the next time it loads. The status change and its audit entry are
// written in ONE batch so there is never a deactivation with no record of who
// did it.
const AccountStatusToggle = ({
  uid,
  name,
  status,
  institutionId,
  student = false,
}: {
  uid: string;
  name: string;
  status?: string;
  // A student's status decides whether they count in their classes' head-counts (lib/classPopulationDelta.ts), so
  // the same batch moves them. Set by the Students list.
  student?: boolean;
  // The TARGET account's institution — a super_admin's own is the '*' sentinel.
  institutionId?: string;
}) => {
  const { user, role, displayName } = useAuth();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inactive = isAccountInactive(status);
  const next = nextStatus(status);
  const verb = inactive ? "Reactivate" : "Deactivate";

  // Never offered to anyone else, and never on yourself (you'd lock yourself out).
  if ((role !== "institution_admin" && role !== "super_admin") || !user || user.uid === uid) {
    return null;
  }

  const confirm = async () => {
    if (!institutionId) return;
    setSaving(true);
    setError(null);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "users", uid), { status: next });
      if (student && institutionId !== "*") {
        // The student as stored right now (the list row can be minutes old), so the counts move only if the status
        // really changes.
        const stored = (await getDoc(doc(db, "users", uid))).data();
        if (stored) {
          const classIds = new Set((await fetchInstitutionClasses(institutionId)).map((c) => c.id));
          addPopulationDelta(
            batch,
            institutionId,
            populationDelta(
              { classIds: classIdsOf(stored), gender: stored.gender, status: stored.status },
              { classIds: classIdsOf(stored), gender: stored.gender, status: next },
              classIds,
            ),
          );
        }
      }
      batch.set(
        doc(institutionCollection(institutionId, "audit_log")),
        buildAuditEntry({
          institutionId,
          eventType: statusAuditEvent(next),
          detail: inactive ? `Reactivated the account of ${name}` : `Deactivated the account of ${name}`,
          targetUid: uid,
          targetName: name,
          performedBy: user.uid,
          performedByName: actorName(displayName, user.email),
        }),
      );
      await batch.commit();
      // Large files follow the status: an inactive account loses its membership record (lib/membership.ts, best effort).
      await membershipAfterStatus(uid, next, institutionId);
      // Patch the one cached row instead of invalidating: a refetch would
      // re-read every user in the institution for a single status change.
      queryClient.setQueryData<InstitutionUserDoc[]>(["users", institutionId], (rows) =>
        rows?.map((r) => (r.id === uid ? { ...r, status: next } : r)),
      );
      setOpen(false);
    } catch {
      setError(`Failed to ${verb.toLowerCase()} this account. Please try again.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="w-7 h-7 flex items-center justify-center rounded-full"
        style={{ backgroundColor: inactive ? "#16a34a" : "#b45309" }}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        title={`${verb} ${name}`}
        aria-label={`${verb} ${name}`}
      >
        {inactive ? <UserCheck className="w-3.5 h-3.5 text-white" /> : <UserX className="w-3.5 h-3.5 text-white" />}
      </button>

      {open && (
        <AccountDialog title={<>{verb} {name}?</>} onClose={() => setOpen(false)} busy={saving}>
          <p className="text-sm text-gray-700 dark:text-gray-300">
            {inactive
              ? "They will be able to sign in and use the app again."
              : "They will be signed out and will not be able to sign in or use the app until you reactivate the account. Their records are kept."}
          </p>
          <AccountDialogActions error={error} onCancel={() => setOpen(false)} cancelDisabled={saving}>
            <button
              type="button"
              disabled={saving}
              className="py-2 px-4 rounded-md text-sm text-white disabled:opacity-50"
              style={{ backgroundColor: inactive ? "#16a34a" : "#b45309" }}
              onClick={confirm}
            >
              {saving ? "Saving…" : `Yes, ${verb.toLowerCase()}`}
            </button>
          </AccountDialogActions>
        </AccountDialog>
      )}
    </>
  );
};

export default AccountStatusToggle;
