import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import {
  batchesOf,
  changeBlocker,
  entryUpdates,
  moveSummary,
  movedNotice,
  movesExamsAverage,
  ownColumnLeft,
  sameAsSaved,
  targetColumn,
} from "../examGradebookMove";
import { averagePlan } from "../examsAverage";
import { examGradebookDetail } from "../teacherAudit";
import runSrc from "../examGradebookMoveRun.ts?raw";
import hookSrc from "../../hooks/useExamGradebookChange.ts?raw";
import excusedHookSrc from "../../hooks/useExamExcused.ts?raw";
import optionsSrc from "../../hooks/useExamGradebookOptions.ts?raw";
import pageSrc from "../../scenes/(dashboard)/list/exams/results/index.tsx?raw";
import resultsHookSrc from "../../hooks/useExamResults.ts?raw";
import columnUseSrc from "../../hooks/useExamsColumnUse.ts?raw";
import gradebookSrc from "../../scenes/(dashboard)/list/gradebook/index.tsx?raw";
import rulesSrc from "../../../firestore.rules?raw";

// Changing a published online exam's Gradebook choice (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG5, EG11,
// 3.2, 5.5, PR EG-C1), and Delete on an unused Exams column.

const choice = (mode: string, columnId = "", weight = "20") =>
  ({ mode, columnId, weight }) as Parameters<typeof targetColumn>[0];
const exam = { id: "e1", totalPoints: 20 };
const picked = { id: "col1", maxScore: 50, columnWeight: 10 };
const entries = [
  { id: "exam_e1_s1", studentId: "s1" },
  { id: "exam_e1_s2", studentId: "s2" },
  { id: "exam_e1_gone", studentId: "gone" },
];
const grades = [
  { studentId: "s1", score: 18, maxScore: 20, resultSynced: true },
  { studentId: "s2", score: 7, maxScore: 20, resultSynced: true },
];

describe("where the scores go", () => {
  it("a picked column, its own column, or none for none and the Exams column", () => {
    expect(targetColumn(choice("column", "col1"), exam, [picked])).toEqual(
      picked,
    );
    expect(targetColumn(choice("column", "gone"), exam, [picked])).toBeNull();
    expect(targetColumn(choice("own_column"), exam, [])).toEqual({
      id: "exam_e1",
      maxScore: 20,
      columnWeight: 20,
    });
    expect(targetColumn(choice("none"), exam, [picked])).toBeNull();
    expect(targetColumn(choice("exams_average"), exam, [picked])).toBeNull();
  });

  it("keeps an existing own column's weight when the exam returns to it", () => {
    expect(
      targetColumn(choice("own_column", "", "5"), exam, [], {
        maxScore: 20,
        columnWeight: 30,
      }),
    ).toEqual({ id: "exam_e1", maxScore: 20, columnWeight: 30 });
  });
});

describe("each entry's new fields (5.5)", () => {
  it("into a column: rescaled from the grade, with the Gradebook fields", () => {
    const out = entryUpdates(entries, grades, picked);
    expect(out).toEqual([
      {
        id: "exam_e1_s1",
        set: {
          score: 45,
          maxScore: 50,
          gradebookColumnId: "col1",
          columnWeight: 10,
          weight: 10,
          source: "gradebook",
        },
        remove: [],
      },
      {
        id: "exam_e1_s2",
        set: {
          score: 17.5,
          maxScore: 50,
          gradebookColumnId: "col1",
          columnWeight: 10,
          weight: 10,
          source: "gradebook",
        },
        remove: [],
      },
    ]);
  });

  it("out of a column: the exam's own score, without the Gradebook fields", () => {
    const [first] = entryUpdates(entries, grades, null);
    expect(first).toEqual({
      id: "exam_e1_s1",
      set: { score: 18, maxScore: 20 },
      remove: ["gradebookColumnId", "columnWeight", "weight", "source"],
    });
  });

  it("leaves an entry with no grade alone", () => {
    expect(entryUpdates(entries, grades, null).map((u) => u.id)).not.toContain(
      "exam_e1_gone",
    );
  });

  it("leaves a score changed since release alone until it is copied to the results", () => {
    const changed = [
      { studentId: "s1", score: 19, maxScore: 20, resultSynced: false },
      grades[1],
    ];
    expect(entryUpdates(entries, changed, null).map((u) => u.id)).toEqual([
      "exam_e1_s2",
    ]);
  });

  it("batches of at most 400", () => {
    const many = Array.from({ length: 901 }, (_, i) => i);
    expect(batchesOf(many).map((b) => b.length)).toEqual([400, 400, 101]);
    expect(batchesOf([])).toEqual([]);
  });
});

