import { useEffect, useState } from "react";
import { getDoc, onSnapshot, updateDoc } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { institutionSubcollection, institutionSubdoc } from "@/lib/paths";
import { useGroupSet } from "@/hooks/useStudentGroups";
import { canViewRoster, type Assignment } from "@/lib/assignmentDetailLogic";
import { parentsDiffer, type GroupSubmission } from "@/lib/groupRoster";

// What the staff roster of a group assignment reads (GROUP_WORK_SPEC.md section 8, PR W2b1): the set (one read) and
// the groups' submissions (a listener, one document per group that has handed in). Nothing for an ordinary
// assignment, or for a student or parent.

export function useAssignmentGroups(assignment: Assignment | null) {
  const { role, institutionId } = useAuth();
  const setId = canViewRoster(role) ? assignment?.groupWork?.setId : undefined;
  const setQuery = useGroupSet(setId);
  const [submissions, setSubmissions] = useState<
    Record<string, GroupSubmission>
  >({});
  const assignmentId = assignment?.id;

  useEffect(() => {
    if (!institutionId || institutionId === "*" || !assignmentId || !setId) {
      setSubmissions({});
      return;
    }
    return onSnapshot(
      institutionSubcollection(
        institutionId,
        "assignments",
        assignmentId,
        "groupSubmissions",
      ),
      (snap) => {
        const map: Record<string, GroupSubmission> = {};
        snap.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...d.data() } as GroupSubmission;
        });
        setSubmissions(map);
      },
      () => setSubmissions({}),
    );
  }, [institutionId, assignmentId, setId]);

  /**
   * Brings a submitted group's parents in line with its group view (a member's parents changed). One read, and one
   * write when they differ. Resolves with whether anything changed.
   */
  const updateParents = async (groupId: string): Promise<boolean> => {
    if (!institutionId || !assignmentId || !setId) return false;
    const view = await getDoc(
      institutionSubdoc(
        institutionId,
        "groupSets",
        setId,
        "groupViews",
        groupId,
      ),
    );
    const next = (view.get("parentIds") as string[] | undefined) ?? [];
    if (!parentsDiffer(submissions[groupId]?.parentIds ?? [], next))
      return false;
    await updateDoc(
      institutionSubdoc(
        institutionId,
        "assignments",
        assignmentId,
        "groupSubmissions",
        groupId,
      ),
      {
        parentIds: next,
      },
    );
    return true;
  };

  return {
    isGroup: !!setId,
    set: setQuery.data ?? null,
    setLoading: setQuery.isLoading,
    submissions,
    updateParents,
  };
}
