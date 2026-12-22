import { describe, expect, it } from "vitest";
import {
  memberWork,
  needsOwnGrade,
  OWN_GRADE_FAILED,
  OWN_GRADE_LOADING,
  OWN_GRADE_MISSING,
  parentRubricWork,
  studentGroupPanel,
} from "../groupWorkPanel";
import { groupGradeLine } from "../groupGradeForm";
import type { GroupSubmission } from "../groupRoster";
import type { Submission } from "../assignmentDetailLogic";
import { flat } from "./sourceText";
import panelHookRaw from "../../hooks/useGroupWorkPanel.ts?raw";
import groupsHookRaw from "../../hooks/useAssignmentGroups.ts?raw";
import formHookRaw from "../../hooks/useAssignmentGroupWork.ts?raw";
import formRaw from "../../components/forms/AssignmentForm.tsx?raw";
import pageRaw from "../../scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import studentRaw from "../../scenes/(dashboard)/list/assignments/[id]/upload/StudentSubmissionSection.tsx?raw";
import parentRaw from "../../scenes/(dashboard)/list/assignments/[id]/ParentSubmissionSection.tsx?raw";
import rosterRaw from "../../scenes/(dashboard)/list/assignments/[id]/GroupRosterTable.tsx?raw";
import recordRaw from "../../hooks/useAssignmentRecord.ts?raw";

// Students', parents' and the staff row's group grades, and the switch's removal (GROUP_WORK_SPEC.md section 8, PR
// W3b2).

function sub(over: Partial<GroupSubmission> = {}): GroupSubmission {
  return {
    id: "g1",
    groupId: "g1",
    setId: "set1",
    groupName: "Group 1",
    memberIds: ["s1", "s2"],
    parentIds: [],
    submittedBy: "s1",
    status: "submitted",
    currentAttemptNumber: 1,
    ...over,
  } as GroupSubmission;
}

const individual = sub({ status: "graded", gradeMode: "individual" });
const shared = sub({
  status: "graded",
  gradeMode: "shared",
  grade: 85,
  maxGrade: 100,
  feedback: "Well done",
});

describe("a member's own grade", () => {
  it("is read only for a member of a group graded Individually", () => {
    expect(needsOwnGrade(individual, "s1")).toBe(true);
    expect(needsOwnGrade(individual, "s9")).toBe(false);
    expect(needsOwnGrade(shared, "s1")).toBe(false);
    expect(needsOwnGrade(sub({ gradeMode: "individual" }), "s1")).toBe(false);
    expect(needsOwnGrade(null, "s1")).toBe(false);
    expect(needsOwnGrade(individual, undefined)).toBe(false);
  });

  it("shows the group's grade in Shared mode, whatever the own grade read says", () => {
    const w = memberWork(shared, { kind: "notNeeded" });
    expect([w.grade, w.maxGrade, w.feedback, w.gradeNote]).toEqual([
      85,
      100,
      "Well done",
      undefined,
    ]);
  });

  it("shows the member's own grade in Individual mode, never undefined", () => {
    const w = memberWork(individual, {
      kind: "found",
      grade: 72,
      maxGrade: 100,
      feedback: "Good",
    });
    expect([w.grade, w.maxGrade, w.feedback, w.gradeNote]).toEqual([
      72,
      100,
      "Good",
      undefined,
    ]);
  });

  it("says why the own grade isn't shown: loading, missing or failed", () => {
    expect(memberWork(individual, { kind: "loading" }).gradeNote).toBe(
      OWN_GRADE_LOADING,
    );
    expect(memberWork(individual, { kind: "missing" }).gradeNote).toBe(
      OWN_GRADE_MISSING,
    );
    expect(memberWork(individual, { kind: "failed" }).gradeNote).toBe(
      OWN_GRADE_FAILED,
    );
  });

  it("reaches the student's panel", () => {
    const panel = studentGroupPanel(
      {
        loading: false,
        failed: false,
        setId: "set1",
        memberView: { groupId: "g1", groupName: "Group 1", memberCount: 2 },
        groupView: {
          name: "Group 1",
          memberIds: ["s1", "s2"],
          memberNames: ["Ana", "Ben"],
          parentIds: [],
        },
        groupWork: { kind: "found", submission: individual },
      },
      null,
      "s1",
      { kind: "found", grade: 72, maxGrade: 100 },
    );
    expect(panel?.mode === "group" && panel.submission?.grade).toBe(72);
  });
});

