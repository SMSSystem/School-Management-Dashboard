import type { Submission } from "@/lib/assignmentDetailLogic";
import type { GroupSubmission } from "@/lib/groupRoster";
import type { GroupView, MemberView } from "@/lib/groupSets/types";
import type { GroupCommit } from "@/lib/submissionUpload/uploadBatches";
import { closingDayLabel } from "@/lib/submissionChecks";

// The student and parent group panels on a group assignment (GROUP_WORK_SPEC.md sections 5 and 8, GW13, GW14 and
// GW23, PR W2b2), with no database. A student hands in with their group, alone (in no group, GW13), or alone because
// they joined the group after it handed in (spec section 5). Parents see the group's name and size, never the other
// members' names (GW14), and the submitter as their own child or "a group member" (GW23).

/**
 * The group's submission as the page reads it: missing, readable, refused (it exists and the reader isn't on it), or
 * failed (a lost connection, say: nothing is known, so nothing may be handed in).
 */
export type GroupWorkRead =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "found"; submission: GroupSubmission }
  | { kind: "refused" }
  | { kind: "failed" };

export type StudentGroupMode = "alone" | "group" | "joinedAfter";

/**
 * How a student hands in on a group assignment. Alone when they are in no group (GW13) or already handed in alone;
 * joined after when the group has handed in without them, which the rules show as a refused read of its work.
 */
export function studentGroupMode(p: {
  uid: string;
  mine: Submission | null;
  memberView: MemberView | null;
  groupWork: GroupWorkRead;
}): StudentGroupMode {
  if (!p.memberView || p.mine) return "alone";
  if (p.groupWork.kind === "refused") return "joinedAfter";
  if (
    p.groupWork.kind === "found" &&
    !p.groupWork.submission.memberIds.includes(p.uid)
  )
    return "joinedAfter";
  return "group";
}

/** A group submission in the shape the submission panels and file lists read. Its groupId picks the files' path. */
export function asSubmission(
  g: GroupSubmission,
): Submission & { groupId: string } {
  return { ...g, studentId: "", studentName: g.groupName };
}

const submittedDay = (
  g: Pick<GroupSubmission, "submittedAt">,
): string | null => {
  const ms = g.submittedAt?.toMillis?.();
  return typeof ms === "number" ? closingDayLabel(ms) : null;
};

/** "Submitted by {name} for {group} on {date}." for the group's members (section 11.7). */
export function memberSubmittedText(
  g: Pick<GroupSubmission, "submittedBy" | "submittedAt" | "groupName">,
  view: Pick<GroupView, "memberIds" | "memberNames"> | null,
): string {
  const i = view?.memberIds.indexOf(g.submittedBy) ?? -1;
  const name = i >= 0 && view ? view.memberNames[i] : "a group member";
  const day = submittedDay(g);
  return `Submitted by ${name} for ${g.groupName}${day ? ` on ${day}` : ""}.`;
}

/** "Submitted by {child} on {date}." or "Submitted by a group member on {date}." for a parent (GW23). */
export function parentSubmittedText(
  g: Pick<GroupSubmission, "submittedBy" | "submittedAt">,
  child: { id: string; name: string },
): string {
  const who = g.submittedBy === child.id ? child.name : "a group member";
  const day = submittedDay(g);
  return `Submitted by ${who}${day ? ` on ${day}` : ""}.`;
}

/** "Group: {name} ({n} members)", for parents: the group's name and size only (GW14). */
export const parentGroupLine = (
  v: Pick<MemberView, "groupName" | "memberCount">,
): string =>
  `Group: ${v.groupName} (${v.memberCount} ${v.memberCount === 1 ? "member" : "members"})`;

export const JOINED_AFTER_MESSAGE =
  "Your group handed in this work before you joined, so you hand in your own.";

export const PARENT_GROUP_FAILED_MESSAGE =
  "Your child's group work couldn't be loaded. Reload the page to try again.";

export const PARENT_NOT_LISTED_MESSAGE =
  "Your child's group has handed in work. To see it, ask the teacher to update the group's parents.";

/** What the upload needs to hand in for the group (W2a's submitAssignmentWork): the view's members and parents. */
export function groupCommitFor(
  setId: string,
  groupId: string,
  view: GroupView,
): GroupCommit & { groupId: string; memberNames: Record<string, string> } {
  const memberNames: Record<string, string> = {};
  view.memberIds.forEach((uid, i) => {
    memberNames[uid] = view.memberNames[i] ?? uid;
  });
  return {
    setId,
    groupId,
    groupName: view.name,
    memberIds: view.memberIds,
    parentIds: view.parentIds,
    memberNames,
  };
}

