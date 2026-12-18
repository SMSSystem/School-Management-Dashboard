import { describe, expect, it, vi } from "vitest";
import {
  batchesOf,
  firstResultByStudent,
  resultIdsByStudent,
  GroupGradeIncompleteError,
  GroupGradePartialError,
  memberGradesFor,
  memberResultFields,
  membersToWrite,
  partialGradeMessage,
  RESULT_BATCH_SIZE,
  startingIndividualGrades,
} from "../groupGradingPlan";
import { findColumnResult } from "../gradebookLogic";
import { flat } from "./sourceText";
import groupGradingRaw from "../groupGrading.ts?raw";
import batchesRaw from "../groupGradingBatches.ts?raw";
import gradingRaw from "../grading.ts?raw";
import gradebookSaveRaw from "../gradebookSave.ts?raw";

vi.mock("../firebase", () => ({ db: {} }));

const members = ["s1", "s2", "s3"];
const shared = { score: 8, maxScore: 10, feedback: "Well argued" };

describe("each member's grade (GW9)", () => {
  it("copies a shared grade to every member, keeping the feedback on the group", () => {
    expect(memberGradesFor("shared", members, shared, {})).toEqual({
      s1: { score: 8, maxScore: 10 },
      s2: { score: 8, maxScore: 10 },
      s3: { score: 8, maxScore: 10 },
    });
  });
  it("takes each member's own grade, and refuses until every member has one", () => {
    const own = {
      s1: { score: 9, maxScore: 10 },
      s2: { score: 7, maxScore: 10, feedback: "Late" },
    };
    expect(() => memberGradesFor("individual", members, null, own)).toThrow(
      GroupGradeIncompleteError,
    );
    try {
      memberGradesFor("individual", members, null, own);
    } catch (e) {
      expect((e as GroupGradeIncompleteError).missing).toEqual(["s3"]);
    }
    const all = { ...own, s3: { score: 6, maxScore: 10 } };
    expect(memberGradesFor("individual", members, null, all)).toEqual(all);
  });
  it("refuses a shared save with no grade", () => {
    expect(() => memberGradesFor("shared", members, null, {})).toThrow(
      GroupGradeIncompleteError,
    );
  });
  it("starts individual grades from the shared grade, keeping any already given (switching modes)", () => {
    expect(
      startingIndividualGrades(
        members,
        { score: 8, maxScore: 10 },
        { s2: { score: 5, maxScore: 10 } },
      ),
    ).toEqual({
      s1: { score: 8, maxScore: 10 },
      s2: { score: 5, maxScore: 10 },
      s3: { score: 8, maxScore: 10 },
    });
    expect(startingIndividualGrades(members, null, {})).toEqual({});
  });
});

describe("the members' results (GW12, spec 4.5)", () => {
  const context = {
    assignment: {
      id: "a1",
      title: "Essay",
      classId: "c1",
      className: "Grade 7A",
      termId: "t1",
      subjectId: "sub1",
      departmentId: "d1",
      gradebookColumnId: "col1",
    },
    institutionId: "inst1",
    columnWeight: 20,
    group: { groupId: "g1", setId: "set1" },
    graderId: "t1u",
    graderName: "Ms Teacher",
  };
  it("writes a Gradebook result naming the group, its set and its submission", () => {
    expect(
      memberResultFields(
        context,
        { uid: "s1", name: "Ana" },
        { score: 8, maxScore: 10 },
      ),
    ).toEqual({
      studentId: "s1",
      studentName: "Ana",
      classId: "c1",
      className: "Grade 7A",
      termId: "t1",
      institutionId: "inst1",
      subjectId: "sub1",
      assessmentName: "Essay",
      assessmentType: "coursework",
      score: 8,
      maxScore: 10,
      teacherId: "t1u",
      teacherName: "Ms Teacher",
      departmentId: "d1",
      assignmentId: "a1",
      weight: 20,
      columnWeight: 20,
      gradebookColumnId: "col1",
      source: "gradebook",
      groupId: "g1",
      groupSetId: "set1",
      groupSubmissionId: "g1",
    });
  });
  it("finds a student's result in a column, never another column's", () => {
    const results = [
      { id: "r1", studentId: "s1", gradebookColumnId: "col2" },
      { id: "r2", studentId: "s1", gradebookColumnId: "col1" },
    ];
    expect(findColumnResult(results, "col1", "s1")?.id).toBe("r2");
    expect(findColumnResult(results, "col1", "s2")).toBeUndefined();
  });
});

