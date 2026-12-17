import { useEffect, useState } from "react";
import { getDoc, onSnapshot } from "firebase/firestore";
import { useAuth } from "@/lib/AuthContext";
import { institutionSubdoc } from "@/lib/paths";
import type { Assignment, Submission } from "@/lib/assignmentDetailLogic";
import type { GroupSubmission } from "@/lib/groupRoster";
import type { GroupView, MemberView } from "@/lib/groupSets/types";
import {
  groupHandIn,
  studentGroupPanel,
  type GroupWorkRead,
} from "@/lib/groupWorkPanel";

// What the student and parent group panels read on a group assignment (GROUP_WORK_SPEC.md sections 5 and 8, PR
// W2b2): the member view (1 read), a student's group view (1 read) and a listener on the group's submission (one
// document), so members see each other's hand-ins as they land. Nothing for an ordinary assignment.

const isRefused = (err: unknown) =>
  (err as { code?: string } | null)?.code === "permission-denied";

/** Listens to one group's submission. Refused means it exists and the reader isn't on it (the rules allow a missing one). */
function watchGroupWork(
  institutionId: string,
  assignmentId: string,
  groupId: string,
  onRead: (read: GroupWorkRead) => void,
): () => void {
  return onSnapshot(
    institutionSubdoc(
      institutionId,
      "assignments",
      assignmentId,
      "groupSubmissions",
      groupId,
    ),
    (snap) =>
      onRead(
        snap.exists()
          ? {
              kind: "found",
              submission: { id: snap.id, ...snap.data() } as GroupSubmission,
            }
          : { kind: "none" },
      ),
    (err) => onRead(isRefused(err) ? { kind: "refused" } : { kind: "failed" }),
  );
}

const readMemberView = async (
  institutionId: string,
  setId: string,
  uid: string,
): Promise<MemberView | null> => {
  const snap = await getDoc(
    institutionSubdoc(institutionId, "groupSets", setId, "memberViews", uid),
  );
  return snap.exists() ? (snap.data() as MemberView) : null;
};

export type MyGroupWork = {
  loading: boolean;
  /** A view couldn't be read (as opposed to missing): the panel offers nothing to hand in. */
  failed: boolean;
  setId: string;
  memberView: MemberView | null;
  groupView: GroupView | null;
  groupWork: GroupWorkRead;
};

/** The signed-in student's group on this assignment, or null when it isn't a group assignment or they aren't a student. */
export function useMyGroupWork(
  assignment: Assignment | null,
): MyGroupWork | null {
  const { role, institutionId, user } = useAuth();
  const setId = role === "student" ? assignment?.groupWork?.setId : undefined;
  const assignmentId = assignment?.id;
  const uid = user?.uid;
  const ready =
    !!setId &&
    !!assignmentId &&
    !!uid &&
    !!institutionId &&
    institutionId !== "*";
  const [views, setViews] = useState<{
    key: string;
    failed: boolean;
    memberView: MemberView | null;
    groupView: GroupView | null;
  } | null>(null);
  const [groupWork, setGroupWork] = useState<GroupWorkRead>({
    kind: "loading",
  });
  const key = `${setId}/${uid}`;

  useEffect(() => {
    if (!ready || !setId || !uid || !institutionId) return;
    let cancelled = false;
    void (async () => {
      // A missing document is null; a failed read throws and is kept apart, so a lost connection is never "no group".
      try {
        const memberView = await readMemberView(institutionId, setId, uid);
        const groupView = memberView
          ? await getDoc(
              institutionSubdoc(
                institutionId,
                "groupSets",
                setId,
                "groupViews",
                memberView.groupId,
              ),
            ).then((s) => (s.exists() ? (s.data() as GroupView) : null))
          : null;
        if (!cancelled)
          setViews({
            key: `${setId}/${uid}`,
            failed: false,
            memberView,
            groupView,
          });
      } catch {
        if (!cancelled)
          setViews({
            key: `${setId}/${uid}`,
            failed: true,
            memberView: null,
            groupView: null,
          });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, institutionId, setId, uid]);

  const groupId = views?.key === key ? views.memberView?.groupId : undefined;
  useEffect(() => {
    setGroupWork({ kind: "loading" });
    if (!ready || !institutionId || !assignmentId || !groupId) return;
    return watchGroupWork(institutionId, assignmentId, groupId, setGroupWork);
  }, [ready, institutionId, assignmentId, groupId]);

  if (!ready || !setId) return null;
  const viewsReady = views?.key === key;
  const memberView = viewsReady ? views.memberView : null;
  return {
    loading:
      !viewsReady || (memberView !== null && groupWork.kind === "loading"),
    failed: viewsReady && views.failed,
    setId,
    memberView,
    groupView: viewsReady ? views.groupView : null,
    groupWork: memberView ? groupWork : { kind: "none" },
  };
}

export type ChildGroupWork = {
  memberView: MemberView | null;
  groupWork: GroupWorkRead;
};

/** Each of a parent's children on a group assignment: their group's name and size, and the group's work. */
export function useChildrenGroupWork(
  assignment: Assignment | null,
  children: readonly { id: string }[],
): Record<string, ChildGroupWork> | null {
  const { role, institutionId } = useAuth();
  const setId = role === "parent" ? assignment?.groupWork?.setId : undefined;
  const assignmentId = assignment?.id;
  const idsKey = children.map((c) => c.id).join(",");
  const [byChild, setByChild] = useState<Record<string, ChildGroupWork>>({});

  useEffect(() => {
    setByChild({});
    if (
      !setId ||
      !assignmentId ||
      !institutionId ||
      institutionId === "*" ||
      !idsKey
    )
      return;
    let cancelled = false;
    const unsubs: (() => void)[] = [];
    for (const child of idsKey.split(",")) {
      void readMemberView(institutionId, setId, child).then(
        (memberView) => {
          if (cancelled) return;
          const put = (groupWork: GroupWorkRead) =>
            setByChild((prev) => ({
              ...prev,
              [child]: { memberView, groupWork },
            }));
          if (!memberView) return put({ kind: "none" });
          put({ kind: "loading" });
          unsubs.push(
            watchGroupWork(
              institutionId,
              assignmentId,
              memberView.groupId,
              put,
            ),
          );
        },
        // Not "in no group": the panel says the group's work couldn't be loaded.
        () => {
          if (!cancelled)
            setByChild((prev) => ({
              ...prev,
              [child]: { memberView: null, groupWork: { kind: "failed" } },
            }));
        },
      );
    }
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [setId, assignmentId, institutionId, idsKey]);

  return setId ? byChild : null;
}

/** The student's panel on this assignment, and what the upload and the panel hand in: the group's, or their own. */
export function useStudentGroupHandIn(
  assignment: Assignment | null,
  mine: Submission | null,
) {
  const { user } = useAuth();
  const panel = studentGroupPanel(
    useMyGroupWork(assignment),
    mine,
    user?.uid ?? "",
  );
  return { panel, ...groupHandIn(panel, mine) };
}
