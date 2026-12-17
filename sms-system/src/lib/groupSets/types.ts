import type { Timestamp } from "firebase/firestore";

// Group Work (GROUP_WORK_SPEC.md section 4): a set of groups for one class, subject and term. The set document is the
// truth; the group and member views beside it are derived copies that students and parents read, because Firestore
// rules can't hide some fields of a document from some readers (the set holds every member's name).

/** The limits settled in review (GW24). firestore.rules checks the sizes it can; the client checks the rest. */
export const GROUP_SET_LIMITS = {
  groups: 60,
  members: 100,
  groupName: 40,
  setName: 80,
} as const;

export type GroupSetKind = "reusable" | "assignment";

/** A group in a set: its name and place only. Who is in it lives in the set's memberGroup map. */
export type GroupEntry = { id: string; name: string; order: number };

/** What the editor changes: the groups and who is in which. */
export type GroupSetBody = {
  name: string;
  groups: GroupEntry[];
  /**
   * Student uid → group id: the only record of membership (spec 4.1). A map key is unique, so a student is in at most
   * one group by construction (GW5), and the rules can count it, which they can't do for lists inside `groups`.
   */
  memberGroup: Record<string, string>;
};

/** The set document, `institutions/{id}/groupSets/{setId}`. */
export type GroupSet = GroupSetBody & {
  institutionId: string;
  classId: string;
  subjectId: string;
  termId: string;
  /** Copied from the subject so the rules can check a senior teacher without another lookup ("" for none). */
  departmentId: string;
  kind: GroupSetKind;
  assignmentId?: string;
  /** A reusable set's assignments that use it (PR W2b1), kept by their saves and deletes (setUse.ts). */
  assignmentIds?: string[];
  copiedFromSetId?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedBy: string;
  /** Shown in "{name} changed this set. Reload to see their changes." */
  updatedByName: string;
  updatedAt: Timestamp;
};

export type GroupSetRecord = GroupSet & { id: string };

/** `groupSets/{setId}/groupViews/{groupId}`: read by the group's members and staff (spec 4.2). */
export type GroupView = {
  name: string;
  memberIds: string[];
  memberNames: string[];
  /** The members' linked parents, for the file rules of group submissions (W2). Built by staff. */
  parentIds: string[];
};

/** `groupSets/{setId}/memberViews/{studentUid}`: read by that student, their parents and staff (spec 4.2). */
export type MemberView = {
  groupId: string;
  groupName: string;
  memberCount: number;
};

/** A student who may be in the set: the class's students who take the subject. */
export type RosterStudent = { uid: string; name: string };
