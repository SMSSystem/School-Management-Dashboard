import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  collection,
  getCountFromServer,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DATA_MODE } from "@/lib/data";
import { useAuth } from "@/lib/AuthContext";
import { useCurrentTerm } from "@/lib/CurrentTermContext";
import {
  getPersistedFilter,
  setPersistedFilter,
} from "@/lib/filterPersistence";
import { institutionCollection, institutionDoc } from "@/lib/paths";
import { buildRoster } from "@/lib/assignmentDetailLogic";
import type { SubjectDoc } from "@/lib/gradebookLogic";
import {
  copyClassesFor,
  groupClassesFor,
  groupSubjectsFor,
  type ScopeUser,
} from "@/lib/groupSets/scope";
import type { GroupSetRecord, RosterStudent } from "@/lib/groupSets/types";
import type { Actor } from "@/lib/groupSets/saveGroupSet";
import { setAssignmentIds } from "@/lib/groupSets/setUseLogic";
import { submittedGroupCount } from "@/lib/groupSets/frozenMovesRead";
import { actorName, staffFallback } from "@/lib/auditEntry";
import { useInstitutionTerms } from "@/hooks/useInstitutionTerms";
import { useInstitutionClasses } from "@/hooks/useInstitutionClasses";
import { useInstitutionSubjects } from "@/hooks/useInstitutionSubjects";

// The Student Groups page's data (GROUP_WORK_SPEC.md section 7, PR W1a): the term, class and subject it looks at, the
// sets for them, one set for the editor and the class's students who take the subject. One-time reads, no listeners:
// a save re-reads the set itself (lib/groupSets/saveGroupSet.ts), and the page refetches after each change.

const FILTER_PAGE = "studentGroups";

const live = (
  institutionId: string | null | undefined,
): institutionId is string =>
  DATA_MODE === "live" && !!institutionId && institutionId !== "*";

/** The term, class and subject the page shows, with the lists each role may pick from. */
export function useStudentGroupsScope() {
  const { user, role, departmentId, institution } = useAuth();
  const { currentTermId: termId, setCurrentTermId: setTermId } =
    useCurrentTerm();
  const [classId, setClassId] = useState(() =>
    getPersistedFilter(FILTER_PAGE, "classId"),
  );
  const [subjectId, setSubjectId] = useState(() =>
    getPersistedFilter(FILTER_PAGE, "subjectId"),
  );
  useEffect(
    () => setPersistedFilter(FILTER_PAGE, "classId", classId),
    [classId],
  );
  useEffect(
    () => setPersistedFilter(FILTER_PAGE, "subjectId", subjectId),
    [subjectId],
  );

  const { data: terms = [] } = useInstitutionTerms();
  const { data: classes = [], isLoading: classesLoading } =
    useInstitutionClasses();
  const { data: rawSubjects = [], isLoading: subjectsLoading } =
    useInstitutionSubjects();
  const subjects = rawSubjects as SubjectDoc[];
  const scopeUser = useMemo<ScopeUser>(
    () => ({ role, uid: user?.uid ?? "", departmentId: departmentId ?? null }),
    [role, user?.uid, departmentId],
  );
  const isCustomMode = institution?.calendarMode === "custom";
  const classOptions = useMemo(
    () =>
      groupClassesFor(classes, subjects, scopeUser, {
        selectedTermId: termId,
        terms,
        isCustomMode,
      }),
    [classes, subjects, scopeUser, termId, terms, isCustomMode],
  );
  const subjectOptions = useMemo(
    () => groupSubjectsFor(subjects, classId, scopeUser),
    [subjects, classId, scopeUser],
  );

  // A restored choice the person can no longer pick (a deleted class, another term's class) is dropped once the lists load.
  const listsReady = !classesLoading && !subjectsLoading;
  useEffect(() => {
    if (listsReady && classId && !classOptions.some((c) => c.id === classId))
      setClassId("");
  }, [listsReady, classId, classOptions]);
  useEffect(() => {
    if (
      listsReady &&
      subjectId &&
      !subjectOptions.some((s) => s.id === subjectId)
    )
      setSubjectId("");
  }, [listsReady, subjectId, subjectOptions]);

  const subject = subjects.find((s) => s.id === subjectId);
  /** Where a set of this subject can be copied in another term. */
  const classesForCopy = (targetTermId: string) =>
    subject
      ? copyClassesFor(classes, subjects, subject, scopeUser, {
          selectedTermId: targetTermId,
          terms,
          isCustomMode,
        })
      : [];
  return {
    classesForCopy,
    terms,
    termId,
    setTermId,
    classOptions,
    classId,
    setClassId,
    subjectOptions,
    subjectId,
    setSubjectId,
    subject,
    className: classes.find((c) => c.id === classId)?.name ?? "",
    loading: !listsReady,
  };
}

