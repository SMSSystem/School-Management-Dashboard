import { describe, expect, it } from "vitest";
import { examScoreFields, round1 } from "../examGradebookFields";
import { resultFieldsFor } from "../examGradingLogic";
import {
  examColumnsOf,
  examResultsPath,
  isExamResult,
  withoutExamCells,
} from "../gradebookExamColumns";
import { flat } from "./sourceText";
import tableSrc from "../../scenes/(dashboard)/list/gradebook/GradebookTable.tsx?raw";
import pageSrc from "../../scenes/(dashboard)/list/gradebook/index.tsx?raw";
import editSrc from "../../scenes/(dashboard)/list/gradebook/ColumnEditModal.tsx?raw";
import resultsDataSrc from "../examResultsData.ts?raw";
import gradingSrc from "../examGrading.ts?raw";

// Exams in the Gradebook, PR EG-A1 (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md 4.4, 5, EG4, EG15, EG19, EG21).

const column = { id: "col1", maxScore: 50, columnWeight: 20 };

const entry = (
  update: boolean,
  col: typeof column | null,
  score = 18,
  maxScore = 20,
) =>
  resultFieldsFor({
    exam: {
      id: "e1",
      institutionId: "i1",
      termId: "t1",
      subjectId: "s1",
      classId: "c1",
      className: "Class 1",
      title: "Unit test",
      subjectName: "Maths",
      date: "2026-12-01",
    },
    student: { studentId: "u1", studentName: "Ann" },
    score,
    maxScore,
    grader: { uid: "t", name: "T" },
    update,
    serverTime: "now",
    column: col,
  });

describe("an exam score in a Gradebook column", () => {
  it("is rescaled to the column, rounded to one decimal place, with the Gradebook fields", () => {
    expect(examScoreFields(18, 20, column)).toEqual({
      score: 45,
      maxScore: 50,
      gradebookColumnId: "col1",
      columnWeight: 20,
      weight: 20,
      source: "gradebook",
    });
    expect(examScoreFields(7, 9, { ...column, maxScore: 10 }).score).toBe(7.8);
    expect(round1(2 / 3)).toBe(0.7);
  });

  it("keeps the score as it is when the out-of already matches, and never goes over the column", () => {
    expect(examScoreFields(13.5, 50, column).score).toBe(13.5);
    expect(examScoreFields(20, 20, column).score).toBe(50);
  });

  it("is written the same on the first write and on an update, so a re-grade keeps the column's out-of", () => {
    const created = entry(false, column).fields;
    const updated = entry(true, column, 19).fields;
    for (const fields of [created, updated]) {
      expect(fields).toMatchObject({
        maxScore: 50,
        gradebookColumnId: "col1",
        columnWeight: 20,
        source: "gradebook",
      });
    }
    expect(updated.score).toBe(47.5);
    expect(Object.keys(updated).sort()).toEqual([
      "columnWeight",
      "gradebookColumnId",
      "maxScore",
      "score",
      "source",
      "studentName",
      "weight",
    ]);
  });

  it("is written as today with no column", () => {
    expect(entry(true, null).fields).toEqual({
      studentName: "Ann",
      score: 18,
      maxScore: 20,
    });
    const created = entry(false, null).fields;
    expect(created).toMatchObject({
      score: 18,
      maxScore: 20,
      examId: "e1",
      assessmentType: "exam",
      teacherId: "t",
    });
    expect(created).not.toHaveProperty("gradebookColumnId");
    expect(created).not.toHaveProperty("source");
  });
});

describe("the Gradebook's exam columns", () => {
  const columns = [
    { id: "typed" },
    { id: "own", examId: "e1" },
    { id: "avg", examsAverage: true as const },
    { id: "picked" },
  ];
  const results = [
    { id: "r1", gradebookColumnId: "typed" },
    { id: "exam_e2_u1", gradebookColumnId: "picked", examId: "e2" },
    { id: "exam_e3_u1", examId: "e3" },
    { id: "examsavg_g_u1", gradebookColumnId: "avg" },
  ];

  it("are the columns that say so and those an exam's scores are already in", () => {
    expect(examColumnsOf(columns, results)).toEqual({
      own: "e1",
      avg: "",
      picked: "e2",
    });
  });

  it("know an exam's result and the Exams average's", () => {
    expect(isExamResult({ id: "x", examId: "e1" })).toBe(true);
    expect(isExamResult({ id: "examsavg_g_u1" })).toBe(true);
    expect(isExamResult({ id: "r1" })).toBe(false);
  });

  it("never have a typed score saved", () => {
    const dirty = { u1: { own: 3, typed: 4 }, u2: { picked: 1 } };
    expect(withoutExamCells(dirty, { own: "e1", picked: "e2" })).toEqual({
      u1: { typed: 4 },
    });
  });

  it("link to their exam's results, except the Exams column", () => {
    expect(examResultsPath("e1")).toBe("/dashboard/list/exams/e1/results");
    expect(examResultsPath("")).toBeNull();
  });
});

describe("the screens use them", () => {
  it("the table makes exam cells read-only and ignores typing in them", () => {
    const t = flat(tableSrc);
    expect(t).toContain(flat("readOnly={examCell}"));
    expect(t).toContain(flat("if (examCell) return;"));
  });

  it("the page saves no exam cells and tells the edit dialog which columns are the exam's", () => {
    const p = flat(pageSrc);
    expect(p).toContain(
      flat("dirtyScores: withoutExamCells(dirtyScores, examColumns),"),
    );
    // An exam column, except the Exams column once no exam uses it (PR EG-C1).
    expect(p).toContain(flat("examColumn={isExamColumn(editingColumn)}"));
    expect(p).toContain(
      flat(
        "c.id in examColumns && !(c.examsAverage === true && examsColumnUse === 0)",
      ),
    );
  });

  it("the edit dialog offers no Delete and locks the out-of on an exam column", () => {
    const e = flat(editSrc);
    expect(e).toContain(flat("readOnly={examColumn}"));
    expect(e).toContain(flat("To remove this column, change the exam"));
  });

  it("the results screen reads the exam's column and the writes use it", () => {
    expect(flat(resultsDataSrc)).toContain(
      flat("loadGradebookColumn(institutionId, exam)"),
    );
    // A column with no max score is treated as missing, so no score of 0 out of 0 is written.
    expect(flat(resultsDataSrc)).toContain(
      flat("if (!(maxScore > 0)) return 'missing';"),
    );
    expect(flat(gradingSrc)).toContain(flat("column: c.gradebookColumn"));
  });
});