describe("the choice", () => {
  it("knows an unchanged choice", () => {
    expect(sameAsSaved({}, choice("none"))).toBe(true);
    expect(
      sameAsSaved(
        { gradebookMode: "column", gradebookColumnId: "col1" },
        choice("column", "col2"),
      ),
    ).toBe(false);
    expect(
      sameAsSaved({ gradebookMode: "own_column" }, choice("own_column")),
    ).toBe(true);
  });

  it("recomputes the Exams column only when the exam joins or leaves it", () => {
    expect(movesExamsAverage("none", "exams_average")).toBe(true);
    expect(movesExamsAverage("exams_average", "column")).toBe(true);
    expect(movesExamsAverage("own_column", "column")).toBe(false);
    expect(movesExamsAverage("exams_average", "exams_average")).toBe(false);
  });

  it("names its own column only when the exam leaves it (EG11)", () => {
    expect(
      ownColumnLeft({ gradebookMode: "own_column" }, "e1", choice("none")),
    ).toBe("exam_e1");
    expect(
      ownColumnLeft(
        { gradebookMode: "own_column" },
        "e1",
        choice("own_column"),
      ),
    ).toBeNull();
    expect(
      ownColumnLeft({ gradebookMode: "column" }, "e1", choice("none")),
    ).toBeNull();
  });
});

describe("what holds Save back", () => {
  const ok = {
    unchanged: false,
    mode: "own_column" as const,
    loading: false,
    error: false,
    problem: null,
    unacknowledged: false,
  };
  it("a choice that changes nothing, loading, an error, a problem, then the EG13 tick", () => {
    expect(changeBlocker(ok)).toBeNull();
    expect(changeBlocker({ ...ok, unchanged: true })).toBe(
      "Choose a different place for the scores.",
    );
    expect(changeBlocker({ ...ok, loading: true })).toMatch(/still loading/);
    expect(changeBlocker({ ...ok, mode: "none", loading: true })).toBeNull();
    expect(changeBlocker({ ...ok, error: true })).toMatch(/could not be read/);
    expect(
      changeBlocker({ ...ok, problem: "Choose an empty Gradebook column." }),
    ).toBe("Choose an empty Gradebook column.");
    expect(changeBlocker({ ...ok, unacknowledged: true })).toMatch(
      /I understand/,
    );
  });
});

describe("the notice after saving", () => {
  it("says how many released scores moved, and where", () => {
    expect(movedNotice(23, "exams_average")).toBe(
      "Moved 23 released scores to the Exams column.",
    );
    expect(movedNotice(1, "own_column")).toBe(
      "Moved 1 released score to its own column.",
    );
    expect(movedNotice(2, "none")).toBe(
      "Moved 2 released scores to plain exam results.",
    );
    expect(movedNotice(0, "column", "Unit test")).toBe(
      "Saved. Released scores will go to “Unit test”.",
    );
  });
});

describe("the summary before saving (3.2)", () => {
  it("says how many scores move, and what happens to the columns", () => {
    expect(
      moveSummary({
        from: "own_column",
        to: "exams_average",
        released: 23,
      }),
    ).toEqual([
      "23 released scores move from its own column to the Exams column.",
      "Its own column is deleted, as long as no other scores are in it.",
      "The Exams column's averages are worked out again.",
    ]);
    expect(
      moveSummary({
        from: "column",
        fromLabel: "Unit test",
        to: "none",
        released: 1,
      }),
    ).toEqual([
      "1 released score moves from “Unit test” to plain exam results.",
      "“Unit test” stays in the Gradebook as an ordinary column.",
    ]);
  });

  it("before any release", () => {
    expect(
      moveSummary({ from: undefined, to: "own_column", released: 0 }),
    ).toEqual([
      "No scores have been released yet. They will go to its own column when they are.",
    ]);
  });
});

