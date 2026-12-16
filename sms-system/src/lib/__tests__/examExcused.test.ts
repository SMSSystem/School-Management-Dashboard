import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import {
  csvColumnsWithExcused,
  excusedFields,
  excusedState,
} from "../examExcusedFields";
import { resultCsvColumns } from "../examResultsRows";
import { averagePlan, detailsRows, partLabel } from "../examsAverage";
import { examExcusedDetail } from "../teacherAudit";
import syncSrc from "../examsAverageSync.ts?raw";
import excusedSrc from "../examExcused.ts?raw";
import deleteSrc from "../examDelete.ts?raw";
import pageSrc from "../../scenes/(dashboard)/list/exams/results/index.tsx?raw";
import hookSrc from "../../hooks/useExamExcused.ts?raw";
import dialogSrc from "../../components/exam/results/ExcusedDialog.tsx?raw";
import tableSrc from "../../components/exam/results/ResultsTable.tsx?raw";
import gradebookSrc from "../../scenes/(dashboard)/list/gradebook/index.tsx?raw";
import detailsSrc from "../../scenes/(dashboard)/list/gradebook/ExamsAverageDetails.tsx?raw";

// Excused marks and the Exams column's Details (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG16, 3.3, 3.4,
// 4.3, 5.6, PR EG-B2).

describe("a mark's fields (4.3)", () => {
  const base = {
    institutionId: "i",
    studentId: "s1",
    actor: { uid: "t1", name: "Ms T" },
    serverTime: "now",
  };

  it("names who and when, with a trimmed reason of at most 200 characters", () => {
    expect(excusedFields({ ...base, reason: "  Ill  " })).toEqual({
      institutionId: "i",
      studentId: "s1",
      excusedBy: "t1",
      excusedByName: "Ms T",
      excusedAt: "now",
      reason: "Ill",
    });
    expect(
      excusedFields({ ...base, reason: "x".repeat(250) }).reason,
    ).toHaveLength(200);
  });

  it("leaves out an empty reason", () => {
    expect(excusedFields({ ...base, reason: "   " })).not.toHaveProperty(
      "reason",
    );
    expect(excusedFields(base)).not.toHaveProperty("reason");
  });
});

describe("what a results row offers (EG16)", () => {
  const none = new Set<string>();
  it("a student with no attempt and no score may be excused", () => {
    expect(
      excusedState(
        { studentId: "s1", status: "Not started", hasGrade: false },
        none,
      ),
    ).toBe("eligible");
  });
  it("a student with an attempt or a score may not", () => {
    expect(
      excusedState(
        { studentId: "s1", status: "Submitted", hasGrade: false },
        none,
      ),
    ).toBeNull();
    expect(
      excusedState(
        { studentId: "s1", status: "Released", hasGrade: true },
        none,
      ),
    ).toBeNull();
  });
  it("an excused student offers Remove; a score always wins", () => {
    const marked = new Set(["s1"]);
    expect(
      excusedState(
        { studentId: "s1", status: "Not started", hasGrade: false },
        marked,
      ),
    ).toBe("excused");
    expect(
      excusedState(
        { studentId: "s1", status: "Released", hasGrade: true },
        marked,
      ),
    ).toBeNull();
  });
});

describe("the results CSV (EG16)", () => {
  it("says Excused for an excused student, and keeps the other columns", () => {
    const columns = csvColumnsWithExcused(resultCsvColumns, new Set(["s1"]));
    const status = columns.find((c) => c.header === "Status")!;
    const row = (studentId: string, hasGrade = false) =>
      ({ studentId, status: "Not started", hasGrade }) as Parameters<
        typeof status.accessor
      >[0];
    expect(status.accessor(row("s1"))).toBe("Excused");
    expect(status.accessor(row("s2"))).toBe("Not started");
    expect(columns.map((c) => c.header)).toEqual(
      resultCsvColumns.map((c) => c.header),
    );
  });
});

describe("the averages with marks", () => {
  const roster = [{ uid: "s1", name: "Ann" }];
  const exams = [
    { id: "e1", finalized: true },
    { id: "e2", finalized: true },
  ];
  const scores = [{ examId: "e1", studentId: "s1", score: 8, maxScore: 10 }];

  it("an excused missed exam isn't counted as 0", () => {
    const without = averagePlan({
      gradebookId: "g",
      columnWeight: 20,
      exams,
      scores,
      stored: [],
      roster,
    });
    expect(without.set[0].score).toBe(40);
    const excused = new Map([["e2", new Set(["s1"])]]);
    const withMark = averagePlan({
      gradebookId: "g",
      columnWeight: 20,
      exams,
      scores,
      stored: [],
      roster,
      excused,
    });
    expect(withMark.set[0].score).toBe(80);
  });

  it("an average with every exam excused is deleted", () => {
    const excused = new Map([
      ["e1", new Set(["s1"])],
      ["e2", new Set(["s1"])],
    ]);
    const plan = averagePlan({
      gradebookId: "g",
      columnWeight: 20,
      exams,
      scores: [],
      stored: [
        { id: "examsavg_g_s1", studentId: "s1", score: 40, columnWeight: 20 },
      ],
      roster,
      excused,
    });
    expect(plan).toEqual({ set: [], remove: ["examsavg_g_s1"] });
  });
});

