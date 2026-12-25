import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { reportError } from "@/lib/reportError";
import type { RegistrationDirectoryEntry } from "@/types/registration";
import { blocksWithout } from "@/lib/registrationDirectoryBlocks";

// A deleted time block leaves the school's public registration list (ISSUES_AND_GAPS item 97, SMS-157), so the
// registration page stops offering a programme the rules would refuse. Before this, the list caught up only when an
// admin opened Institution Profile (RegistrationDirectoryToggle.tsx) or the monthly check ran
// (scripts/check-time-block-dates.mjs). As that script does, the list is left alone when no block would stay on it: an
// admin turns registrations off.

/**
 * After a time block's year is deleted: one read of the school's public entry, and one write when it lists the year.
 * Never throws: the block is already gone, so a refused write is only logged, as the keep-fresh does.
 */
export async function dropBlockFromDirectory(
  institutionId: string,
  yearId: string,
): Promise<void> {
  try {
    const ref = doc(db, "registration_directory", institutionId);
    const snap = await getDoc(ref);
    const next = blocksWithout(
      snap.data() as Partial<RegistrationDirectoryEntry> | undefined,
      yearId,
    );
    if (!next) return;
    await setDoc(
      ref,
      {
        openTimeBlocks: next,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.uid ?? "",
      },
      { merge: true },
    );
  } catch (err) {
    reportError(err, { what: "the registration directory", quiet: true });
  }
}
