import {
  GROUP_SET_LIMITS,
  type GroupEntry,
  type GroupSetBody,
  type RosterStudent,
} from "./types";

// The Student Groups editor's changes (GROUP_WORK_SPEC.md section 7.2), as pure functions over the set's body. Each
// returns a new body and never changes the one it was given, so the editor can compare against what it loaded.

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A short random id for a new group, made in the browser (spec 4.1). */
export function newGroupId(random: () => number = Math.random): string {
  let id = "";
  for (let i = 0; i < 10; i += 1)
    id += ID_CHARS[Math.floor(random() * ID_CHARS.length)];
  return id;
}

/** The groups in their order. */
export function sortedGroups(groups: readonly GroupEntry[]): GroupEntry[] {
  return [...groups].sort((a, b) => a.order - b.order);
}

/** Renumbers the order 0, 1, 2… in the current order, so gaps left by a removed group close up. */
function renumber(groups: readonly GroupEntry[]): GroupEntry[] {
  return sortedGroups(groups).map((g, i) => ({ ...g, order: i }));
}

/** The next free "Group N" name. */
export function nextGroupName(groups: readonly GroupEntry[]): string {
  const taken = new Set(groups.map((g) => g.name.trim().toLowerCase()));
  for (let n = groups.length + 1; ; n += 1) {
    const name = `Group ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/** Adds a group at the end. Refused (the body comes back unchanged) at the 60-group limit. */
export function addGroup(
  body: GroupSetBody,
  id: string = newGroupId(),
  name?: string,
): GroupSetBody {
  if (body.groups.length >= GROUP_SET_LIMITS.groups) return body;
  const group: GroupEntry = {
    id,
    name: name ?? nextGroupName(body.groups),
    order: body.groups.length,
  };
  return { ...body, groups: renumber([...body.groups, group]) };
}

export function renameGroup(
  body: GroupSetBody,
  groupId: string,
  name: string,
): GroupSetBody {
  return {
    ...body,
    groups: body.groups.map((g) => (g.id === groupId ? { ...g, name } : g)),
  };
}

/** Removes a group; its members become unassigned. */
export function removeGroup(body: GroupSetBody, groupId: string): GroupSetBody {
  const memberGroup = Object.fromEntries(
    Object.entries(body.memberGroup).filter(([, gid]) => gid !== groupId),
  );
  return {
    ...body,
    groups: renumber(body.groups.filter((g) => g.id !== groupId)),
    memberGroup,
  };
}

/** Moves a group one place up (-1) or down (+1). Nothing happens at either end. */
export function moveGroup(
  body: GroupSetBody,
  groupId: string,
  step: -1 | 1,
): GroupSetBody {
  const list = sortedGroups(body.groups);
  const from = list.findIndex((g) => g.id === groupId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return body;
  [list[from], list[to]] = [list[to], list[from]];
  return { ...body, groups: list.map((g, i) => ({ ...g, order: i })) };
}

/** Moves a student into a group, or out of every group (null). A group the set doesn't have is ignored. */
export function moveStudent(
  body: GroupSetBody,
  uid: string,
  groupId: string | null,
): GroupSetBody {
  const memberGroup = { ...body.memberGroup };
  if (groupId === null) delete memberGroup[uid];
  else if (body.groups.some((g) => g.id === groupId))
    memberGroup[uid] = groupId;
  else return body;
  return { ...body, memberGroup };
}

/** Each group's members from the roster, in name order. A member no longer on the roster is left out. */
export function membersByGroup(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): Map<string, RosterStudent[]> {
  const out = new Map<string, RosterStudent[]>(
    body.groups.map((g) => [g.id, []]),
  );
  for (const student of roster) {
    const gid = body.memberGroup[student.uid];
    if (gid) out.get(gid)?.push(student);
  }
  for (const list of out.values())
    list.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/** The roster's students who aren't in any group of the set. */
export function unassigned(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): RosterStudent[] {
  const groupIds = new Set(body.groups.map((g) => g.id));
  return roster.filter((s) => !groupIds.has(body.memberGroup[s.uid] ?? ""));
}

export type SetWarning =
  | { kind: "unassigned"; count: number; text: string }
  | { kind: "single"; groupId: string; text: string };

/** The editor's warnings (spec 7.2 and 11.7): students left out, and groups of one (GW4 allows them, with a warning). */
export function setWarnings(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): SetWarning[] {
  const out: SetWarning[] = [];
  const left = unassigned(body, roster).length;
  if (left > 0)
    out.push({
      kind: "unassigned",
      count: left,
      text:
        left === 1
          ? "1 student isn't in a group yet."
          : `${left} students aren't in a group yet.`,
    });
  const members = membersByGroup(body, roster);
  for (const g of sortedGroups(body.groups)) {
    const list = members.get(g.id) ?? [];
    if (list.length === 1)
      out.push({
        kind: "single",
        groupId: g.id,
        text: `${list[0].name} is the only member of ${g.name}.`,
      });
  }
  return out;
}

