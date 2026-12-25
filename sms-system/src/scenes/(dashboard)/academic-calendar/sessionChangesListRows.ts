import {
  changeText,
  isTbd,
  LEFTOVER_TEXT,
  leftoverReason,
  listOrder,
  type LeftoverReason,
  type ListedChange,
} from "@/lib/sessions/blockList";

// The rows of a time block's Session changes list (SessionChangesDialog.tsx, PR SC-D2): names, what happened, who,
// whether the original date later got a saved register, and why a leftover may be deleted. Pure, for the tests.

export type ListRow = {
  change: ListedChange;
  subjectName: string;
  className: string;
  what: string;
  /** A postponed session still waiting for a date: `what` ends in "TBD", which the row marks up for screen readers. */
  tbd: boolean;
  by: string | null;
  savedAfter: boolean;
  /** Why the change no longer applies (it may be deleted), or null. */
  leftover: string | null;
  /** The same reason as a key: a class taken off its subject also resets that class's run-past assignments. */
  leftoverKind: LeftoverReason | null;
};

type Named = { id: string; name: string };

/** Who sees a block's list (SC25): institution admins act, a spectator reads, a super admin doesn't see it. */
export function sessionListAccess(
  role: string | null | undefined,
): "manage" | "read" | "none" {
  if (role === "institution_admin") return "manage";
  return role === "spectator" ? "read" : "none";
}

/** A subject's or class's name; "Deleted …" once the list is known not to have it, "…" while it loads. */
function nameOf(
  list: readonly Named[],
  id: string,
  gone: string,
  known: boolean,
): string {
  return list.find((x) => x.id === id)?.name ?? (known ? gone : "…");
}

export function listRows(
  changes: readonly ListedChange[],
  subjects: readonly (Named & {
    classScope?: "institution" | "class";
    classIds?: string[];
  })[],
  classes: readonly (Named & { termId?: string })[],
  savedIds: readonly string[],
  /** False while the subjects or classes are loading: no row counts as a leftover until both are in. */
  known = true,
): ListRow[] {
  return listOrder(changes).map((change) => {
    const reason = known ? leftoverReason(change, subjects, classes) : null;
    return {
      change,
      subjectName: nameOf(subjects, change.subjectId, "Deleted subject", known),
      className: nameOf(classes, change.classId, "Deleted class", known),
      what: changeText(change),
      tbd: isTbd(change),
      by: change.createdByName || null,
      savedAfter: savedIds.includes(change.id),
      leftover: reason ? LEFTOVER_TEXT[reason] : null,
      leftoverKind: reason,
    };
  });
}
