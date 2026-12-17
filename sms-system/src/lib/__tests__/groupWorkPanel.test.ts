import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase/firestore";
import {
  asSubmission,
  GROUP_UNAVAILABLE_MESSAGE,
  PARENT_GROUP_FAILED_MESSAGE,
  parentChildView,
  studentPanelView,
  groupCommitFor,
  JOINED_AFTER_MESSAGE,
  memberSubmittedText,
  PARENT_NOT_LISTED_MESSAGE,
  parentGroupLine,
  parentSubmittedText,
  studentGroupMode,
  studentGroupPanel,
  type GroupWorkRead,
} from "@/lib/groupWorkPanel";
import type { GroupSubmission } from "@/lib/groupRoster";
import type { Submission } from "@/lib/assignmentDetailLogic";
import uploadRaw from "@/hooks/useSubmissionUpload.ts?raw";
import rosterRaw from "@/scenes/(dashboard)/list/assignments/[id]/GroupRosterTable.tsx?raw";
import pageRaw from "@/scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import { flat } from "./sourceText";

// PR W2b2 (GROUP_WORK_SPEC.md sections 5 and 8, GW13, GW14, GW23): the student and parent group panels.

const at = Timestamp.fromDate(new Date("2026-12-10T15:00:00Z"));
const gsub = (over: Partial<GroupSubmission> = {}): GroupSubmission =>
  ({
    id: "g1",
    groupId: "g1",
    groupName: "Group 1",
    setId: "set1",
    memberIds: ["s1", "s2"],
    parentIds: ["p1"],
    submittedBy: "s2",
    submittedAt: at,
    status: "submitted",
    currentAttemptNumber: 1,
    ...over,
  }) as GroupSubmission;
const memberView = { groupId: "g1", groupName: "Group 1", memberCount: 2 };
const view = {
  name: "Group 1",
  memberIds: ["s1", "s2"],
  memberNames: ["Ana", "Ben"],
  parentIds: ["p1"],
};
const found = (g: GroupSubmission): GroupWorkRead => ({
  kind: "found",
  submission: g,
});

describe("how a student hands in", () => {
  it("hands in alone in no group (GW13) or after handing in alone", () => {
    expect(
      studentGroupMode({
        uid: "s1",
        mine: null,
        memberView: null,
        groupWork: { kind: "none" },
      }),
    ).toBe("alone");
    expect(
      studentGroupMode({
        uid: "s1",
        mine: { id: "s1" } as Submission,
        memberView,
        groupWork: { kind: "none" },
      }),
    ).toBe("alone");
  });
  it("hands in with the group before and after it has submitted, as a frozen member", () => {
    expect(
      studentGroupMode({
        uid: "s1",
        mine: null,
        memberView,
        groupWork: { kind: "none" },
      }),
    ).toBe("group");
    expect(
      studentGroupMode({
        uid: "s1",
        mine: null,
        memberView,
        groupWork: found(gsub()),
      }),
    ).toBe("group");
  });
  it("hands in alone after joining a group that had already submitted", () => {
    // The rules refuse a newcomer's read of the group's work; a staff-like read that finds it shows the same.
    expect(
      studentGroupMode({
        uid: "s3",
        mine: null,
        memberView,
        groupWork: { kind: "refused" },
      }),
    ).toBe("joinedAfter");
    expect(
      studentGroupMode({
        uid: "s3",
        mine: null,
        memberView,
        groupWork: found(gsub()),
      }),
    ).toBe("joinedAfter");
    expect(JOINED_AFTER_MESSAGE).toBe(
      "Your group handed in this work before you joined, so you hand in your own.",
    );
  });
});

describe("who submitted", () => {
  it("names the member for the group (section 11.7)", () => {
    expect(memberSubmittedText(gsub(), view)).toBe(
      "Submitted by Ben for Group 1 on December 10, 2026.",
    );
    expect(memberSubmittedText(gsub({ submittedBy: "gone" }), view)).toBe(
      "Submitted by a group member for Group 1 on December 10, 2026.",
    );
  });
  it("names only the parent's own child (GW23)", () => {
    expect(parentSubmittedText(gsub(), { id: "s2", name: "Ben" })).toBe(
      "Submitted by Ben on December 10, 2026.",
    );
    expect(parentSubmittedText(gsub(), { id: "s1", name: "Ana" })).toBe(
      "Submitted by a group member on December 10, 2026.",
    );
  });
  it("shows parents the group's name and size, never the members (GW14)", () => {
    expect(parentGroupLine(memberView)).toBe("Group: Group 1 (2 members)");
    expect(parentGroupLine({ groupName: "Solo", memberCount: 1 })).toBe(
      "Group: Solo (1 member)",
    );
    expect(PARENT_NOT_LISTED_MESSAGE).toBe(
      "Your child's group has handed in work. To see it, ask the teacher to update the group's parents.",
    );
  });
});

