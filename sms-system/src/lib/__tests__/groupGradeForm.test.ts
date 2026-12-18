import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase/firestore";
import {
  checkIndividualGrades,
  groupGradeToSave,
  groupGradeLine,
  openingMode,
  readsMemberGrades,
  startingGroupForm,
  switchMode,
  withEveryMemberScore,
} from "../groupGradeForm";
import { dueGroupRemovals } from "../submissionUpload/fileRemoval";
import type { GroupSubmission } from "../groupRoster";
import { flat } from "./sourceText";
import hookRaw from "../../hooks/useGroupGrading.ts?raw";
import dialogRaw from "../../scenes/(dashboard)/list/assignments/[id]/GroupGradeDialog.tsx?raw";
import rosterRaw from "../../scenes/(dashboard)/list/assignments/[id]/GroupRosterTable.tsx?raw";
import dueHookRaw from "../../hooks/useDueFileRemoval.ts?raw";
import gradeDialogRaw from "../../scenes/(dashboard)/list/assignments/[id]/GradeDialog.tsx?raw";

// The group grade dialog (GROUP_WORK_SPEC.md section 6, PR W3b1).

const members = [
  { uid: "s1", name: "Ana" },
  { uid: "s2", name: "Ben" },
];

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

const groupAssignment = (gradeMode: "shared" | "individual") => ({
  groupWork: { setId: "set1", gradeMode },
  gradingMode: "gradebook" as const,
});

describe("the mode the dialog opens in (GW9)", () => {
  it("is the assignment's default until the group is graded, then the mode it was graded in", () => {
    expect(openingMode(sub(), groupAssignment("individual"))).toBe(
      "individual",
    );
    expect(openingMode(null, groupAssignment("shared"))).toBe("shared");
    expect(
      openingMode(
        sub({ status: "graded", gradeMode: "shared" }),
        groupAssignment("individual"),
      ),
    ).toBe("shared");
    expect(
      openingMode(
        sub({ status: "returned", gradeMode: "individual" }),
        groupAssignment("shared"),
      ),
    ).toBe("shared");
  });

  it("reads the members' own grades only for a group last graded individually (16.4)", () => {
    expect(
      readsMemberGrades(sub({ status: "graded", gradeMode: "individual" })),
    ).toBe(true);
    expect(
      readsMemberGrades(sub({ status: "graded", gradeMode: "shared" })),
    ).toBe(false);
    expect(readsMemberGrades(sub())).toBe(false);
  });
});

describe("the starting values", () => {
  it("starts each member from their own grade, or the shared one", () => {
    const form = startingGroupForm({
      submission: sub({ status: "graded", gradeMode: "individual" }),
      assignment: groupAssignment("individual"),
      columnMaxScore: 10,
      memberIds: ["s1", "s2"],
      ownGrades: { s1: { score: 7, maxScore: 10, feedback: "Good" } },
    });
    expect(form.mode).toBe("individual");
    expect(form.maxScore).toBe("10");
    expect(form.members).toEqual({
      s1: { score: "7", feedback: "Good" },
      s2: { score: "", feedback: "" },
    });
  });

  it("ignores old own grades once the group was graded shared, copying the shared grade", () => {
    const form = startingGroupForm({
      submission: sub({
        status: "graded",
        gradeMode: "shared",
        grade: 8,
        maxGrade: 10,
        feedback: "Nice",
      }),
      assignment: groupAssignment("shared"),
      columnMaxScore: 10,
      memberIds: ["s1", "s2"],
      ownGrades: { s1: { score: 3, maxScore: 10 } },
    });
    expect(form.score).toBe("8");
    expect(form.feedback).toBe("Nice");
    expect(form.members.s1.score).toBe("8");
    expect(form.members.s2.score).toBe("8");
  });

  it("switching to Individual copies the shared score into members without one", () => {
    const base = startingGroupForm({
      submission: sub(),
      assignment: groupAssignment("shared"),
      columnMaxScore: 10,
      memberIds: ["s1", "s2"],
      ownGrades: {},
    });
    const typed = {
      ...base,
      score: "9",
      members: { ...base.members, s2: { score: "5", feedback: "" } },
    };
    const next = switchMode(typed, "individual");
    expect(next.mode).toBe("individual");
    expect(next.members.s1.score).toBe("9");
    expect(next.members.s2.score).toBe("5");
    expect(withEveryMemberScore(next, "6").members.s2.score).toBe("6");
  });
});

describe("Individual mode's check", () => {
  it("names the first member without a grade, and refuses a score over the maximum", () => {
    expect(
      checkIndividualGrades(
        members,
        { s1: { score: "7", feedback: "" }, s2: { score: "", feedback: "" } },
        "10",
      ),
    ).toEqual({ error: "Enter a grade for Ben." });
    expect(
      checkIndividualGrades(
        members,
        { s1: { score: "11", feedback: "" }, s2: { score: "4", feedback: "" } },
        "10",
      ),
    ).toEqual({ error: "Ana's score cannot exceed the max score." });
  });

  it("returns every member's grade, with feedback only when given", () => {
    expect(
      checkIndividualGrades(
        members,
        {
          s1: { score: "7", feedback: " Good " },
          s2: { score: "0", feedback: "" },
        },
        "10",
      ),
    ).toEqual({
      grades: {
        s1: { score: 7, maxScore: 10, feedback: "Good" },
        s2: { score: 0, maxScore: 10 },
      },
    });
  });
});