describe("the Details table (3.3)", () => {
  it("shows a percentage, 0 (missed), Excused or Not counted yet, and the average", () => {
    const rows = detailsRows({
      exams: [
        { id: "e1", finalized: true },
        { id: "e2", finalized: true },
        { id: "e3", finalized: true },
        { id: "e4", finalized: false },
      ],
      results: [
        { examId: "e1", studentId: "s1", score: 9, maxScore: 12 },
        // An exam's score in another column isn't one of the Exams column's.
        {
          examId: "e1",
          gradebookColumnId: "col",
          studentId: "s2",
          score: 1,
          maxScore: 12,
        },
      ],
      students: [{ id: "s1", name: "Ann" }],
      excused: new Map([["e3", new Set(["s1"])]]),
    });
    expect(rows[0].parts.map(partLabel)).toEqual([
      "75%",
      "0 (missed)",
      "Excused",
      "Not counted yet",
    ]);
    expect(rows[0].average).toBe(37.5);
  });
});

describe("the audit entry", () => {
  it("names the student and the exam, never the reason", () => {
    expect(
      examExcusedDetail({
        title: "Quiz 1",
        className: "4A",
        subjectName: "Maths",
        studentName: "Ann",
        excused: true,
      }),
    ).toMatch(/^Excused Ann from .*Quiz 1/);
    expect(
      examExcusedDetail({
        title: "Quiz 1",
        studentName: "Ann",
        excused: false,
      }),
    ).toMatch(/^Removed the excuse of Ann for /);
  });
});

describe("the wiring", () => {
  it("a refused or failed read on the Exams list is not excused, so it can't break the list", () => {
    expect(flat(excusedSrc)).toContain(
      flat(
        'reportError(err, { what: "an Excused mark", quiet: true }); return false;',
      ),
    );
  });

  it("the dialog doesn't promise the reason stays with staff", () => {
    const d = flat(dialogSrc);
    expect(d).not.toContain("seen by staff only");
    expect(d).toContain(
      flat(
        "The student and their parents may be able to see it. Don't include health details.",
      ),
    );
  });

  it("Details leaves out draft exams, and the CSV uses the Excused columns", () => {
    expect(flat(detailsSrc)).toContain(
      flat('.filter((d) => d.data().status !== "draft")'),
    );
    expect(flat(pageSrc)).toContain(flat("r.rows, excused.exportColumns)"));
  });

  it("a mark and its audit entry share one batch, then that student's average is recomputed", () => {
    const e = flat(excusedSrc);
    expect(e).toContain(flat('eventType: "exam_edit",'));
    expect(e).toContain(
      flat("await batch.commit(); await recomputeExamsAverage({"),
    );
    expect(e).toContain(flat("only: p.student"));
  });

  it("the recompute reads each exam's marks, one read per exam for one student", () => {
    const s = flat(syncSrc);
    expect(s).toContain(flat("const excused = await loadExcusedMarks("));
    // A draft can't have a mark, so the recompute doesn't read its marks.
    expect(s).toContain(
      flat('examsSnap.docs.filter((d) => d.data().status !== "draft")'),
    );
    expect(s).toContain(flat("excused, only: s.only?.studentId"));
  });

  it("deleting an Exams-column exam deletes its marks", () => {
    expect(flat(deleteSrc)).toContain(
      flat("exam.gradebookMode === 'exams_average'"),
    );
    expect(flat(deleteSrc)).toContain(
      flat("...(excusedDocs?.docs.map((d) => d.ref) ?? [])"),
    );
  });

  it("the results screen offers the marks only to staff, after the close, until the term is completed", () => {
    const h = flat(hookSrc);
    expect(h).toContain(
      flat(
        'canMark: canManage && open && (phase === "closed" || phase === "finalized")',
      ),
    );
    expect(h).toContain(flat("canRemove: canManage && open"));
    expect(h).toContain(flat('const open = term.data !== "completed";'));
    expect(flat(pageSrc)).toContain(flat("excused={excused.tableProps}"));
    expect(flat(tableSrc)).toContain(
      flat('{canChange && stateOf(r) !== "excused" &&'),
    );
  });

  it("the Gradebook opens Details from the Exams column, reading the exams only when opened", () => {
    expect(flat(gradebookSrc)).toContain(
      flat("onExamsDetails={() => setDetailsOpen(true)}"),
    );
    expect(flat(detailsSrc)).toContain(
      flat('where("gradebookMode", "==", "exams_average")'),
    );
  });
});
