import {
  doc,
  getDoc,
  serverTimestamp,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { directoryLogo } from "@/lib/directoryLogo";

// The public registration_directory entry keeps its own copy of the institution's name and logo: the login
// page and the /register picker read the directory, because a signed-out visitor may not read
// institutions/{id}. A save that changes either one copies it into the entry in the caller's batch, so a
// failure cannot leave the two documents disagreeing. Only an entry that already exists is updated; creating
// one stays the registration switch's job (components/RegistrationDirectoryToggle.tsx). The entry is read only
// when something it copies changed, so an ordinary save costs no extra read. The logo goes in as the
// directory's small copy with its fingerprint (lib/directoryLogo.ts), made only once the entry is known to exist.

/**
 * The directory fields a save changed. A field left out did not change; logoUrl is the full logo, and null means
 * the logo was removed.
 */
export type DirectoryBrandChanges = { name?: string; logoUrl?: string | null };

/** The name and logo that differ between what is saved now and what is being saved (a missing logo counts as null). */
export function changedBrand(
  saved: { name?: string; logoUrl?: string | null },
  next: { name: string; logoUrl: string | null },
): DirectoryBrandChanges {
  const changes: DirectoryBrandChanges = {};
  if (next.name !== saved.name) changes.name = next.name;
  if (next.logoUrl !== (saved.logoUrl ?? null)) changes.logoUrl = next.logoUrl;
  return changes;
}

/** Adds the update of the institution's existing directory entry to the batch; reads the entry only when there is a change. */
export async function addDirectoryBrandUpdate(
  batch: WriteBatch,
  institutionId: string,
  changes: DirectoryBrandChanges,
  uid: string | null | undefined,
): Promise<void> {
  if (changes.name === undefined && changes.logoUrl === undefined) return;
  const directoryRef = doc(db, "registration_directory", institutionId);
  const snap = await getDoc(directoryRef);
  if (!snap.exists()) return;
  const { logoUrl, ...rest } = changes;
  const logo = logoUrl === undefined ? {} : await directoryLogo(logoUrl);
  batch.update(directoryRef, {
    ...rest,
    ...logo,
    updatedAt: serverTimestamp(),
    updatedBy: uid ?? null,
  });
}
