import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import {
  averageIdFor,
  averageOf,
  averagePlan,
  averageScoreFields,
  newAverageFields,
  partsFor,
  type AveragedExam,
  type ExamScore,
} from "../examsAverage";
import {
  EXAMS_COLUMN_ID,
  choiceFrom,
  choiceProblem,
  columnLinkChanges,
  examsColumnAtPublish,
  gradebookFieldsFor,
  ownColumnAtPublish,
} from "../examGradebookChoice";
import gradingSrc from "../examGrading.ts?raw";
import resultsDataSrc from "../examResultsData.ts?raw";
import deleteSrc from "../examDelete.ts?raw";
import syncSrc from "../examsAverageSync.ts?raw";
import optionsSrc from "../../hooks/useExamGradebookOptions.ts?raw";
import fieldsSrc from "../../components/forms/exam/ExamGradebookFields.tsx?raw";

// The Exams column (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG8, EG9, 4.4, PR EG-B1).

const exams: AveragedExam[] = [
  { id: "e1", finalized: true },
  { id: "e2", finalized: false },
];
const score = (
  examId: string,
  studentId: string,
  s: number,
  max: number,
): ExamScore => ({
  examId,
  studentId,
  studentName: studentId.toUpperCase(),
  score: s,
  maxScore: max,
});
const mapOf = (scores: ExamScore[]) =>
  new Map(scores.map((s) => [`${s.examId}/${s.studentId}`, s]));

describe("what each exam counts for a student (EG9)", () => {
  it("a released score counts as its percentage", () => {
    const parts = partsFor(
      "s1",
      exams,
      mapOf([score("e1", "s1", 18, 20)]),
      new Map(),
      true,
    );
    expect(parts[0]).toEqual({ examId: "e1", kind: "scored", percent: 90 });
  });

  it("no score on a finalized exam is missed (0); on one not finalized, nothing yet", () => {
    const parts = partsFor("s1", exams, new Map(), new Map(), true);
    expect(parts.map((p) => p.kind)).toEqual(["missed", "pending"]);
  });

  it("a student no longer in the class is never counted as missing an exam", () => {
    const parts = partsFor("gone", exams, new Map(), new Map(), false);
    expect(parts.map((p) => p.kind)).toEqual(["pending", "pending"]);
  });

  it("an excused student's exam doesn't count, even once finalized", () => {
    const excused = new Map([["e1", new Set(["s1"])]]);
    const parts = partsFor("s1", exams, new Map(), excused, true);
    expect(parts[0].kind).toBe("excused");
  });

  it("a score wins over an Excused mark (spec 12)", () => {
    const excused = new Map([["e1", new Set(["s1"])]]);
    const parts = partsFor(
      "s1",
      exams,
      mapOf([score("e1", "s1", 5, 10)]),
      excused,
      true,
    );
    expect(parts[0]).toEqual({ examId: "e1", kind: "scored", percent: 50 });
  });
});

describe("the average (EG8)", () => {
  it("is the mean of the counted percentages, rounded to one decimal place", () => {
    expect(
      averageOf([
        { examId: "a", kind: "scored", percent: 90 },
        { examId: "b", kind: "scored", percent: 66.666 },
        { examId: "c", kind: "missed" },
        { examId: "d", kind: "pending" },
        { examId: "e", kind: "excused" },
      ]),
    ).toBe(52.2);
  });

  it("is null when nothing counts yet", () => {
    expect(averageOf([{ examId: "a", kind: "pending" }])).toBeNull();
  });
});

