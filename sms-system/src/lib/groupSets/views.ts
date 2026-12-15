import { membersByGroup } from "./setPlanner";
import type {
  GroupSetBody,
  GroupView,
  MemberView,
  RosterStudent,
} from "./types";

// The views students and parents read (GROUP_WORK_SPEC.md section 4.2), built from the set. Rules can't hide part of a
// document, so the set (every member's name) stays with staff and these small copies go to the people who may see
// them: a group's members read its group view (names), a student and their parents read the member view (the group's
// name and size only, GW14).

/** One group view per group, from the set, the roster (names) and the members' parent links. */
export function buildGroupViews(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
  parentsOf: ReadonlyMap<string, readonly string[]>,
): Map<string, GroupView> {
  const members = membersByGroup(body, roster);
  const out = new Map<string, GroupView>();
  for (const g of body.groups) {
    const list = members.get(g.id) ?? [];
    const parentIds = [
      ...new Set(list.flatMap((s) => parentsOf.get(s.uid) ?? [])),
    ].sort();
    out.set(g.id, {
      name: g.name,
      memberIds: list.map((s) => s.uid),
      memberNames: list.map((s) => s.name),
      parentIds,
    });
  }
  return out;
}

/** One member view per student in a group. */
export function buildMemberViews(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): Map<string, MemberView> {
  const members = membersByGroup(body, roster);
  const out = new Map<string, MemberView>();
  for (const g of body.groups) {
    const list = members.get(g.id) ?? [];
    for (const s of list)
      out.set(s.uid, {
        groupId: g.id,
        groupName: g.name,
        memberCount: list.length,
      });
  }
  return out;
}

const sameView = (a: object, b: object) =>
  JSON.stringify(a) === JSON.stringify(b);

export type ViewChanges<V> = { write: [string, V][]; remove: string[] };

/** The views to write (new or different) and to delete (no longer wanted), so a save touches only what changed. */
export function changedViews<V extends object>(
  before: ReadonlyMap<string, V>,
  after: ReadonlyMap<string, V>,
): ViewChanges<V> {
  const write: [string, V][] = [];
  for (const [id, view] of after) {
    const old = before.get(id);
    if (!old || !sameView(old, view)) write.push([id, view]);
  }
  const remove = [...before.keys()].filter((id) => !after.has(id));
  return { write, remove };
}

/**
 * The roster plus any member the set still lists who has left it (no name known). Used for the set as it was loaded,
 * so the views of a student who left the class count as written, and a save that drops them deletes their views.
 */
function rosterWithFormerMembers(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): RosterStudent[] {
  const known = new Set(roster.map((s) => s.uid));
  const former = Object.keys(body.memberGroup)
    .filter((uid) => !known.has(uid))
    .map((uid) => ({ uid, name: "" }));
  return [...roster, ...former];
}

export type ViewPlan = {
  groupViews: ViewChanges<GroupView>;
  memberViews: ViewChanges<MemberView>;
  /** The members of the groups whose view is written: their parent links are read before the views are built. */
  needParentsFor: string[];
};

/**
 * What a save must write beside the set. The views as loaded are taken to match the set as loaded (Rebuild group
 * details, PR W1b, repairs them when they don't). Parent links aren't compared: they are read only for the groups
 * that change, and filled in by `withParents`.
 */
export function planViews(
  before: GroupSetBody | null,
  after: GroupSetBody,
  roster: readonly RosterStudent[],
): ViewPlan {
  const none = new Map<string, readonly string[]>();
  const beforeRoster = before ? rosterWithFormerMembers(before, roster) : [];
  const groupViews = changedViews(
    before ? buildGroupViews(before, beforeRoster, none) : new Map(),
    buildGroupViews(after, roster, none),
  );
  const memberViews = changedViews(
    before ? buildMemberViews(before, beforeRoster) : new Map(),
    buildMemberViews(after, roster),
  );
  const needParentsFor = groupViews.write.flatMap(([, v]) => v.memberIds);
  return { groupViews, memberViews, needParentsFor };
}

/** The group views to write, with each one's parent links filled in. */
export function withParents(
  writes: readonly [string, GroupView][],
  parentsOf: ReadonlyMap<string, readonly string[]>,
): [string, GroupView][] {
  return writes.map(([id, v]) => [
    id,
    {
      ...v,
      parentIds: [
        ...new Set(v.memberIds.flatMap((uid) => parentsOf.get(uid) ?? [])),
      ].sort(),
    },
  ]);
}
