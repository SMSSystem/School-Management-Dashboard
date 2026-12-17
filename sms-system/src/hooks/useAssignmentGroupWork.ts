import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDocs, limit, query } from "firebase/firestore";
import type { UseFormSetValue } from "react-hook-form";
import { useAuth } from "@/lib/AuthContext";
import { institutionSubcollection } from "@/lib/paths";
import { useGroupSets } from "@/hooks/useStudentGroups";
import { groupAssignmentsEnabled } from "@/lib/groupWorkFlag";
import { NEW_SET } from "@/lib/assignmentGroupWork";
import { oneOffSetId } from "@/lib/groupSets/setUseLogic";
import type { AssignmentFormValues } from "@/lib/assignmentFormLogic";
import type { SubjectDoc } from "@/lib/gradebookLogic";

// What the assignment form needs for Group assignment (GROUP_WORK_SPEC.md section 8, PR W2b1): whether to offer it,
// the sets to pick from, and whether a group has already handed in work, which locks the settings. Nothing is read
// while the switch is off (groupWorkFlag.ts).

export function useAssignmentGroupWork(p: {
  assignmentId: string | undefined;
  classId: string;
  subject: SubjectDoc | undefined;
  termId: string;
  groupWork: boolean;
  groupSetId: string;
  setValue: UseFormSetValue<AssignmentFormValues>;
}) {
  const { institutionId } = useAuth();
  const offered = groupAssignmentsEnabled();
  const sets = useGroupSets(offered ? p.classId : "", p.subject, p.termId);
  // The class, subject and term's reusable sets, and this assignment's own set when it has one.
  const own = p.assignmentId ? oneOffSetId(p.assignmentId) : "";
  const options = (sets.data ?? []).filter(
    (s) => s.kind === "reusable" || s.id === own,
  );

  // One read: a group that has handed in work locks the settings (spec section 8).
  const locked = useQuery({
    queryKey: ["groupWorkLocked", institutionId ?? "", p.assignmentId ?? ""],
    // Read afresh each time the form opens: the rules can't stop a change once a group has handed in.
    staleTime: 0,
    enabled:
      offered && !!institutionId && institutionId !== "*" && !!p.assignmentId,
    queryFn: async () => {
      const snap = await getDocs(
        query(
          institutionSubcollection(
            institutionId as string,
            "assignments",
            p.assignmentId as string,
            "groupSubmissions",
          ),
          limit(1),
        ),
      );
      return !snap.empty;
    },
  });

  // A group assignment always goes into the Gradebook (GW11).
  const { setValue, groupWork, groupSetId } = p;
  useEffect(() => {
    if (groupWork) setValue("gradingMode", "gradebook");
  }, [groupWork, setValue]);
  // A set of another class, subject or term isn't offered: the choice is cleared once the list has loaded.
  const loaded = sets.isSuccess;
  const known =
    groupSetId === NEW_SET || options.some((s) => s.id === groupSetId);
  useEffect(() => {
    if (loaded && groupSetId && !known) setValue("groupSetId", "");
  }, [loaded, groupSetId, known, setValue]);

  return {
    offered,
    options,
    setsLoading: offered && sets.isLoading,
    locked: locked.data === true,
    lockLoading: locked.isLoading && !!p.assignmentId && offered,
  };
}
