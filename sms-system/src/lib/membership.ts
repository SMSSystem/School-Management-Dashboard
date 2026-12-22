import { app, databaseUrl, type Role } from "./firebase";
import { memberPath, memberRecordFor } from "./membershipLogic";
import { withTimeout } from "./blobStoreLogic";

// Writes and removes membership records (membershipLogic.ts) from the admin's browser. Best effort by design: a failure is
// logged and returns false, never thrown, so creating, deactivating or deleting an account never fails on it. The owner's
// reconcile script (scripts/sync-rtdb-members.mjs) repairs any record that was missed.

// A database write settles only when the server answers, so offline it would wait for good. Past this it counts as not
// written (the queued write may still land once the device reconnects).
export const MEMBERSHIP_WRITE_TIMEOUT_MS = 10_000;

async function database() {
  if (!databaseUrl) return null;
  // Loaded on demand so the database SDK stays out of the main bundle.
  const mod = await import("firebase/database");
  return { mod, db: mod.getDatabase(app, databaseUrl) };
}

/** Writes the record for an account of this role in this institution. */
export async function writeMembership(
  uid: string,
  role: Role | string,
  institutionId: string,
): Promise<boolean> {
  try {
    const rtdb = await database();
    if (!rtdb) return false;
    await withTimeout(
      rtdb.mod.set(
        rtdb.mod.ref(rtdb.db, memberPath(uid)),
        memberRecordFor(role, institutionId),
      ),
      MEMBERSHIP_WRITE_TIMEOUT_MS,
    );
    return true;
  } catch (e) {
    console.warn(
      "Membership record not written; the reconcile script will add it.",
      e,
    );
    return false;
  }
}

/**
 * Follows a status change made from the people lists (AccountStatusToggle.tsx): deactivating removes the record and
 * reactivating writes it back. Those lists hold teachers, students, parents and spectators, never admins, so the record
 * carries no admin flag.
 */
export async function membershipAfterStatus(
  uid: string,
  status: "active" | "inactive",
  institutionId: string,
): Promise<boolean> {
  return status === "inactive"
    ? removeMembership(uid)
    : writeMembership(uid, "member", institutionId);
}

/** Removes an account's record, so it can no longer reach its school's large files. */
export async function removeMembership(uid: string): Promise<boolean> {
  try {
    const rtdb = await database();
    if (!rtdb) return false;
    await withTimeout(
      rtdb.mod.remove(rtdb.mod.ref(rtdb.db, memberPath(uid))),
      MEMBERSHIP_WRITE_TIMEOUT_MS,
    );
    return true;
  } catch (e) {
    console.warn(
      "Membership record not removed; the reconcile script will remove it.",
      e,
    );
    return false;
  }
}
