import { AlertTriangle } from "lucide-react";
import { useSubmittedGroupCount } from "@/hooks/useStudentGroups";
import { submittedGroupsNote } from "@/lib/groupSets/frozenMoves";
import type { GroupSetRecord } from "@/lib/groupSets/types";

// GW21 in the editor (PR W2b1): groups that have handed in work for an assignment using the set keep their members.
// One count per assignment using the set; nothing for a set no assignment uses.
export default function SubmittedGroupsNote({ set }: { set: GroupSetRecord }) {
  const note = submittedGroupsNote(useSubmittedGroupCount(set).data ?? 0);
  if (!note) return null;
  return (
    <p className="flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-200">
      <AlertTriangle aria-hidden className="size-4 shrink-0" />
      {note}
    </p>
  );
}