export const GROUP_UNAVAILABLE_MESSAGE =
  "Your group's details couldn't be loaded. Reload the page to try again.";

export type StudentGroupCommit = ReturnType<typeof groupCommitFor>;

/** What the student's panel shows on a group assignment; null on an ordinary one. */
export type StudentGroupPanel =
  | { mode: "loading" }
  | { mode: "unavailable" }
  | { mode: "alone" }
  | { mode: "joinedAfter"; name: string }
  | {
      mode: "group";
      name: string;
      memberNames: string[];
      submission: (Submission & { groupId: string }) | null;
      submittedText: string | null;
      commit: StudentGroupCommit;
    };

/** The student's panel from what useMyGroupWork read (null: not a group assignment, or not a student). */
export function studentGroupPanel(
  read: {
    loading: boolean;
    /** The member or group view couldn't be read: never taken as "in no group" (that would let them hand in alone). */
    failed: boolean;
    setId: string;
    memberView: MemberView | null;
    groupView: GroupView | null;
    groupWork: GroupWorkRead;
  } | null,
  mine: Submission | null,
  uid: string,
): StudentGroupPanel | null {
  if (!read) return null;
  if (read.loading) return { mode: "loading" };
  // Their own work doesn't hang on the group's: a failed group read mustn't stop them resubmitting it.
  if (mine) return { mode: "alone" };
  if (read.failed || read.groupWork.kind === "failed")
    return { mode: "unavailable" };
  const mode = studentGroupMode({
    uid,
    mine,
    memberView: read.memberView,
    groupWork: read.groupWork,
  });
  if (mode === "alone") return { mode };
  const memberView = read.memberView as MemberView;
  if (mode === "joinedAfter") return { mode, name: memberView.groupName };
  if (!read.groupView) return { mode: "unavailable" };
  const g = read.groupWork.kind === "found" ? read.groupWork.submission : null;
  return {
    mode,
    name: read.groupView.name,
    memberNames: [...read.groupView.memberNames].sort((a, b) =>
      a.localeCompare(b),
    ),
    submission: g ? asSubmission(g) : null,
    submittedText: g ? memberSubmittedText(g, read.groupView) : null,
    commit: groupCommitFor(read.setId, memberView.groupId, read.groupView),
  };
}

/** The student panel's wording and state for its group, so the panel itself doesn't branch on the mode. */
export function studentPanelView(group: StudentGroupPanel | null): {
  heading: string;
  loading: boolean;
  /** Nothing may be handed in while the group loads or couldn't load: it might go to the wrong place. */
  waiting: boolean;
  submittedText: string | null;
  nobody: string;
} {
  const mode = group?.mode;
  const forGroup = group?.mode === "group";
  return {
    heading: forGroup ? "Your Group's Submission" : "Your Submission",
    loading: mode === "loading",
    waiting: mode === "loading" || mode === "unavailable",
    submittedText: forGroup ? group.submittedText : null,
    nobody: forGroup
      ? "Your group hasn't submitted anything yet."
      : "You haven't submitted anything yet.",
  };
}

/** What the page passes on from the student's panel: the group's upload target and work, when handing in with it. */
export function groupHandIn(
  group: StudentGroupPanel | null,
  mine: Submission | null,
): { commit: StudentGroupCommit | undefined; submission: Submission | null } {
  if (group?.mode !== "group") return { commit: undefined, submission: mine };
  return { commit: group.commit, submission: group.submission };
}

/**
 * Which work a parent's panel shows for one child on a group assignment: their own (in no group, handed in alone, or
 * joined after the group handed in), the group's, or that the group's couldn't be loaded. A failed read never falls
 * back to the child's own, empty submission, which would say nothing was handed in.
 */
export function parentChildView(
  child: { id: string; submission: unknown },
  group:
    | { memberView: MemberView | null; groupWork: GroupWorkRead }
    | undefined,
): "own" | "group" | "failed" {
  if (child.submission) return "own";
  if (group?.groupWork.kind === "failed") return "failed";
  if (!group?.memberView) return "own";
  const work = group.groupWork;
  return work.kind !== "found" || work.submission.memberIds.includes(child.id)
    ? "group"
    : "own";
}