describe("the rubric scores a parent sees (GW10)", () => {
  const own = {
    status: "graded",
    rubricScores: { c1: 1 },
  } as unknown as Submission;
  const found = {
    memberView: { groupId: "g1", groupName: "Group 1", memberCount: 2 },
    groupWork: { kind: "found" as const, submission: individual },
  };

  it("are the group's for a child who hands in with it", () => {
    const w = parentRubricWork([{ id: "s1", submission: null }], { s1: found });
    expect((w as { groupId?: string } | null)?.groupId).toBe("g1");
  });

  it("are the child's own when they handed in alone, and none for several children", () => {
    expect(
      parentRubricWork([{ id: "s1", submission: own }], { s1: found }),
    ).toBe(own);
    expect(
      parentRubricWork(
        [
          { id: "s1", submission: null },
          { id: "s2", submission: null },
        ],
        { s1: found },
      ),
    ).toBeNull();
  });
});

describe("the staff row's grade line", () => {
  const members = [
    { uid: "s1", name: "Ana" },
    { uid: "s2", name: "Ben" },
  ];

  it("lists each member's own grade once read", () => {
    expect(
      groupGradeLine(individual, members, {
        s1: { grade: 72, maxGrade: 100 },
        s2: { grade: 80, maxGrade: 100 },
      }),
    ).toBe("Ana: 72 / 100 · Ben: 80 / 100");
    expect(
      groupGradeLine(individual, members, { s1: { grade: 72, maxGrade: 100 } }),
    ).toBe("Ana: 72 / 100 · Ben: —");
  });

  it("says Graded individually until they are read, or if they couldn't be", () => {
    expect(groupGradeLine(individual, members, null)).toBe(
      "Graded individually",
    );
    expect(groupGradeLine(shared, members, null)).toBe("Grade: 85 / 100");
  });
});

describe("the wiring", () => {
  it("reads own grades only when needed, and again after a re-grade", () => {
    expect(flat(panelHookRaw)).toContain(
      flat("ready && g && needsOwnGrade(g, uid) ? ownGradeKey(g, uid)"),
    );
    expect(panelHookRaw).toContain("g.gradedAt?.toMillis?.()");
    expect(panelHookRaw).toContain("/memberGrades/${uid}`");
    expect(groupsHookRaw).toContain(".filter(readsMemberGrades)");
    expect(groupsHookRaw).toContain("if (asked.current.has(key)) continue;");
  });

  it("keeps each read with its own assignment, so a reused page never shows another's grades", () => {
    expect(groupsHookRaw).toContain(
      "loaded && loaded.assignmentId === assignmentId ? loaded.map : NO_GROUPS",
    );
    expect(groupsHookRaw).toContain("`${assignmentId}|${g.id}|");
    expect(groupsHookRaw).toContain(
      "setReads((prev) => ({ ...prev, [key]: grades }));",
    );
  });

  it("shows grades through GradeBox, the group's rubric scores, and member grades on the row", () => {
    expect(studentRaw).toContain("<GradeBox submission={mySubmission} />");
    expect(parentRaw).toContain("<GradeBox submission={submission} />");
    expect(flat(parentRaw)).toContain(
      flat("submission={memberWork(work.submission, group.own)}"),
    );
    expect(flat(pageRaw)).toContain(
      flat(
        'submission={role === "parent" ? parentRubricWork(children, childGroups) : handIn.submission}',
      ),
    );
    expect(flat(pageRaw)).toContain(flat("memberGrades={groups.memberGrades}"));
    expect(flat(rosterRaw)).toContain(
      flat("groupGradeLine(s, row.members, own)"),
    );
  });

  it("reads the Gradebook column only for those the rules let read it (staff and the spectator)", () => {
    expect(recordRaw).toContain("const readsColumn = canViewRoster(role);");
    expect(flat(recordRaw)).toContain(
      flat('institutionId === "*" || !readsColumn ||'),
    );
  });

  it("offers Group assignment without a switch", () => {
    expect(formHookRaw).not.toContain("groupWorkFlag");
    expect(formHookRaw).not.toContain("groupAssignmentsEnabled");
    expect(formRaw).not.toContain("group.offered");
    expect(formRaw).toContain("<AssignmentGroupFields");
  });
});
