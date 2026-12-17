// GW21 in the Student Groups editor (GROUP_WORK_SPEC.md sections 2.6 and 5, PR W2b1), with no database: a student who
// has handed in an assignment's work alone can't join a group for it, and a member of a group that has handed it in
// can't leave. frozenMovesRead.ts reads the submissions for the moves found here.

/**
 * The moves that may break GW21: students who join a group (from none or from another group: a student who joined a
 * group after it submitted hands in alone, and still can't be moved into another), and students who leave a group.
 */
export type FrozenMoves = {
  joined: string[];
  left: { uid: string; groupId: string }[];
};

export function frozenMoves(
  before: Readonly<Record<string, string>>,
  after: Readonly<Record<string, string>>,
): FrozenMoves {
  const uids = new Set([...Object.keys(before), ...Object.keys(after)]);
  const joined: string[] = [];
  const left: FrozenMoves["left"] = [];
  for (const uid of uids) {
    const from = before[uid];
    const to = after[uid];
    if (from === to) continue;
    if (to) joined.push(uid);
    if (from) left.push({ uid, groupId: from });
  }
  return { joined, left };
}

/** What the reads found for one assignment: who handed in alone, and each submitted group's frozen members. */
export type FrozenFound = {
  alone: ReadonlySet<string>;
  groupMembers: ReadonlyMap<string, readonly string[]>;
};

/** The first refused move's message, or null when every move is allowed. */
export function frozenMoveProblem(
  moves: FrozenMoves,
  found: FrozenFound,
  studentName: (uid: string) => string,
  groupName: (groupId: string) => string,
): string | null {
  const alone = moves.joined.find((uid) => found.alone.has(uid));
  if (alone)
    return `${studentName(alone)} has already handed in this work alone, so they can't join a group for it.`;
  // A student who joined after the group submitted isn't one of its members, so they may leave.
  const leaver = moves.left.find((m) =>
    found.groupMembers.get(m.groupId)?.includes(m.uid),
  );
  if (leaver)
    return `${groupName(leaver.groupId)} has already handed in this work, so ${studentName(leaver.uid)} can't leave it.`;
  return null;
}

/** The editor's note on a set in use: how many groups have handed in work for its assignments. */
export function submittedGroupsNote(n: number): string | null {
  if (n <= 0) return null;
  const groups = n === 1 ? "1 group has" : `${n} groups have`;
  return `${groups} already submitted for an assignment using this set. Their members won't change.`;
}

export const CANT_CHECK_MESSAGE =
  "This set is used by an assignment you can't check. Ask its teacher or an admin to make this change.";
