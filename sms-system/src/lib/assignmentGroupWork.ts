import { oneOffSetId } from "@/lib/groupSets/setUseLogic";

// The assignment form's Group assignment choice (GROUP_WORK_SPEC.md section 8, PR W2b1), with no screen or database:
// its starting values, its check, and what a save must write. The set picker offers the class, subject and term's
// sets and "New set for this assignment only" (NEW_SET), which is made in the save's batch with a fixed id.

export type GradeMode = "shared" | "individual";

/** The picker's value for a new set for this assignment only. */
export const NEW_SET = "new";

/** What the form holds. */
export type GroupWorkChoice = {
  on: boolean;
  setId: string;
  gradeMode: GradeMode;
};

/** What the assignment stores, when it is a group assignment. */
export type StoredGroupWork =
  | { setId: string; gradeMode: GradeMode }
  | undefined;

/** The form's starting values: the assignment's own, or off with a shared grade. */
export function groupWorkDefaults(stored: StoredGroupWork): {
  groupWork: boolean;
  groupSetId: string;
  gradeMode: GradeMode;
} {
  return {
    groupWork: !!stored,
    groupSetId: stored?.setId ?? "",
    gradeMode: stored?.gradeMode ?? "shared",
  };
}

/** Why the choice can't be saved, or null. */
export function groupWorkProblem(
  choice: GroupWorkChoice,
  gradingMode: string,
): string | null {
  if (!choice.on) return null;
  if (gradingMode !== "gradebook")
    return "Group assignments always go into the Gradebook.";
  if (!choice.setId)
    return "Choose a group set, or a new set for this assignment only.";
  return null;
}

/** What a save writes for the choice. */
export type GroupWorkPlan = {
  /** The assignment's groupWork: the new value, "remove" to clear it, or null to leave it alone. */
  field: { setId: string; gradeMode: GradeMode } | "remove" | null;
  /** Make the empty set for this assignment only, in the save's batch. */
  makeOneOff: boolean;
  /** The reusable set to list this assignment on. */
  addTo: string | null;
  /** The reusable set to take it off. */
  removeFrom: string | null;
  /** This assignment's own set, no longer used: deleted once the save is done. */
  dropOneOff: string | null;
};

/** What saving the choice writes, from what the assignment stores now (nothing for a new one). */
export function planGroupWork(
  assignmentId: string,
  stored: StoredGroupWork,
  choice: GroupWorkChoice,
): GroupWorkPlan {
  const own = oneOffSetId(assignmentId);
  const target = choice.on
    ? choice.setId === NEW_SET
      ? own
      : choice.setId
    : null;
  const before = stored?.setId ?? null;
  const changed = target !== before;
  return {
    field: target
      ? { setId: target, gradeMode: choice.gradeMode }
      : before
        ? "remove"
        : null,
    makeOneOff: target === own && changed,
    addTo: target && target !== own && changed ? target : null,
    removeFrom: before && before !== own && changed ? before : null,
    dropOneOff: before === own && changed ? own : null,
  };
}
