import { describe, expect, it } from "vitest";
import {
  choiceFrom,
  choiceProblem,
  columnLinkChanges,
  emptyColumnsOf,
  gradebookFieldsFor,
  needsFirstGradebookWarning,
  ownColumnAtPublish,
  ownColumnIdFor,
  publishColumnInput,
} from "../examGradebookChoice";
import { flat } from "./sourceText";
import formSrc from "../../components/forms/ExamForm.tsx?raw";
import contentSrc from "../examContent.ts?raw";
import builderSrc from "../../hooks/useExamBuilder.ts?raw";

// The exam form's Gradebook choice (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 3.1, EG13, EG14, EG18, EG20,
// PR EG-A2).

const none = { mode: "none" as const, columnId: "", weight: "0" };
const picked = (columnId: string) => ({
  mode: "column" as const,
  columnId,
  weight: "0",
});
const own = (weight = "20") => ({
  mode: "own_column" as const,
  columnId: "",
  weight,
});

describe("the choice the form starts with", () => {
  it("is the exam's, or Not in the Gradebook", () => {
    expect(choiceFrom(undefined)).toEqual(none);
    expect(choiceFrom({ gradebookMode: "none" })).toEqual(none);
    expect(
      choiceFrom({ gradebookMode: "column", gradebookColumnId: "c1" }),
    ).toEqual(picked("c1"));
    expect(
      choiceFrom({
        gradebookMode: "own_column",
        gradebookColumnId: "exam_e1",
        gradebookWeight: 15,
      }),
    ).toEqual(own("15"));
  });
});

describe("the columns an exam may be put in (EG14)", () => {
  const columns = [
    { id: "typed" },
    { id: "free" },
    { id: "other", examId: "e2" },
    { id: "mine", examId: "e1" },
    { id: "avg", examsAverage: true as const },
    { id: "gone", examId: "e9", examDeleted: true as const },
    { id: "homework" },
  ];
  // "typed" holds scores; an assignment is graded into "homework".
  const taken = new Set(["typed", "homework"]);

  it("are the empty ones no other exam or assignment uses, never the Exams column or a deleted exam's", () => {
    expect(emptyColumnsOf(columns, taken, "e1").map((c) => c.id)).toEqual([
      "free",
      "mine",
    ]);
    expect(emptyColumnsOf(columns, taken).map((c) => c.id)).toEqual(["free"]);
  });
});

describe("the first-Gradebook-result warning (EG13)", () => {
  it("shows for a choice when the class's subject has no Gradebook result yet", () => {
    expect(needsFirstGradebookWarning("column", [])).toBe(true);
    expect(needsFirstGradebookWarning("own_column", [{}])).toBe(false);
    expect(needsFirstGradebookWarning("none", [])).toBe(false);
  });
});

describe("a choice's problems", () => {
  const pickable = [{ id: "free" }];
  it("needs an empty column picked, and a whole-number weight from 0 to 100", () => {
    expect(choiceProblem(none, pickable)).toBeNull();
    expect(choiceProblem(picked("free"), pickable)).toBeNull();
    expect(choiceProblem(picked(""), pickable)).toMatch(/Choose an empty/);
    expect(choiceProblem(picked("typed"), pickable)).toMatch(/Choose an empty/);
    expect(choiceProblem(own("100"), pickable)).toBeNull();
    for (const w of ["", "101", "-1", "12.5", "x"])
      expect(choiceProblem(own(w), pickable)).toMatch(/whole number/);
  });
});

describe("the exam fields a save writes", () => {
  it("are nothing for an exam that never had a choice and still has none", () => {
    expect(gradebookFieldsFor(none, "e1", undefined)).toEqual({
      set: {},
      remove: [],
    });
  });

  it("leave the Gradebook, removing the column and weight", () => {
    expect(
      gradebookFieldsFor(none, "e1", { gradebookMode: "own_column" }),
    ).toEqual({
      set: { gradebookMode: "none" },
      remove: ["gradebookColumnId", "gradebookWeight"],
    });
  });

  it("name a picked column, or the exam's own column with its weight (EG18)", () => {
    expect(gradebookFieldsFor(picked("c1"), "e1", undefined)).toEqual({
      set: { gradebookMode: "column", gradebookColumnId: "c1" },
      remove: [],
    });
    expect(
      gradebookFieldsFor(picked("c1"), "e1", {
        gradebookMode: "own_column",
        gradebookWeight: 5,
      }).remove,
    ).toEqual(["gradebookWeight"]);
    expect(gradebookFieldsFor(own("20"), "e1", undefined).set).toEqual({
      gradebookMode: "own_column",
      gradebookColumnId: "exam_e1",
      gradebookWeight: 20,
    });
    expect(ownColumnIdFor("e1")).toBe("exam_e1");
  });
});

