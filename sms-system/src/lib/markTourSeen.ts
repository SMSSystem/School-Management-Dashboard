import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

/** Records that this person finished or skipped a walkthrough, so it is not offered again. */
export async function markTourSeen(uid: string, tourName: string) {
  // Called without await when a tour ends (App.tsx), so a failed write must not become an unhandled error. A missed
  // write only means the tour isn't marked done: a page tour never starts by itself, and the onboarding tour is
  // offered again at the next sign-in.
  await updateDoc(doc(db, "users", uid), {
    [`toursCompleted.${tourName}`]: true,
  }).catch(() => {});
}
