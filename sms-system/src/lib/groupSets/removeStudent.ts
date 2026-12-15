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
import type { GroupEntry, GroupView } from "./types";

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

/**
 * The group view without the student, and without the parents whose links to them were just deleted. `stillIn` is who
 * the set itself says is left in the group, which wins over a view that may be out of date; their names come from the
 * view where it has them (a save or a rebuild fills in any that are missing).
 */
export function viewWithout(
  view: GroupView,
  uid: string,
  parentIds: readonly string[],
  stillIn?: readonly string[],
): GroupView {
  const names = new Map(
    view.memberIds.map((id, i) => [id, view.memberNames[i] ?? ""] as const),
  );
  const ids = (stillIn ?? view.memberIds).filter((id) => id !== uid);
  const drop = new Set(parentIds);
  return {
    name: view.name,
    memberIds: ids,
    memberNames: ids.map((id) => names.get(id) ?? ""),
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
    const memberGroup = (set?.memberGroup ?? {}) as Record<string, string>;
    const groupId = memberGroup[p.uid];
    if (!groupId) continue;
    // Who is left in the group, from the set itself: the rules check each member view against it.
    const stillIn = Object.entries(memberGroup)
      .filter(([uid, g]) => g === groupId && uid !== p.uid)
      .map(([uid]) => uid);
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
    const groupName =
      (set?.groups as GroupEntry[] | undefined)?.find((g) => g.id === groupId)
        ?.name ??
      view?.name ??
      "";
    const next = view
      ? { ...viewWithout(view, p.uid, p.parentIds, stillIn), name: groupName }
      : null;
    if (next) batch.set(groupViewRef, next);
    await batch.commit();
    // The other members' views carry the group's size, which is one smaller now.
    if (stillIn.length > 0) {
      const failed = await writeViewBatches(
        p.institutionId,
        setRef.id,
        viewBatches({
          groupViews: { write: [], remove: [] },
          memberViews: {
            write: stillIn.map((id) => [
              id,
              { groupId, groupName, memberCount: stillIn.length },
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
