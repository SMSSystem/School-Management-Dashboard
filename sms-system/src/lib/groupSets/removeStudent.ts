import {
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection } from "@/lib/paths";
import { viewBatches, writeViewBatches, type Actor } from "./saveGroupSet";
import type { GroupView } from "./types";

// Deleting a student takes them out of every group set (GROUP_WORK_SPEC.md section 12, PR W1a). Their entry in the
// set's memberGroup map goes, their member view is deleted, and their group's view loses them. One small batch per
// set, so the rules' lookups stay well under the limit.

/** The sets that list the student: memberGroup.<uid> holds a group id, and every group id is a non-empty string. */
export async function findStudentGroupSets(
  institutionId: string,
  uid: string,
): Promise<DocumentReference[]> {
  const snap = await getDocs(
    query(
      institutionCollection(institutionId, "groupSets"),
      where(new FieldPath("memberGroup", uid), ">", ""),
    ),
  );
  return snap.docs.map((d) => d.ref);
}

/** The group view without the student, and without the parents whose links to them were just deleted. */
export function viewWithout(
  view: GroupView,
  uid: string,
  parentIds: readonly string[],
): GroupView {
  const keep = view.memberIds
    .map((id, i) => [id, view.memberNames[i] ?? ""] as const)
    .filter(([id]) => id !== uid);
  const drop = new Set(parentIds);
  return {
    name: view.name,
    memberIds: keep.map(([id]) => id),
    memberNames: keep.map(([, name]) => name),
    parentIds: view.parentIds.filter((p) => !drop.has(p)),
  };
}

/**
 * Takes the student out of each set, read again now rather than taken from the dialog's plan. `parentIds` are the
 * parents whose links to the student were deleted; a parent of a brother or sister in the same group is put back the
 * next time the set is saved or its details rebuilt.
 */
export async function removeStudentFromGroupSets(p: {
  institutionId: string;
  uid: string;
  parentIds: readonly string[];
  actor: Actor;
}): Promise<void> {
  for (const setRef of await findStudentGroupSets(p.institutionId, p.uid)) {
    const set = (await getDoc(setRef)).data();
    const groupId = (set?.memberGroup as Record<string, string> | undefined)?.[
      p.uid
    ];
    if (!groupId) continue;
    const batch = writeBatch(db);
    batch.update(setRef, {
      [`memberGroup.${p.uid}`]: deleteField(),
      updatedBy: p.actor.uid,
      updatedByName: p.actor.name,
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(setRef, "memberViews", p.uid));
    const groupViewRef = doc(setRef, "groupViews", groupId);
    const view = (await getDoc(groupViewRef)).data() as GroupView | undefined;
    const next = view ? viewWithout(view, p.uid, p.parentIds) : null;
    if (next) batch.set(groupViewRef, next);
    await batch.commit();
    // The other members' views carry the group's size, which is one smaller now.
    if (next) {
      const failed = await writeViewBatches(
        p.institutionId,
        setRef.id,
        viewBatches({
          groupViews: { write: [], remove: [] },
          memberViews: {
            write: next.memberIds.map((id) => [
              id,
              {
                groupId,
                groupName: next.name,
                memberCount: next.memberIds.length,
              },
            ]),
            remove: [],
          },
        }),
      );
      if (failed.length > 0)
        throw new Error(
          "Some group details weren't updated. Try deleting again.",
        );
    }
  }
}
