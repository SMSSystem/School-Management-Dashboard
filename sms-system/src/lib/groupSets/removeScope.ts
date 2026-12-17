import { getDoc, getDocs, query, where } from "firebase/firestore";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { queryClient } from "@/lib/queryClient";
import { deleteGroupSet, type Actor } from "./saveGroupSet";
import type { GroupSetRecord } from "./types";
import { GroupSetsInUseError, scopeInUseMessage } from "./setUseLogic";

// A deleted class, subject or term takes its group sets with it (GROUP_WORK_SPEC.md section 12; owner, 2026-12-15,
// PR W1b). Admins delete those records, and the rules let an admin list the sets by any of the three fields. Each set
// goes the way the list page deletes one (deleteGroupSet): its views first, then the set and an audit entry.

export type ScopeField = "classId" | "subjectId" | "termId";

const SCOPE_WORD: Record<ScopeField, string> = {
  classId: "class",
  subjectId: "subject",
  termId: "term",
};

/**
 * The assignments that still use these sets (PR W2b1): a reusable set's list, and the assignment a set was made for
 * while it exists (one read each). None may be deleted while any is in use (GW24).
 */
async function assignmentsUsing(
  institutionId: string,
  sets: readonly GroupSetRecord[],
): Promise<number> {
  const ids = new Set<string>();
  for (const set of sets) {
    if (set.kind === "reusable")
      (set.assignmentIds ?? []).forEach((id) => ids.add(id));
    else if (set.assignmentId) {
      const a = await getDoc(
        institutionDoc(institutionId, "assignments", set.assignmentId),
      );
      if (a.exists() && a.get("groupWork.setId") === set.id)
        ids.add(set.assignmentId);
    }
  }
  return ids.size;
}

/** Deletes every group set of the class, subject or term. Returns how many went. Throws if any couldn't be deleted. */
export async function removeGroupSetsOf(p: {
  institutionId: string;
  field: ScopeField;
  id: string;
  actor: Actor;
}): Promise<number> {
  const snap = await getDocs(
    query(
      institutionCollection(p.institutionId, "groupSets"),
      where(p.field, "==", p.id),
    ),
  );
  const sets = snap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as GroupSetRecord,
  );
  // Checked for every set before any goes, so a refused delete removes nothing.
  const using = await assignmentsUsing(p.institutionId, sets);
  if (using > 0)
    throw new GroupSetsInUseError(
      scopeInUseMessage(SCOPE_WORD[p.field], using),
    );
  for (const set of sets) {
    await deleteGroupSet({
      institutionId: p.institutionId,
      set,
      actor: p.actor,
    });
  }
  if (!snap.empty)
    void queryClient.invalidateQueries({
      queryKey: ["groupSets", p.institutionId],
    });
  return snap.size;
}