/** Why the set can't be saved, in plain words; empty when it can. */
/**
 * Why a name won't do for this group, or null when it will: empty, longer than 40 characters, or already another
 * group's name (in any letter case). The Rename group dialog checks it as the person types.
 */
export function groupNameProblem(
  groups: readonly GroupEntry[],
  groupId: string,
  name: string,
): string | null {
  const n = name.trim();
  if (!n) return "Every group needs a name.";
  if (n.length > GROUP_SET_LIMITS.groupName)
    return `"${n}" is longer than ${GROUP_SET_LIMITS.groupName} characters.`;
  const lower = n.toLowerCase();
  if (
    groups.some(
      (g) => g.id !== groupId && g.name.trim().toLowerCase() === lower,
    )
  )
    return `Another group is already called "${n}".`;
  return null;
}

export function setProblems(body: GroupSetBody): string[] {
  const problems: string[] = [];
  const name = body.name.trim();
  if (!name) problems.push("Give the set a name.");
  else if (name.length > GROUP_SET_LIMITS.setName)
    problems.push(
      `The set's name is longer than ${GROUP_SET_LIMITS.setName} characters.`,
    );
  if (body.groups.length > GROUP_SET_LIMITS.groups)
    problems.push(`A set can have at most ${GROUP_SET_LIMITS.groups} groups.`);
  if (Object.keys(body.memberGroup).length > GROUP_SET_LIMITS.members)
    problems.push(
      `A set can hold at most ${GROUP_SET_LIMITS.members} students.`,
    );
  const seen = new Set<string>();
  for (const g of body.groups) {
    const gName = g.name.trim();
    const own = groupNameProblem([], g.id, g.name); // empty or too long
    if (own) problems.push(own);
    else if (seen.has(gName.toLowerCase()))
      problems.push(`Two groups are called "${gName}".`);
    seen.add(gName.toLowerCase());
  }
  return [...new Set(problems)];
}

/**
 * The body as it will be saved: names trimmed, the order renumbered, and members dropped when their group is gone or
 * they are no longer on the roster (left the class or stopped taking the subject: spec section 12). Pass the roster
 * only once it has loaded, or every member would be dropped.
 */
export function cleanBody(
  body: GroupSetBody,
  roster: readonly RosterStudent[],
): GroupSetBody {
  const groups = renumber(
    body.groups.map((g) => ({ ...g, name: g.name.trim() })),
  );
  const ids = new Set(groups.map((g) => g.id));
  const onRoster = new Set(roster.map((s) => s.uid));
  const memberGroup = Object.fromEntries(
    Object.entries(body.memberGroup).filter(
      ([uid, gid]) => ids.has(gid) && onRoster.has(uid),
    ),
  );
  return { name: body.name.trim(), groups, memberGroup };
}

/** How many students' groups differ between two bodies (for the audit entry and the unsaved-changes guard). */
export function movedCount(before: GroupSetBody, after: GroupSetBody): number {
  const uids = new Set([
    ...Object.keys(before.memberGroup),
    ...Object.keys(after.memberGroup),
  ]);
  let n = 0;
  for (const uid of uids)
    if (before.memberGroup[uid] !== after.memberGroup[uid]) n += 1;
  return n;
}

/** Whether the editor has anything unsaved. */
export function hasChanges(before: GroupSetBody, after: GroupSetBody): boolean {
  if (before.name !== after.name || movedCount(before, after) > 0) return true;
  const a = sortedGroups(before.groups);
  const b = sortedGroups(after.groups);
  return (
    a.length !== b.length ||
    a.some((g, i) => g.id !== b[i].id || g.name !== b[i].name)
  );
}
