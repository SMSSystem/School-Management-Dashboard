import { getDocs, query, where } from "firebase/firestore";
import { institutionCollection } from "@/lib/paths";
import { queryClient } from "@/lib/queryClient";
import { deleteGroupSet, type Actor } from "./saveGroupSet";
import type { GroupSetRecord } from "./types";

// A deleted class, subject or term takes its group sets with it (GROUP_WORK_SPEC.md section 12; owner, 2026-12-15,
// PR W1b). Admins delete those records, and the rules let an admin list the sets by any of the three fields. Each set
// goes the way the list page deletes one (deleteGroupSet): its views first, then the set and an audit entry.

export type ScopeField = "classId" | "subjectId" | "termId";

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
  for (const d of snap.docs) {
    await deleteGroupSet({
      institutionId: p.institutionId,
      set: { id: d.id, ...d.data() } as GroupSetRecord,
      actor: p.actor,
    });
  }
  if (!snap.empty)
    void queryClient.invalidateQueries({
      queryKey: ["groupSets", p.institutionId],
    });
  return snap.size;
}