describe("batches and retries", () => {
  it("splits 30 members into batches of 8 (the rule-call limit)", () => {
    const thirty = Array.from({ length: 30 }, (_, i) => `s${i}`);
    expect(RESULT_BATCH_SIZE).toBe(8);
    expect(batchesOf(thirty).map((b) => b.length)).toEqual([8, 8, 8, 6]);
    expect(batchesOf([])).toEqual([]);
  });
  it("on a retry, writes only the results missing, different or not yet the group's", () => {
    const grades = memberGradesFor("shared", members, shared, {});
    const saved = [
      { id: "r1", studentId: "s1", score: 8, maxScore: 10, groupId: "g1" },
      { id: "r2", studentId: "s2", score: 6, maxScore: 10, groupId: "g1" },
    ];
    expect(membersToWrite(grades, saved, "g1")).toEqual(["s2", "s3"]);
    expect(
      membersToWrite(grades, [{ ...saved[0], groupId: undefined }], "g1"),
    ).toEqual(["s1", "s2", "s3"]);
  });
  it("says how far a save got", () => {
    expect(partialGradeMessage(8, 30)).toBe(
      "Grades saved for 8 of 30 members. Try again.",
    );
    expect(new GroupGradePartialError(2, 3).message).toBe(
      "Grades saved for 2 of 3 members. Try again.",
    );
    expect(new GroupGradePartialError(2, 3, null, "return").message).toBe(
      "The work was returned, but the grades of 1 of 3 members are still in the Gradebook. Try again.",
    );
  });
});

describe("the wiring", () => {
  it("saves the group's grade before the members' results, and returns the group before deleting them", () => {
    const g = flat(groupGradingRaw);
    expect(g.indexOf(flat("await saveGroupGrade(p, r);"))).toBeLessThan(
      g.indexOf(flat("addMemberResults(")),
    );
    expect(g.indexOf(flat("addGroupReturn(batch, db, r,"))).toBeLessThan(
      g.indexOf(flat("addMemberReturns(batch, db, r,")),
    );
    // A group already returned isn't returned twice on a retry.
    expect(g).toContain(flat('if (group.status !== "returned") {'));
  });
  it("copies the rubric once for the group and keeps individual grades in memberGrades (GW10)", () => {
    const b = flat(batchesRaw);
    expect(b).toContain(
      flat("...feedbackAndRubricFields(undefined, g.rubricScoring)"),
    );
    expect(b).toContain(flat("`${groupPath(r)}/memberGrades/${uid}`"));
    expect(b).not.toContain(flat('from "./firebase"'));
  });
  it("writes every result through one helper (spec section 14)", () => {
    expect(flat(gradingRaw)).toContain(
      flat(
        "upsertResult(batch, db, institutionId, existingResultId, resultFields);",
      ),
    );
    expect(flat(gradebookSaveRaw)).toContain(
      flat("findColumnResult(results, colId, studentId)"),
    );
    expect(flat(gradingRaw)).toContain(
      flat(
        "gradebookIdOf(assignment.classId, assignment.subjectId, assignment.termId)",
      ),
    );
  });
});

describe("a column with two results for one student (older data)", () => {
  it("uses the first, as the Gradebook shows it, for the retry check and the write", () => {
    const saved = [
      { id: "r1", studentId: "s1", score: 85, maxScore: 100 },
      { id: "r2", studentId: "s1", score: 72, maxScore: 100, groupId: "g1" },
    ];
    expect(firstResultByStudent(saved).get("s1")?.id).toBe("r1");
    expect(
      membersToWrite({ s1: { score: 72, maxScore: 100 } }, saved, "g1"),
    ).toEqual(["s1"]);
    expect(groupGradingRaw).toContain(
      "existingResultId: existing.get(uid)?.id ?? null,",
    );
  });
});

describe("a group Return with two results for one student (older data)", () => {
  it("deletes both, as a student's own Return does", () => {
    const ids = resultIdsByStudent([
      { id: "r1", studentId: "s1" },
      { id: "r2", studentId: "s1" },
      { id: "r3", studentId: "s2" },
    ]);
    expect(ids.get("s1")).toEqual(["r1", "r2"]);
    expect(ids.get("s2")).toEqual(["r3"]);
    expect(groupGradingRaw).toContain(
      "resultIds: chunk.flatMap((uid) => own.get(uid) ?? []),",
    );
  });
});
