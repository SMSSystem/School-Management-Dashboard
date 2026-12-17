import type { GroupSubmissionDocument } from "@/types/assessment";
import type { GroupSetRecord } from "@/lib/groupSets/types";
import type { RosterStudent } from "@/lib/assignmentDetailLogic";

// The staff roster of a group assignment (GROUP_WORK_SPEC.md section 8, PR W2b1), with no database: one row per
// group, then the students in no group, who hand in alone as before (GW13). A group that has handed in work keeps the
// members frozen at its first hand-in (GW7); a student put in the group after that "joined after the group submitted".

export type GroupSubmission = GroupSubmissionDocument & { id: string };

type Person = { uid: string; name: string };

export type GroupRow = {
  groupId: string;
  name: string;
  members: Person[];
  /** In the set's group now, but not one of the frozen members: graded on their own (spec section 5). */
  joinedAfter: Person[];
  submission: GroupSubmission | null;
  /** "Submitted by {name}" on the last hand-in. */
  submittedByName: string | null;
};

const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);

export function buildGroupRoster(
  set: Pick<GroupSetRecord, "groups" | "memberGroup">,
  roster: readonly RosterStudent[],
  submissions: Readonly<Record<string, GroupSubmission>>,
): { groups: GroupRow[]; alone: RosterStudent[] } {
  const names = new Map(roster.map((s) => [s.uid, s.name]));
  const person = (uid: string): Person => ({
    uid,
    name: names.get(uid) ?? "A former student",
  });
  const inSetGroup = (groupId: string) =>
    Object.entries(set.memberGroup)
      .filter(([, g]) => g === groupId)
      .map(([uid]) => uid)
      .filter((uid) => names.has(uid));
  const counted = new Set<string>();
  const groups = [...set.groups]
    .sort((a, b) => a.order - b.order)
    .map((g): GroupRow => {
      const submission = submissions[g.id] ?? null;
      const now = inSetGroup(g.id);
      const frozen = submission ? submission.memberIds : now;
      frozen.forEach((uid) => counted.add(uid));
      return {
        groupId: g.id,
        name: submission?.groupName ?? g.name,
        members: frozen.map(person).sort(byName),
        joinedAfter: submission
          ? now
              .filter((uid) => !frozen.includes(uid))
              .map(person)
              .sort(byName)
          : [],
        submission,
        submittedByName: submission
          ? person(submission.submittedBy).name
          : null,
      };
    });
  // A student who joined a group after it submitted hands in alone for this assignment.
  groups.forEach((g) => g.joinedAfter.forEach((p) => counted.delete(p.uid)));
  return { groups, alone: roster.filter((s) => !counted.has(s.uid)) };
}

/** Whether a group submission's parents differ from its group view's (staff may bring them in line, W2a's rule). */
export function parentsDiffer(
  stored: readonly string[],
  view: readonly string[],
): boolean {
  if (stored.length !== view.length) return true;
  const set = new Set(stored);
  return view.some((p) => !set.has(p));
}