describe("Save Grade's checks", () => {
  const form = (over: object) => ({
    ...startingGroupForm({
      submission: sub(),
      assignment: groupAssignment("shared"),
      columnMaxScore: 10,
      memberIds: ["s1", "s2"],
      ownGrades: {},
    }),
    ...over,
  });

  it("sends a shared grade with its feedback, or each member's in Individual mode", () => {
    expect(
      groupGradeToSave(
        form({ score: "8", feedback: " Nice " }),
        members,
        [],
        {},
      ),
    ).toEqual({
      mode: "shared",
      shared: { score: 8, maxScore: 10, feedback: "Nice" },
      individual: {},
      rubricScoring: undefined,
    });
    const each = groupGradeToSave(
      form({
        mode: "individual",
        members: {
          s1: { score: "6", feedback: "" },
          s2: { score: "9", feedback: "" },
        },
      }),
      members,
      [],
      {},
    );
    expect(each).toMatchObject({
      mode: "individual",
      shared: null,
      individual: { s1: { score: 6 }, s2: { score: 9 } },
    });
  });

  it("refuses a shared score over the maximum, and an Individual save with a member missing", () => {
    expect(groupGradeToSave(form({ score: "12" }), members, [], {})).toEqual({
      error: "Score cannot exceed the max score.",
    });
    expect(
      groupGradeToSave(form({ mode: "individual" }), members, [], {}),
    ).toEqual({ error: "Enter a grade for Ana." });
  });
});

describe("the group row's grade line", () => {
  it("says not graded, the shared grade, or graded individually", () => {
    expect(groupGradeLine(null)).toBeNull();
    expect(groupGradeLine(sub())).toBe("Not graded yet");
    expect(
      groupGradeLine(
        sub({ status: "graded", gradeMode: "shared", grade: 8, maxGrade: 10 }),
      ),
    ).toBe("Grade: 8 / 10");
    expect(
      groupGradeLine(sub({ status: "graded", gradeMode: "individual" })),
    ).toBe("Graded individually");
  });
});

describe("groups' files past their date (16.3, PR W3b1)", () => {
  it("are due on the staff page too, each with its group id", () => {
    const past = Timestamp.fromMillis(1_000);
    expect(
      dueGroupRemovals(
        {
          g1: {
            filesRemoved: false,
            filesDeleteAt: past,
            uploadId: "u1",
            fileSizes: [5],
            totalBytes: 5,
          },
          g2: { filesRemoved: true, filesDeleteAt: past, uploadId: "u2" },
        },
        2_000,
      ),
    ).toEqual([
      {
        studentId: "g1",
        groupId: "g1",
        uploadId: "u1",
        fileSizes: [5],
        totalBytes: 5,
      },
    ]);
    expect(flat(dueHookRaw)).toContain(
      flat("dueGroupRemovals(groupSubmissions, now)"),
    );
  });
});

describe("the wiring", () => {
  it("saves and returns through W3a's functions, and reads own grades only for individual grading", () => {
    expect(hookRaw).toContain("await gradeGroupSubmission({");
    expect(hookRaw).toContain("await returnGroupSubmission({");
    expect(flat(hookRaw)).toContain(
      flat(
        "if (!readsMemberGrades(sub) || !institutionId || !p.assignment) return;",
      ),
    );
    expect(hookRaw).toContain("/memberGrades`");
    expect(hookRaw).toContain("err instanceof GroupGradePartialError");
  });

  it("offers Shared and Individual as a radio group, and Try again after a partial save", () => {
    expect(dialogRaw).toContain('type="radio"');
    expect(dialogRaw).toContain("<fieldset");
    expect(dialogRaw).toContain("<legend");
    expect(flat(dialogRaw)).toContain(
      flat('saveLabel={g.retry ? "Try again" : "Save Grade"}'),
    );
    expect(dialogRaw).toContain('who="the group"');
  });

  it("gives the Grade button to editors only, not the spectator (GW16)", () => {
    expect(flat(rosterRaw)).toContain(flat("{s && editor && (<div"));
    expect(flat(rosterRaw)).toContain(
      flat("onClick={() => openGroupGrading(row)}"),
    );
    expect(flat(rosterRaw)).toContain(
      flat('{s.status === "graded" ? "Re-grade" : "Grade"}'),
    );
  });
});

describe("the members' own grades read", () => {
  it("keeps Save off when it fails, so the shared score can't overwrite them", () => {
    expect(flat(hookRaw)).toContain(
      flat("if (!t || !form || loadFailed) return;"),
    );
    expect(hookRaw).toContain("setLoadFailed(true);");
    expect(flat(dialogRaw)).toContain(flat("saveDisabled={g.loadFailed}"));
    expect(flat(gradeDialogRaw)).toContain(
      flat("disabled={gradingLoading || offline || saveDisabled}"),
    );
  });

  it("ignores a read that lands after the dialog closed or opened another group", () => {
    expect(hookRaw).toContain("const seq = ++openSeq.current;");
    expect(hookRaw).toContain("openSeq.current += 1;");
    // Both the success and the failure path check the dialog is still the one that asked.
    expect(hookRaw.split("if (seq !== openSeq.current) return;").length).toBe(
      3,
    );
    expect(hookRaw).toContain(
      "if (seq === openSeq.current) setLoadingOwn(false);",
    );
  });
});
