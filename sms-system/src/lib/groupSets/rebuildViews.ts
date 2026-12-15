import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { buildAuditEntry } from "@/lib/auditEntry";
import {
  GroupSetConflictError,
  parentLinks,
  readSet,
  viewBatches,
  writeViewBatches,
  type Actor,
  type ViewOp,
} from "./saveGroupSet";
import { cleanBody } from "./setPlanner";
import { buildGroupViews, buildMemberViews, changedViews } from "./views";
import type {
  GroupSetBody,
  GroupSetRecord,
  GroupView,
  MemberView,
  RosterStudent,
} from "./types";

// Rebuild group details (GROUP_WORK_SPEC.md 7.4, PR W1b). When the views disagree with the set (a view batch that
// failed and was never retried, or a student who left the class), this rewrites them from the set. The editor offers
// it when its count check finds a difference (owner, 2026-12-15: detected in the editor, not on the list).

export type ViewCounts = { groupViews: number; memberViews: number };

/** The members the set lists who are no longer on the roster (left the class or stopped taking the subject). */
export function formerMembers(
  set: GroupSetBody,
  roster: readonly RosterStudent[],
): string[] {
  const on = new Set(roster.map((s) => s.uid));
  return Object.keys(set.memberGroup).filter((uid) => !on.has(uid));
}

/** Whether the views look out of step: a count that doesn't match the set, or a member who left the roster. */
export function needsRebuild(
  set: GroupSetBody,
  roster: readonly RosterStudent[],
  counts: ViewCounts,
): boolean {
  const kept = cleanBody(set, roster);
  return (
    formerMembers(set, roster).length > 0 ||
    counts.groupViews !== kept.groups.length ||
    counts.memberViews !== Object.keys(kept.memberGroup).length
  );
}

/** The writes and deletes that make the stored views equal the ones the set (and its members' parents) call for. */
export function viewDiff(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
  parentsOf: ReadonlyMap<string, readonly string[]>,
  stored: {
    groupViews: ReadonlyMap<string, GroupView>;
    memberViews: ReadonlyMap<string, MemberView>;
  },
) {
  // Stored views are compared field by field in a fixed shape (and parents in order), so key order can't matter.
  const normal = (views: ReadonlyMap<string, GroupView>) =>
    new Map(
      [...views].map(([id, v]) => [
        id,
        {
          name: v.name,
          memberIds: v.memberIds,
          memberNames: v.memberNames,
          parentIds: [...v.parentIds].sort(),
        },
      ]),
    );
  const memberNormal = (views: ReadonlyMap<string, MemberView>) =>
    new Map(
      [...views].map(([id, v]) => [
        id,
        {
          groupId: v.groupId,
          groupName: v.groupName,
          memberCount: v.memberCount,
        },
      ]),
    );
  return {
    groupViews: changedViews(
      normal(stored.groupViews),
      normal(buildGroupViews(body, roster, parentsOf)),
    ),
    memberViews: changedViews(
      memberNormal(stored.memberViews),
      memberNormal(buildMemberViews(body, roster)),
    ),
  };
}

const setRefOf = (institutionId: string, setId: string) =>
  institutionDoc(institutionId, "groupSets", setId);

/** Takes students who left the roster out of the set, with the same conflict check as a save. */
async function dropFormerMembers(
  institutionId: string,
  set: GroupSetRecord,
  clean: GroupSetBody,
  gone: number,
  actor: Actor,
): Promise<void> {
  const ref = setRefOf(institutionId, set.id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data();
    const same =
      current?.updatedAt instanceof Timestamp &&
      current.updatedAt.isEqual(set.updatedAt);
    if (!snap.exists() || !same)
      throw new GroupSetConflictError(String(current?.updatedByName ?? ""));
    tx.update(ref, {
      memberGroup: clean.memberGroup,
      updatedBy: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    });
    tx.set(
      doc(institutionCollection(institutionId, "audit_log")),
      buildAuditEntry({
        institutionId,
        eventType: "group_set_edit",
        detail: `Group set "${set.name}" rebuilt: ${gone === 1 ? "1 student" : `${gone} students`} who left the class taken out`,
        targetUid: set.id,
        targetName: set.name,
        performedBy: actor.uid,
        performedByName: actor.name,
      }),
    );
  });
}

/**
 * Rewrites a set's views from the set: first it reads the set and stops if anyone saved it since the editor loaded it
 * (the views would be rebuilt from old membership), then the set loses any member who left the roster, then both view
 * collections are read and only what differs is written or deleted, in batches of 8. Returns the batches that failed.
 */
export async function rebuildGroupSet(p: {
  institutionId: string;
  set: GroupSetRecord;
  roster: readonly RosterStudent[];
  actor: Actor;
}): Promise<ViewOp[][]> {
  const { institutionId, set, roster, actor } = p;
  const fresh = await readSet(institutionId, set.id);
  const same =
    fresh?.updatedAt instanceof Timestamp &&
    fresh.updatedAt.isEqual(set.updatedAt);
  if (!fresh || !same)
    throw new GroupSetConflictError(String(fresh?.updatedByName ?? ""));
  const clean = cleanBody(set, roster);
  const gone = formerMembers(set, roster).length;
  if (gone > 0) await dropFormerMembers(institutionId, set, clean, gone, actor);
  const ref = setRefOf(institutionId, set.id);
  const [groupSnap, memberSnap] = await Promise.all([
    getDocs(collection(ref, "groupViews")),
    getDocs(collection(ref, "memberViews")),
  ]);
  const stored = {
    groupViews: new Map(
      groupSnap.docs.map((d) => [d.id, d.data() as GroupView] as const),
    ),
    memberViews: new Map(
      memberSnap.docs.map((d) => [d.id, d.data() as MemberView] as const),
    ),
  };
  const parents = await parentLinks(
    institutionId,
    Object.keys(clean.memberGroup),
  );
  const diff = viewDiff(clean, roster, parents, stored);
  return writeViewBatches(institutionId, set.id, viewBatches(diff));
}