describe("handing in for the group", () => {
  it("takes the members, parents and names from the group view", () => {
    expect(groupCommitFor("set1", "g1", view)).toEqual({
      setId: "set1",
      groupId: "g1",
      groupName: "Group 1",
      memberIds: ["s1", "s2"],
      parentIds: ["p1"],
      memberNames: { s1: "Ana", s2: "Ben" },
    });
  });
  it("keeps the groupId on the submission the file lists read, so files come from the group's path", () => {
    const s = asSubmission(gsub());
    expect(s).toMatchObject({
      groupId: "g1",
      studentId: "",
      studentName: "Group 1",
      currentAttemptNumber: 1,
    });
  });
});

describe("the student's panel", () => {
  const read = (
    over: Partial<Parameters<typeof studentGroupPanel>[0] & object> = {},
  ) => ({
    loading: false,
    failed: false,
    setId: "set1",
    memberView,
    groupView: view,
    groupWork: { kind: "none" } as GroupWorkRead,
    ...over,
  });
  it("is absent on an ordinary assignment and waits while loading", () => {
    expect(studentGroupPanel(null, null, "s1")).toBeNull();
    expect(studentGroupPanel(read({ loading: true }), null, "s1")).toEqual({
      mode: "loading",
    });
  });
  it("hands in for the group, with its members and who submitted", () => {
    const panel = studentGroupPanel(
      read({ groupWork: found(gsub()) }),
      null,
      "s1",
    );
    expect(panel).toMatchObject({
      mode: "group",
      name: "Group 1",
      memberNames: ["Ana", "Ben"],
      submittedText: "Submitted by Ben for Group 1 on December 10, 2026.",
      commit: { groupId: "g1", setId: "set1", memberIds: ["s1", "s2"] },
    });
    expect(panel && panel.mode === "group" && panel.submission?.groupId).toBe(
      "g1",
    );
  });
  it("hands in alone after joining late, and can't hand in for a group it couldn't load", () => {
    expect(
      studentGroupPanel(read({ groupWork: { kind: "refused" } }), null, "s3"),
    ).toEqual({
      mode: "joinedAfter",
      name: "Group 1",
    });
    expect(studentGroupPanel(read({ groupView: null }), null, "s1")).toEqual({
      mode: "unavailable",
    });
    expect(GROUP_UNAVAILABLE_MESSAGE).toContain("Reload the page");
  });
  it('never takes a failed read for "in no group", so a lost connection can\'t make a member hand in alone', () => {
    // A failed member-view read leaves memberView null, as a missing one does: only `failed` tells them apart.
    expect(
      studentGroupPanel(
        read({ failed: true, memberView: null, groupView: null }),
        null,
        "s1",
      ),
    ).toEqual({ mode: "unavailable" });
    expect(
      studentGroupPanel(read({ groupWork: { kind: "failed" } }), null, "s1"),
    ).toEqual({
      mode: "unavailable",
    });
    expect(studentPanelView({ mode: "unavailable" })).toMatchObject({
      waiting: true,
    });
    // One who already handed in alone keeps resubmitting their own work.
    expect(
      studentGroupPanel(
        read({ failed: true, memberView: null, groupView: null }),
        { id: "s1" } as Submission,
        "s1",
      ),
    ).toEqual({ mode: "alone" });
    // A student really in no group still hands in alone (GW13).
    expect(
      studentGroupPanel(
        read({ memberView: null, groupView: null }),
        null,
        "s1",
      ),
    ).toEqual({ mode: "alone" });
  });
});

describe("the parent's view of each child", () => {
  const child = { id: "s2", submission: null };
  it("shows the group's work, the child's own, or that the group's couldn't load", () => {
    expect(
      parentChildView(child, { memberView, groupWork: { kind: "none" } }),
    ).toBe("group");
    expect(
      parentChildView(child, { memberView, groupWork: found(gsub()) }),
    ).toBe("group");
    expect(
      parentChildView(
        { id: "s3", submission: null },
        { memberView, groupWork: found(gsub()) },
      ),
    ).toBe("own");
    expect(
      parentChildView(child, { memberView: null, groupWork: { kind: "none" } }),
    ).toBe("own");
    expect(parentChildView(child, undefined)).toBe("own");
    expect(
      parentChildView(
        { id: "s2", submission: {} },
        { memberView, groupWork: { kind: "none" } },
      ),
    ).toBe("own");
  });
  it("says the group's work couldn't load rather than that nothing was handed in", () => {
    expect(
      parentChildView(child, {
        memberView: null,
        groupWork: { kind: "failed" },
      }),
    ).toBe("failed");
    expect(
      parentChildView(child, { memberView, groupWork: { kind: "failed" } }),
    ).toBe("failed");
    expect(PARENT_GROUP_FAILED_MESSAGE).toBe(
      "Your child's group work couldn't be loaded. Reload the page to try again.",
    );
  });
});

describe("the page wiring", () => {
  it("hands in for the group only in group mode", () => {
    expect(flat(pageRaw)).toContain(
      flat(
        "uploadTarget(institutionId, assignment, user, displayName, handIn.commit)",
      ),
    );
    expect(flat(uploadRaw)).toContain(
      flat("...(target.group ? { group: target.group } : {}),"),
    );
  });
  it("lets staff, not the spectator, download a group's files (GW16)", () => {
    expect(flat(rosterRaw)).toContain(flat("canDownload={editor}"));
  });
});
