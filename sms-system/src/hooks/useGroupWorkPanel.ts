import { useEffect, useState } from "react";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/AuthContext";
import { institutionSubdoc } from "@/lib/paths";
import type { Assignment, Submission } from "@/lib/assignmentDetailLogic";
import type { GroupSubmission } from "@/lib/groupRoster";
import type { GroupView, MemberView } from "@/lib/groupSets/types";
import {
  groupHandIn,
  needsOwnGrade,
  studentGroupPanel,
  type GroupWorkRead,
  type OwnGradeRead,
} from "@/lib/groupWorkPanel";

// What the student and parent group panels read on a group assignment (GROUP_WORK_SPEC.md sections 5 and 8, PR
// W2b2): the member view (1 read), a student's group view (1 read) and a listener on the group's submission (one
// document), so members see each other's hand-ins as they land. Nothing for an ordinary assignment. On a group graded
// Individually, each member's own grade is one more read (PR W3b2), again whenever the group is re-graded.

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

/** One member's own grade (`memberGrades/{uid}`): 1 read. A failed read is kept apart from a missing grade. */
async function readOwnGrade(
  institutionId: string,
  assignmentId: string,
  groupId: string,
  uid: string,
): Promise<OwnGradeRead> {
  try {
    const snap = await getDoc(
      doc(
        db,
        `institutions/${institutionId}/assignments/${assignmentId}/groupSubmissions/${groupId}/memberGrades/${uid}`,
      ),
    );
    if (!snap.exists()) return { kind: "missing" };
    const d = snap.data();
    return {
      kind: "found",
      grade: Number(d.grade),
      maxGrade: Number(d.maxGrade),
      ...(typeof d.feedback === "string" ? { feedback: d.feedback } : {}),
    };
  } catch {
    return { kind: "failed" };
  }
}

/** What identifies one own-grade read: the group, the member and when it was graded, so a re-grade reads again. */
const ownGradeKey = (g: GroupSubmission, uid: string): string =>
  `${g.id}|${uid}|${g.gradedAt?.toMillis?.() ?? ""}`;

/** The student's own grade on their group's work, when it was graded Individually; else "notNeeded". */
function useOwnGroupGrade(
  assignmentId: string | undefined,
  g: GroupSubmission | null,
  uid: string | undefined,
): OwnGradeRead {
  const { institutionId } = useAuth();
  const ready =
    !!assignmentId && !!institutionId && institutionId !== "*" && !!uid;
  const key = ready && g && needsOwnGrade(g, uid) ? ownGradeKey(g, uid) : "";
  const groupId = g?.id;
  const [read, setRead] = useState<{ key: string; own: OwnGradeRead } | null>(
    null,
  );
  useEffect(() => {
    if (!key || !institutionId || !assignmentId || !groupId || !uid) return;
    let cancelled = false;
    void readOwnGrade(institutionId, assignmentId, groupId, uid).then((own) => {
      if (!cancelled) setRead({ key, own });
    });
    return () => {
      cancelled = true;
    };
  }, [key, institutionId, assignmentId, groupId, uid]);
  if (!key) return { kind: "notNeeded" };
  return read?.key === key ? read.own : { kind: "loading" };
}

type MyGroupWork = {
  loading: boolean;
  /** A view couldn't be read (as opposed to missing): the panel offers nothing to hand in. */
  failed: boolean;
  setId: string;
  memberView: MemberView | null;
  groupView: GroupView | null;
  groupWork: GroupWorkRead;
};

/** The signed-in student's group on this assignment, or null when it isn't a group assignment or they aren't a student. */
function useMyGroupWork(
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
  /** The child's own grade when the group was graded Individually (PR W3b2). */
  own: OwnGradeRead;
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
  const [byChild, setByChild] = useState<
    Record<string, Omit<ChildGroupWork, "own">>
  >({});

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

  const own = useChildrenOwnGrades(assignmentId, byChild);
  if (!setId) return null;
  return Object.fromEntries(
    Object.entries(byChild).map(([child, w]) => [
      child,
      { ...w, own: own[child] ?? { kind: "notNeeded" } },
    ]),
  );
}

/** Each child's own grade on a group graded Individually (1 read each), read again after a re-grade. */
function useChildrenOwnGrades(
  assignmentId: string | undefined,
  byChild: Readonly<Record<string, { groupWork: GroupWorkRead }>>,
): Record<string, OwnGradeRead> {
  const { institutionId } = useAuth();
  const wanted = Object.entries(byChild).flatMap(([child, w]) =>
    w.groupWork.kind === "found" && needsOwnGrade(w.groupWork.submission, child)
      ? [{ child, key: ownGradeKey(w.groupWork.submission, child) }]
      : [],
  );
  const keys = wanted.map((w) => w.key).join(",");
  const [reads, setReads] = useState<
    Record<string, { key: string; own: OwnGradeRead }>
  >({});
  useEffect(() => {
    if (!keys || !institutionId || institutionId === "*" || !assignmentId)
      return;
    let cancelled = false;
    for (const key of keys.split(",")) {
      const [groupId, child] = key.split("|");
      void readOwnGrade(institutionId, assignmentId, groupId, child).then(
        (own) => {
          if (!cancelled)
            setReads((prev) => ({ ...prev, [child]: { key, own } }));
        },
      );
    }
    return () => {
      cancelled = true;
    };
  }, [keys, institutionId, assignmentId]);
  return Object.fromEntries(
    wanted.map(({ child, key }) => [
      child,
      reads[child]?.key === key ? reads[child].own : { kind: "loading" },
    ]),
  );
}

/** The student's panel on this assignment, and what the upload and the panel hand in: the group's, or their own. */
export function useStudentGroupHandIn(
  assignment: Assignment | null,
  mine: Submission | null,
) {
  const { user } = useAuth();
  const read = useMyGroupWork(assignment);
  const g = read?.groupWork.kind === "found" ? read.groupWork.submission : null;
  const own = useOwnGroupGrade(assignment?.id, g, user?.uid);
  const panel = studentGroupPanel(read, mine, user?.uid ?? "", own);
  return { panel, ...groupHandIn(panel, mine) };
}