describe("the averages once no exam uses the Exams column", () => {
  it("are all deleted", () => {
    const plan = averagePlan({
      gradebookId: "g",
      columnWeight: 20,
      exams: [],
      scores: [],
      stored: [
        { id: "examsavg_g_s1", studentId: "s1", score: 40, columnWeight: 20 },
      ],
      roster: [{ uid: "s1", name: "Ann" }],
    });
    expect(plan).toEqual({ set: [], remove: ["examsavg_g_s1"] });
  });
});

describe("the audit entry", () => {
  it("names the exam, the old and new choice and how many moved", () => {
    expect(
      examGradebookDetail({
        title: "Unit 3 Quiz",
        className: "7A",
        subjectName: "Maths",
        from: "none",
        to: "exams_average",
        moved: 23,
      }),
    ).toBe(
      "Changed the Gradebook choice of online exam Unit 3 Quiz for 7A, Maths from none to the Exams column (23 scores moved)",
    );
  });
});

describe("the wiring", () => {
  it("writes the scores first and the exam last, then tidies up", () => {
    const s = flat(runSrc);
    const scores = s.indexOf(flat("for (const chunk of batchesOf(updates))"));
    const examWrite = s.indexOf(flat("await final.commit();"));
    const tidy = s.indexOf(flat("await tidyUp(ctx);"));
    expect(scores).toBeGreaterThan(-1);
    expect(examWrite).toBeGreaterThan(scores);
    expect(tidy).toBeGreaterThan(examWrite);
    expect(s).toContain(flat('where("examId", "==", exam.id)'));
    expect(s).toContain(
      flat(
        "snap.data().count === 0 ? deleteDoc(c.columnRef(left)) : updateDoc(c.columnRef(left), { examId: deleteField() })",
      ),
    );
    // Its own column keeps its mark until the tidy-up (the rule needs it), and a deleted column is skipped.
    expect(s).toContain(
      flat(
        'if (change.action === "clear" && change.columnId === left) continue;',
      ),
    );
    expect(s).toContain(
      flat(
        "if (!c.columns.some((col) => col.id === change.columnId)) continue;",
      ),
    );
    expect(s).toContain(
      flat("if (movesExamsAverage(exam.gradebookMode, choice.mode))"),
    );
    expect(s).toContain(flat('eventType: "exam_edit"'));
  });

  it("offers the button to those who run a published online exam, until the term is completed", () => {
    const h = flat(hookSrc);
    expect(h).toContain(
      flat('(exam.status ?? "draft") !== "draft" && p.canManage'),
    );
    expect(h).toContain(flat('termDone = term.data === "completed"'));
    expect(h).toContain(
      flat(
        'keepColumnId: current === "column" ? exam.gradebookColumnId : undefined',
      ),
    );
    expect(h).toContain(
      flat(
        'p.phase === "open" ? "The exam is still open. Change its Gradebook choice once it closes."',
      ),
    );
    expect(flat(pageSrc)).toContain(
      flat(
        "<ExamGradebookChange exam={exam} grades={r.data.grades} canManage={r.canManage} phase={r.phase} run={r.run} />",
      ),
    );
    // Saving runs through the screen's step runner, which reloads and shows the notice.
    expect(flat(resultsHookSrc)).toContain(flat("run: act,"));
    expect(h).toContain(flat("const failed = await p.run(async () =>"));
  });

  it("reads the term once for Excused marks and the Gradebook choice", () => {
    expect(flat(excusedHookSrc)).toContain(
      flat("useExamTermStatus(institutionId, exam?.termId, active)"),
    );
    expect(flat(hookSrc)).toContain(
      flat("useExamTermStatus(institutionId, exam.termId, shown)"),
    );
  });

  it("offers the exam's current column again", () => {
    expect(flat(optionsSrc)).toContain(
      flat("withoutKept(data.taken, p.keepColumnId)"),
    );
  });

  it("offers Delete on the Exams column once no exam uses it", () => {
    const g = flat(gradebookSrc);
    expect(g).toContain(
      flat("!(c.examsAverage === true && examsColumnUse === 0)"),
    );
    expect(g).toContain(flat("examColumn={isExamColumn(editingColumn)}"));
    expect(flat(columnUseSrc)).toContain(flat("staleTime: 0,"));
  });

  it("lets the exam's staff delete its own column (rules)", () => {
    expect(flat(rulesSrc)).toContain(
      flat(
        "colId == 'exam_' + resource.data.examId && examStaffMay(institutionId, resource.data.examId)",
      ),
    );
  });
});
