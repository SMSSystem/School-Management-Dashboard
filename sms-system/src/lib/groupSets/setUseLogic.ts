import type { GroupSet } from "./types";

// The words and checks of a set's use by assignments (GROUP_WORK_SPEC.md GW24, PR W2b1), with no database, so the
// set's save and delete (saveGroupSet.ts), the list page and the assignment form share them. setUse.ts writes the
// lists.

/** The id of the set made for one assignment only. */
export const oneOffSetId = (assignmentId: string) => `a_${assignmentId}`;

/** The assignments using a set: its list, or the one it was made for. */
export function setAssignmentIds(
  set: Pick<GroupSet, "kind" | "assignmentId" | "assignmentIds">,
): string[] {
  if (set.kind === "assignment")
    return set.assignmentId ? [set.assignmentId] : [];
  return set.assignmentIds ?? [];
}

const assignments = (n: number) =>
  n === 1 ? "1 assignment" : `${n} assignments`;

/** "Used by {n} assignments", or null when none uses it. */
export function usedByText(n: number): string | null {
  return n > 0 ? `Used by ${assignments(n)}` : null;
}

/** Why a reusable set in use can't be deleted (spec 7.1). */
export function setInUseMessage(n: number): string {
  return `Used by ${assignments(n)}. Remove it from them first.`;
}

/** Why the set's Delete is off on its card, or null: a set for one assignment goes with it, a reusable one in use stays. */
export function setDeleteNote(
  set: Pick<GroupSet, "kind" | "assignmentId" | "assignmentIds">,
): string | null {
  // A set for one assignment may be deleted once its assignment no longer uses it (deleteGroupSet checks), so a set
  // left behind by a failed clean-up can still go.
  if (set.kind === "assignment") return null;
  const using = setAssignmentIds(set).length;
  return using > 0 ? setInUseMessage(using) : null;
}

/** A set for one assignment, on its card. */
export const ONE_OFF_SET_NOTE = "Made for one assignment; deleted with it.";

/** Why a set for one assignment can't be deleted yet. */
export const ONE_OFF_IN_USE_MESSAGE =
  "This set belongs to an assignment that still uses it. It goes when that assignment is deleted.";

/** Why a teacher can't delete a set for one assignment whose assignment they can't read (gone, or another teacher's). */
export const ONE_OFF_CANT_CHECK_MESSAGE =
  "This set's assignment can't be checked from your account. Ask an admin to delete it.";

/** A delete refused because group sets are in use; its message is shown as it is. */
export class GroupSetsInUseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GroupSetsInUseError";
  }
}

/** Why a class, subject or term with sets in use can't be deleted. */
export function scopeInUseMessage(what: string, n: number): string {
  return `This ${what} has group sets used by ${assignments(n)}. Delete those assignments first.`;
}