describe("the columns a save marks or clears", () => {
  it("marks a newly picked column and clears the one the exam left", () => {
    expect(columnLinkChanges(undefined, picked("c1"), "e1")).toEqual([
      { columnId: "c1", action: "mark" },
    ]);
    expect(
      columnLinkChanges(
        { gradebookMode: "column", gradebookColumnId: "c1" },
        picked("c2"),
        "e1",
      ),
    ).toEqual([
      { columnId: "c1", action: "clear" },
      { columnId: "c2", action: "mark" },
    ]);
    expect(
      columnLinkChanges(
        { gradebookMode: "column", gradebookColumnId: "c1" },
        picked("c1"),
        "e1",
      ),
    ).toEqual([]);
  });

  it("treats the old column as left when the exam moves to another class, subject or term", () => {
    expect(
      columnLinkChanges(
        { gradebookMode: "column", gradebookColumnId: "c1" },
        picked("c1"),
        "e1",
        true,
      ),
    ).toEqual([
      { columnId: "c1", action: "clear" },
      { columnId: "c1", action: "mark" },
    ]);
    expect(
      columnLinkChanges(
        { gradebookMode: "own_column", gradebookColumnId: "exam_e1" },
        own("30"),
        "e1",
        true,
      ),
    ).toEqual([
      { columnId: "exam_e1", action: "clear" },
      { columnId: "exam_e1", action: "delete" },
    ]);
  });

  it("clears and deletes the exam's own column when the exam leaves it (EG11)", () => {
    expect(
      columnLinkChanges(
        { gradebookMode: "own_column", gradebookColumnId: "exam_e1" },
        none,
        "e1",
      ),
    ).toEqual([
      { columnId: "exam_e1", action: "clear" },
      { columnId: "exam_e1", action: "delete" },
    ]);
    expect(
      columnLinkChanges(
        { gradebookMode: "own_column", gradebookColumnId: "exam_e1" },
        own("30"),
        "e1",
      ),
    ).toEqual([]);
  });
});

describe("the own column made at publish (EG20)", () => {
  const exam = {
    id: "e1",
    institutionId: "i1",
    subjectId: "s1",
    title: " Unit test ",
    date: "2026-12-20",
    totalPoints: 40,
    gradebookMode: "own_column" as const,
    gradebookWeight: 25,
  };

  it("is made out of the exam's total points, after the other columns", () => {
    const plan = ownColumnAtPublish(
      exam,
      [
        { id: "a", order: 1 },
        { id: "b", order: 4 },
      ],
      "t1",
    );
    expect(plan).toEqual({
      columnId: "exam_e1",
      create: {
        label: "Unit test",
        assessmentType: "exam",
        maxScore: 40,
        columnWeight: 25,
        order: 5,
        date: "2026-12-20",
        institutionId: "i1",
        subjectId: "s1",
        createdBy: "t1",
        examId: "e1",
      },
    });
  });

  it("only brings its max score up to date when it exists, and is nothing for other choices", () => {
    expect(
      ownColumnAtPublish(exam, [{ id: "exam_e1", order: 2 }], "t1"),
    ).toEqual({ columnId: "exam_e1", update: { maxScore: 40 } });
    expect(
      ownColumnAtPublish({ ...exam, gradebookMode: "column" }, [], "t1"),
    ).toBeNull();
  });
});

describe("the publish step's input", () => {
  it("takes the exam's Gradebook fields, with a blank title and no points as empty", () => {
    expect(
      publishColumnInput(
        {
          id: "e1",
          classId: "c1",
          subjectId: "s1",
          termId: "t1",
          gradebookMode: "own_column",
          gradebookWeight: 10,
        },
        "i1",
      ),
    ).toEqual({
      id: "e1",
      institutionId: "i1",
      classId: "c1",
      subjectId: "s1",
      termId: "t1",
      title: "",
      date: undefined,
      totalPoints: 0,
      gradebookMode: "own_column",
      gradebookWeight: 10,
    });
  });
});

describe("the screens use it", () => {
  it("the form shows the section and saves its fields and column links", () => {
    const f = flat(formSrc);
    expect(f).toContain(flat("<ExamGradebookFields"));
    expect(f).toContain(flat("p.gradebook.examFields(examId, !newExamRef)"));
    expect(f).toContain(
      flat("p.gradebook.queueColumnLinks(batch, institutionId, examId, {"),
    );
    expect(f).toContain(flat("if (gradebook.blocker) {"));
  });

  it("publishing makes the own column or the Exams column, with the exam's Gradebook fields", () => {
    expect(flat(contentSrc)).toContain(
      flat(
        "if (p.to === 'published' && (p.gradebook?.gradebookMode === 'own_column' || p.gradebook?.gradebookMode === 'exams_average'))",
      ),
    );
    expect(flat(contentSrc)).toContain(
      flat(
        "const plan = ownColumnAtPublish(exam, columns, actorUid) ?? examsColumnAtPublish(exam, columns, actorUid);",
      ),
    );
    expect(flat(builderSrc)).toContain(
      flat("gradebook: publishColumnInput(exam, institutionId)"),
    );
  });
});