describe("the writes a recompute makes", () => {
  const base = {
    gradebookId: "c_s_t",
    columnWeight: 20,
    exams,
    roster: [
      { uid: "s1", name: "Ann" },
      { uid: "s2", name: "Ben" },
    ],
  };

  it("creates a new average, and counts a missed finalized exam as 0", () => {
    const plan = averagePlan({
      ...base,
      scores: [score("e1", "s1", 18, 20)],
      stored: [],
    });
    expect(plan.set).toEqual([
      {
        id: averageIdFor("c_s_t", "s1"),
        studentId: "s1",
        studentName: "Ann",
        score: 90,
        isNew: true,
      },
      {
        id: averageIdFor("c_s_t", "s2"),
        studentId: "s2",
        studentName: "Ben",
        score: 0,
        isNew: true,
      },
    ]);
    expect(plan.remove).toEqual([]);
  });

  it("writes nothing when nothing changed, and updates a changed score or weight", () => {
    const scores = [score("e1", "s1", 18, 20)];
    const same = averagePlan({
      ...base,
      scores,
      stored: [
        {
          id: "examsavg_c_s_t_s1",
          studentId: "s1",
          score: 90,
          columnWeight: 20,
        },
        {
          id: "examsavg_c_s_t_s2",
          studentId: "s2",
          score: 0,
          columnWeight: 20,
        },
      ],
    });
    expect(same).toEqual({ set: [], remove: [] });
    const moved = averagePlan({
      ...base,
      columnWeight: 25,
      scores,
      stored: [
        {
          id: "examsavg_c_s_t_s1",
          studentId: "s1",
          score: 90,
          columnWeight: 20,
        },
        {
          id: "examsavg_c_s_t_s2",
          studentId: "s2",
          score: 0,
          columnWeight: 25,
        },
      ],
    });
    expect(moved.set.map((a) => [a.studentId, a.isNew])).toEqual([
      ["s1", false],
    ]);
  });

  it("deletes an average once no exam counts for the student (an exam dropped by its delete)", () => {
    const plan = averagePlan({
      ...base,
      exams: [{ id: "e2", finalized: false }],
      scores: [score("e1", "s1", 18, 20)],
      stored: [
        {
          id: "examsavg_c_s_t_s1",
          studentId: "s1",
          score: 90,
          columnWeight: 20,
        },
      ],
    });
    expect(plan.remove).toEqual(["examsavg_c_s_t_s1"]);
    expect(plan.set).toEqual([]);
  });

  it("leaves out scores of exams that don't use the column, and limits the plan to one student when asked", () => {
    const plan = averagePlan({
      ...base,
      scores: [score("other", "s1", 1, 20), score("e1", "s1", 10, 20)],
      stored: [],
      only: "s1",
    });
    expect(plan.set).toEqual([
      {
        id: "examsavg_c_s_t_s1",
        studentId: "s1",
        studentName: "Ann",
        score: 50,
        isNew: true,
      },
    ]);
  });

  it("an average's fields: out of 100 in the Exams column, and an update writes only what EG17 allows", () => {
    const fields = newAverageFields({
      institutionId: "i",
      classId: "c",
      subjectId: "s",
      termId: "t",
      studentId: "s1",
      studentName: "Ann",
      score: 90,
      columnWeight: 20,
      teacher: { uid: "t1", name: "T" },
      serverTime: "now",
    });
    expect(fields).toMatchObject({
      score: 90,
      maxScore: 100,
      gradebookColumnId: EXAMS_COLUMN_ID,
      columnWeight: 20,
      source: "gradebook",
      assessmentType: "exam",
      teacherId: "t1",
    });
    expect(fields).not.toHaveProperty("examId");
    expect(Object.keys(averageScoreFields(90, 20)).sort()).toEqual(
      [
        "columnWeight",
        "gradebookColumnId",
        "maxScore",
        "score",
        "source",
        "weight",
      ].sort(),
    );
  });
});

