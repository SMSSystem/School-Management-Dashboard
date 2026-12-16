import {
  collection,
  getDocs,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "./firebase";
import { institutionSubcollection } from "./paths";
import { deleteGroupSet, readSet, type Actor } from "./groupSets/saveGroupSet";
import { removeSubmissionUploads } from "./submissionUpload/uploadCleanup";

// The group side of deleting an assignment (GROUP_WORK_SPEC.md sections 4.4 and 14, PR W2a), run by
// assignmentDelete.ts before its own batches: every group's uploads (with the bytes off the space counters, one group
// at a time) and gate, then the group submissions, their attempts and the group tombstones go in its batches. A
// group's first upload has no submission until it commits, so every group of the assignment's set is checked too. A
// set made for this assignment only goes with it; a reusable set stays.

const groupCollection = (
  institutionId: string,
  assignmentId: string,
  name: "groupSubmissions" | "groupSubmissionTombstones",
) => institutionSubcollection(institutionId, "assignments", assignmentId, name);

/** The groups' uploads removed; returns the documents to delete in the batches, and how many groups had submitted. */
export async function removeGroupWork(p: {
  institutionId: string;
  assignmentId: string;
  setId?: string;
}): Promise<{ refs: DocumentReference[]; submitted: number }> {
  const [submissions, tombstones, set] = await Promise.all([
    getDocs(
      groupCollection(p.institutionId, p.assignmentId, "groupSubmissions"),
    ),
    getDocs(
      groupCollection(
        p.institutionId,
        p.assignmentId,
        "groupSubmissionTombstones",
      ),
    ),
    p.setId ? readSet(p.institutionId, p.setId) : Promise.resolve(null),
  ]);
  const attempts = await Promise.all(
    submissions.docs.map((s) => getDocs(collection(s.ref, "attempts"))),
  );
  const groupIds = new Set([
    ...submissions.docs.map((s) => s.id),
    ...(set?.groups ?? []).map((g) => g.id),
  ]);
  for (const groupId of groupIds) {
    await removeSubmissionUploads(db, {
      institutionId: p.institutionId,
      assignmentId: p.assignmentId,
      studentId: "",
      groupId,
    });
  }
  return {
    refs: [
      ...attempts.flatMap((a) => a.docs.map((d) => d.ref)),
      ...submissions.docs.map((d) => d.ref),
      ...tombstones.docs.map((d) => d.ref),
    ],
    submitted: submissions.size,
  };
}

/** Deletes the assignment's set when it was made for this assignment only, with its views and an audit entry. */
export async function removeAssignmentOnlySet(p: {
  institutionId: string;
  assignmentId: string;
  setId?: string;
  actor: Actor;
}): Promise<void> {
  if (!p.setId) return;
  const set = await readSet(p.institutionId, p.setId);
  if (set?.kind !== "assignment" || set.assignmentId !== p.assignmentId) return;
  await deleteGroupSet({ institutionId: p.institutionId, set, actor: p.actor });
}
