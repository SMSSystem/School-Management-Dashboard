import { doc, getDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  addDirectoryBrandUpdate,
  changedBrand,
} from "@/lib/directoryBrandSync";
import { profileUpdate, type WizardData } from "@/lib/institutionProfileLogic";

// Every read and write of the institution profile page (scenes/(dashboard)/institution-profile): the saved
// institution document, the calendar-mode choice, and saving the finished profile. The page keeps the
// messages that follow a failure; the reads and writes are moved as they were.

/** The institution document's data, or null when there is none. */
export async function fetchInstitutionDoc(
  institutionId: string,
): Promise<Record<string, unknown> | null> {
  const snap = await getDoc(doc(db, "institutions", institutionId));
  return snap.exists() ? snap.data() : null;
}

/** The one-time calendar-mode choice, written at once so a refresh mid-wizard cannot lose it. */
export async function setCalendarMode(
  institutionId: string,
  mode: "academic_year" | "custom",
): Promise<void> {
  await updateDoc(doc(db, "institutions", institutionId), {
    calendarMode: mode,
  });
}

export async function saveInstitutionProfile({
  institutionId,
  uid,
  currentName,
  currentLogoUrl,
  data,
}: {
  institutionId: string;
  uid: string | null;
  currentName: string | undefined;
  currentLogoUrl: string | null | undefined;
  data: WizardData;
}): Promise<void> {
  // The public login/register directory keeps its own copy of the name and
  // logo, so a changed name or logo is written to both documents in one batch
  // (a failure on the second alone would leave the login page showing the old
  // one). The entry is read only when one of them changed, and only an entry
  // that already exists is updated (lib/directoryBrandSync.ts).
  const update = profileUpdate(data);
  const batch = writeBatch(db);
  await addDirectoryBrandUpdate(
    batch,
    institutionId,
    changedBrand(
      { name: currentName, logoUrl: currentLogoUrl },
      { name: update.name, logoUrl: update.logoUrl },
    ),
    uid,
  );
  batch.update(doc(db, "institutions", institutionId), update);
  await batch.commit();
}