export const groupSetsKey = (
  institutionId: string,
  classId: string,
  subjectId: string,
  termId: string,
) => ["groupSets", institutionId, classId, subjectId, termId] as const;

/**
 * The sets for one class, subject and term. The query names all three, and the subject's department, so the rules can
 * prove a teacher's or senior teacher's right to every set it could return (firestore.rules, groupSets).
 */
export function useGroupSets(
  classId: string,
  subject: SubjectDoc | undefined,
  termId: string,
) {
  const { institutionId } = useAuth();
  const subjectId = subject?.id ?? "";
  return useQuery({
    queryKey: groupSetsKey(institutionId ?? "", classId, subjectId, termId),
    enabled: live(institutionId) && !!classId && !!subjectId && !!termId,
    queryFn: async () => {
      const snap = await getDocs(
        query(
          institutionCollection(institutionId as string, "groupSets"),
          where("classId", "==", classId),
          where("subjectId", "==", subjectId),
          where("termId", "==", termId),
          where("departmentId", "==", subject?.departmentId ?? ""),
        ),
      );
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as GroupSetRecord)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

/** One set, for the editor. */
export function useGroupSet(setId: string | undefined) {
  const { institutionId } = useAuth();
  return useQuery({
    queryKey: ["groupSet", institutionId ?? "", setId ?? ""],
    enabled: live(institutionId) && !!setId,
    // The editor always starts from the stored set. It keeps its own baseline, so a refetch can't replace unsaved
    // moves; there is no reason to refetch on focus or reconnect either.
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const snap = await getDoc(
        institutionDoc(institutionId as string, "groupSets", setId as string),
      );
      return snap.exists()
        ? ({ id: snap.id, ...snap.data() } as GroupSetRecord)
        : null;
    },
  });
}

/**
 * How many group and member views the set has, for the editor's check that they match the set (Rebuild group
 * details, PR W1b). Two count queries: one read each, whatever the size. Staff only; the spectator can't rebuild.
 */
export function useGroupViewCounts(
  setId: string | undefined,
  enabled: boolean,
) {
  const { institutionId } = useAuth();
  return useQuery({
    queryKey: ["groupViewCounts", institutionId ?? "", setId ?? ""],
    enabled: live(institutionId) && !!setId && enabled,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const set = institutionDoc(
        institutionId as string,
        "groupSets",
        setId as string,
      );
      const [groups, members] = await Promise.all([
        getCountFromServer(collection(set, "groupViews")),
        getCountFromServer(collection(set, "memberViews")),
      ]);
      return {
        groupViews: groups.data().count,
        memberViews: members.data().count,
      };
    },
  });
}

/** The class's students who take the subject: the same roster an assignment for them has (buildRoster). */
export function useGroupRoster(
  classId: string | undefined,
  subjectId: string | undefined,
) {
  const { institutionId } = useAuth();
  return useQuery({
    queryKey: [
      "groupRoster",
      institutionId ?? "",
      classId ?? "",
      subjectId ?? "",
    ],
    enabled: live(institutionId) && !!classId && !!subjectId,
    queryFn: async (): Promise<RosterStudent[]> => {
      const snap = await getDocs(
        query(
          collection(db, "users"),
          where("institutionId", "==", institutionId),
          where("role", "==", "student"),
          // everyone in the class, home or additional (lib/studentClasses.ts)
          where("classIds", "array-contains", classId),
        ),
      );
      return buildRoster(
        snap.docs.map((d) => ({ id: d.id, data: d.data() })),
        classId as string,
        subjectId as string,
      ).map((s) => ({ uid: s.uid, name: s.name }));
    },
  });
}

/**
 * How many groups have handed in work for the assignments using the set (GW21's note, PR W2b1): one count per
 * assignment, none for a set no assignment uses.
 */
export function useSubmittedGroupCount(set: GroupSetRecord | null | undefined) {
  const { institutionId } = useAuth();
  const using = set ? setAssignmentIds(set) : [];
  return useQuery({
    queryKey: [
      "submittedGroups",
      institutionId ?? "",
      set?.id ?? "",
      using.join(","),
    ],
    enabled: live(institutionId) && using.length > 0,
    queryFn: () =>
      submittedGroupCount(institutionId as string, set as GroupSetRecord),
  });
}

/** Who is saving, for the set's `updatedByName` and the audit entry. */
export function useGroupActor(): Actor {
  const { user, displayName, role } = useAuth();
  return {
    uid: user?.uid ?? "",
    name: actorName(displayName, user?.email, staffFallback(role)),
  };
}
