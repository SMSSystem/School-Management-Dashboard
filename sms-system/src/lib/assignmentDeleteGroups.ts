import {
  collection,
  getDocs,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "./firebase";
import { institutionSubcollection } from "./paths";
import { deleteGroupSet, readSet, type Actor } from "./groupSets/saveGroupSet";
import type { GroupSetRecord } from "./groupSets/types";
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

/** The assignment's set, read before the assignment is deleted: what that delete must do to it (PR W2b1). */
export type SetFollowUp = {
  unlist: string | null;
  ownSet: GroupSetRecord | null;
};

export async function setFollowUp(p: {
  institutionId: string;
  assignmentId: string;
  setId?: string;
}): Promise<SetFollowUp> {
  const set = p.setId ? await readSet(p.institutionId, p.setId) : null;
  if (!set) return { unlist: null, ownSet: null };
  if (set.kind === "assignment")
    return {
      unlist: null,
      ownSet: set.assignmentId === p.assignmentId ? set : null,
    };
  // A reusable set lists the assignments that use it; the assignment's own delete batch takes it off.
  const listed = set.assignmentIds ?? [];
  return {
    unlist: listed.includes(p.assignmentId) ? set.id : null,
    ownSet: null,
  };
}

/**
 * Deletes the assignment's set when it was made for this assignment only, with its views and an audit entry. It runs
 * once the assignment is gone: the rules refuse deleting such a set while its assignment still uses it.
 */
export async function removeAssignmentOnlySet(p: {
  institutionId: string;
  ownSet: GroupSetRecord | null;
  actor: Actor;
}): Promise<void> {
  if (p.ownSet)
    await deleteGroupSet({
      institutionId: p.institutionId,
      set: p.ownSet,
      actor: p.actor,
    });
}