describe("choosing the Exams column", () => {
  it("is saved with its fixed column id and the weight its column is made with", () => {
    expect(
      gradebookFieldsFor(
        { mode: "exams_average", columnId: "", weight: "15" },
        "e1",
        undefined,
      ),
    ).toEqual({
      set: {
        gradebookMode: "exams_average",
        gradebookColumnId: EXAMS_COLUMN_ID,
        gradebookWeight: 15,
      },
      remove: [],
    });
    expect(
      choiceFrom({
        gradebookMode: "exams_average",
        gradebookColumnId: EXAMS_COLUMN_ID,
        gradebookWeight: 15,
      }),
    ).toEqual({
      mode: "exams_average",
      columnId: "",
      weight: "15",
    });
    expect(
      choiceProblem({ mode: "exams_average", columnId: "", weight: "150" }, []),
    ).toMatch(/weight/);
  });

  it("leaving a picked column for the Exams column clears the picked column; the Exams column is never marked", () => {
    expect(
      columnLinkChanges(
        { gradebookMode: "column", gradebookColumnId: "c1" },
        { mode: "exams_average", columnId: "", weight: "0" },
        "e1",
      ),
    ).toEqual([{ columnId: "c1", action: "clear" }]);
  });

  it("publishing makes the Exams column only when the gradebook has none", () => {
    const exam = {
      id: "e1",
      institutionId: "i",
      subjectId: "s",
      title: "Quiz",
      totalPoints: 20,
      gradebookWeight: 30,
      gradebookMode: "exams_average" as const,
    };
    expect(examsColumnAtPublish(exam, [{ id: "c1", order: 4 }], "t1")).toEqual({
      columnId: EXAMS_COLUMN_ID,
      create: expect.objectContaining({
        label: "Exams",
        assessmentType: "exam",
        maxScore: 100,
        columnWeight: 30,
        order: 5,
        createdBy: "t1",
        examsAverage: true,
      }),
    });
    expect(
      examsColumnAtPublish(exam, [{ id: EXAMS_COLUMN_ID }], "t1"),
    ).toBeNull();
    expect(ownColumnAtPublish(exam, [], "t1")).toBeNull();
    expect(
      examsColumnAtPublish({ ...exam, gradebookMode: "own_column" }, [], "t1"),
    ).toBeNull();
  });
});

describe("the wiring", () => {
  it("an Exams-column exam's own scores stay plain results", () => {
    expect(flat(resultsDataSrc)).toContain(
      flat("exam.gradebookMode === 'exams_average') return null;"),
    );
  });

  it("the averages are recomputed after each change to an Exams-column exam's released scores", () => {
    const g = flat(gradingSrc);
    expect(g).toContain(
      flat("if (e.gradebookMode !== 'exams_average') return;"),
    );
    expect(g).toContain(flat("if (releasedAny) await refreshExamsAverage(c);"));
    expect(g).toContain(flat("if (released) await refreshExamsAverage(c, p);"));
    expect(g).toContain(
      flat("if (grades.length > 0) await refreshExamsAverage(c);"),
    );
    expect(g).toContain(
      flat("if (pending.length > 0) await refreshExamsAverage(c);"),
    );
    expect(g).toContain(
      flat("await refreshExamsAverage(c); return deleteAttempts(c, attempts);"),
    );
  });

  it("deleting an Exams-column exam recomputes the averages without it", () => {
    const d = flat(deleteSrc);
    expect(d).toContain(
      flat("await dropFromExamsAverage(p.institutionId, exam, p.actor);"),
    );
    expect(d).toContain(
      flat(
        "if (exam.gradebookMode !== 'exams_average' || exam.status === 'draft'",
      ),
    );
    expect(d).toContain(flat("departmentId: exam.departmentId,"));
  });

  it("a failed recompute leaves a console warning instead of failing silently", () => {
    expect(flat(gradingSrc)).toContain(
      flat(".catch((err) => console.warn('Exams average not updated', err));"),
    );
    expect(flat(deleteSrc)).toContain(
      flat(
        ".catch((err) => console.warn('Exams average not updated after the delete', err));",
      ),
    );
  });

  it("the recompute reads with equality filters only and skips the roster for one student", () => {
    const s = flat(syncSrc);
    expect(s).toContain(flat('where("gradebookMode", "==", "exams_average")'));
    expect(s).toContain(flat('where("assessmentType", "==", "exam")'));
    expect(s).toContain(flat("if (!columnSnap.exists()) return 0;"));
    expect(s).not.toMatch(/orderBy|where\([^)]*"(<|>|<=|>=|!=)"/);
  });

  it("the form offers the Exams column and says how it counts", () => {
    expect(flat(fieldsSrc)).toContain(flat('mode: "exams_average"'));
    expect(flat(fieldsSrc)).toContain(
      flat("A missed exam counts as 0 once the exam is finalized."),
    );
    expect(flat(optionsSrc)).toContain(
      flat('where("gradebookMode", "==", "exams_average")'),
    );
  });
});
