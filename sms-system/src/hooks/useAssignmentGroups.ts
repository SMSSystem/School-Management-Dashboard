import { useEffect, useRef, useState } from "react";
import {
  collection,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { institutionSubcollection, institutionSubdoc } from "@/lib/paths";
import { useGroupSet } from "@/hooks/useStudentGroups";
import { canViewRoster, type Assignment } from "@/lib/assignmentDetailLogic";
import { parentsDiffer, type GroupSubmission } from "@/lib/groupRoster";
import { readsMemberGrades, type MemberGradesRead } from "@/lib/groupGradeForm";

// What the staff roster of a group assignment reads (GROUP_WORK_SPEC.md section 8, PR W2b1): the set (one read) and
// the groups' submissions (a listener, one document per group that has handed in). Nothing for an ordinary
// assignment, or for a student or parent. For each group graded Individually, its members' own grades (one query,
// a document per member, PR W3b2), read again when the group is re-graded, so the row can list them.

const NO_GROUPS: Record<string, GroupSubmission> = {};

export function useAssignmentGroups(assignment: Assignment | null) {
  const { role, institutionId } = useAuth();
  const setId = canViewRoster(role) ? assignment?.groupWork?.setId : undefined;
  const setQuery = useGroupSet(setId);
  // Kept with the assignment they belong to, so the page reused for another assignment never shows (or reads the own
  // grades of) the last one's groups.
  const [loaded, setLoaded] = useState<{
    assignmentId: string;
    map: Record<string, GroupSubmission>;
  } | null>(null);
  const assignmentId = assignment?.id;
  const submissions =
    loaded && loaded.assignmentId === assignmentId ? loaded.map : NO_GROUPS;

  useEffect(() => {
    if (!institutionId || institutionId === "*" || !assignmentId || !setId) {
      setLoaded(null);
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
        setLoaded({ assignmentId, map });
      },
      () => setLoaded(null),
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

  const memberGrades = useMemberGrades(
    institutionId,
    assignmentId,
    submissions,
  );

  return {
    isGroup: !!setId,
    set: setQuery.data ?? null,
    setLoading: setQuery.isLoading,
    submissions,
    memberGrades,
    updateParents,
  };
}

/**
 * What identifies one group's own-grade read: the assignment, the group and when it was graded, so a re-grade reads
 * again and a read for another assignment's group of the same id is never taken for this one's.
 */
const gradedKey = (assignmentId: string, g: GroupSubmission): string =>
  `${assignmentId}|${g.id}|${g.gradedAt?.toMillis?.() ?? ""}`;

/**
 * Each Individually graded group's own grades, by group. A group whose read failed, or is still running, is left out,
 * so its row says "Graded individually".
 */
function useMemberGrades(
  institutionId: string | null | undefined,
  assignmentId: string | undefined,
  submissions: Readonly<Record<string, GroupSubmission>>,
): Record<string, MemberGradesRead> {
  const keys = Object.values(submissions)
    .filter(readsMemberGrades)
    .map((g) => gradedKey(assignmentId ?? "", g))
    .sort()
    .join(",");
  // By read key, not by group, so a late read can't overwrite a newer one.
  const [reads, setReads] = useState<Record<string, MemberGradesRead>>({});
  // The reads already asked for, so re-grading one group doesn't read the others again.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!keys || !institutionId || institutionId === "*" || !assignmentId)
      return;
    for (const key of keys.split(",")) {
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      const groupId = key.split("|")[1];
      getDocs(
        collection(
          db,
          `institutions/${institutionId}/assignments/${assignmentId}/groupSubmissions/${groupId}/memberGrades`,
        ),
      ).then(
        (snap) => {
          const grades: Record<string, { grade: number; maxGrade: number }> =
            {};
          snap.docs.forEach((d) => {
            grades[d.id] = {
              grade: Number(d.get("grade")),
              maxGrade: Number(d.get("maxGrade")),
            };
          });
          setReads((prev) => ({ ...prev, [key]: grades }));
        },
        // Left out of the row's line, which says "Graded individually"; the next re-grade reads it again.
        () => asked.current.delete(key),
      );
    }
  }, [keys, institutionId, assignmentId]);
  const out: Record<string, MemberGradesRead> = {};
  for (const key of keys ? keys.split(",") : []) {
    const grades = reads[key];
    if (grades) out[key.split("|")[1]] = grades;
  }
  return out;
}
