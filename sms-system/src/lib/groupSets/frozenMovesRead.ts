import { getCountFromServer, getDoc } from "firebase/firestore";
import { institutionSubcollection, institutionSubdoc } from "@/lib/paths";
import {
  CANT_CHECK_MESSAGE,
  frozenMoveProblem,
  frozenMoves,
  type FrozenFound,
} from "./frozenMoves";
import { setAssignmentIds } from "./setUseLogic";
import type { GroupSetBody, GroupSetRecord } from "./types";

// The reads behind GW21 (frozenMoves.ts, PR W2b1). For each assignment using the set: one read per student who joins a
// group, and one per group someone leaves. A read the viewer isn't allowed (another teacher's assignment) refuses the
// save, as it can't be checked.

async function foundFor(
  institutionId: string,
  assignmentId: string,
  joined: readonly string[],
  leftGroups: readonly string[],
): Promise<FrozenFound> {
  const [solo, groups] = await Promise.all([
    Promise.all(
      joined.map((uid) =>
        getDoc(
          institutionSubdoc(
            institutionId,
            "assignments",
            assignmentId,
            "submissions",
            uid,
          ),
        ),
      ),
    ),
    Promise.all(
      leftGroups.map((g) =>
        getDoc(
          institutionSubdoc(
            institutionId,
            "assignments",
            assignmentId,
            "groupSubmissions",
            g,
          ),
        ),
      ),
    ),
  ]);
  return {
    alone: new Set(solo.filter((s) => s.exists()).map((s) => s.id)),
    groupMembers: new Map(
      groups
        .filter((g) => g.exists())
        .map((g) => [g.id, (g.get("memberIds") as string[] | undefined) ?? []]),
    ),
  };
}

/** Why the editor's changes can't be saved under GW21, or null. */
export async function checkFrozenMoves(p: {
  institutionId: string;
  loaded: GroupSetRecord;
  next: GroupSetBody;
  studentName: (uid: string) => string;
}): Promise<string | null> {
  const moves = frozenMoves(p.loaded.memberGroup, p.next.memberGroup);
  if (moves.joined.length === 0 && moves.left.length === 0) return null;
  const leftGroups = [...new Set(moves.left.map((m) => m.groupId))];
  const groupName = (id: string) =>
    p.loaded.groups.find((g) => g.id === id)?.name ?? "A group";
  for (const assignmentId of setAssignmentIds(p.loaded)) {
    let found: FrozenFound;
    try {
      found = await foundFor(
        p.institutionId,
        assignmentId,
        moves.joined,
        leftGroups,
      );
    } catch (err) {
      // Not allowed to read that assignment's work; any other failure is a lost connection, and the save says so.
      if ((err as { code?: string } | null)?.code === "permission-denied")
        return CANT_CHECK_MESSAGE;
      throw err;
    }
    const problem = frozenMoveProblem(moves, found, p.studentName, groupName);
    if (problem) return problem;
  }
  return null;
}

/** How many groups have handed in work for the assignments using the set: one count per assignment. */
export async function submittedGroupCount(
  institutionId: string,
  set: GroupSetRecord,
): Promise<number> {
  const counts = await Promise.all(
    setAssignmentIds(set).map((a) =>
      getCountFromServer(
        institutionSubcollection(
          institutionId,
          "assignments",
          a,
          "groupSubmissions",
        ),
      )
        .then((c) => c.data().count)
        .catch(() => 0),
    ),
  );
  return counts.reduce((sum, n) => sum + n, 0);
}
