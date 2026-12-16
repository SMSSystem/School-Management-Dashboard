import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import {
  outOfProblem,
  resetsForOnline,
  scheduleColumnLabel,
  scheduleOwnColumn,
  scheduledColumnMark,
} from "../examScheduleColumn";
import { emptyColumnsOf } from "../examGradebookChoice";
import { assignmentMayUseColumn, examColumnsOf } from "../gradebookExamColumns";
import sectionSrc from "../../components/forms/exam/useExamGradebookSection.ts?raw";
import linksSrc from "../../components/forms/exam/examGradebookLinks.ts?raw";
import fieldsSrc from "../../components/forms/exam/ExamGradebookFields.tsx?raw";
import tableSrc from "../../scenes/(dashboard)/list/gradebook/GradebookTable.tsx?raw";

// Schedule-only exams in the Gradebook (EXAMS_IN_GRADEBOOK_SPEC.md EG6, EG10, PR EG-C2a): an ordinary column marked
// with the exam, made on save out of the teacher's out-of, and the form's three choices.

describe("a schedule-only exam's own column", () => {
  const exam = {
    id: "e1",
    institutionId: "i1",
    subjectId: "s1",
    title: "Mid-term paper",
    date: "2026-12-20",
  };

  it("is made after the other columns, out of the teacher's out-of, with the weight and the marks", () => {
    expect(
      scheduleOwnColumn(exam, [{ order: 2 }, { order: 5 }, {}], "t1", 50, 20),
    ).toEqual({
      columnId: "exam_e1",
      create: {
        label: "Mid-term paper",
        assessmentType: "exam",
        maxScore: 50,
        columnWeight: 20,
        order: 6,
        date: "2026-12-20",
        institutionId: "i1",
        subjectId: "s1",
        createdBy: "t1",
        examId: "e1",
        scheduledExam: true,
      },
    });
  });

  it("is named after the subject and date when the exam has no title", () => {
    expect(scheduleColumnLabel("  ", "Biology", "2026-12-20")).toBe(
      "Biology exam, 2026-12-20",
    );
    expect(scheduleColumnLabel(undefined, "", undefined)).toBe(
      "Scheduled exam",
    );
    expect(scheduleColumnLabel("x".repeat(150), "B", "d")).toHaveLength(100);
  });

  it("takes a whole out-of from 1 to 1000", () => {
    expect(outOfProblem("50")).toBeNull();
    expect(outOfProblem("1000")).toBeNull();
    for (const bad of ["", " ", "0", "1001", "2.5", "-3", "abc"])
      expect(outOfProblem(bad)).toMatch(/whole number from 1 to 1000/);
  });
});

describe("the column stays ordinary in the Gradebook, and taken for others", () => {
  const scheduled = { id: "exam_e1", ...scheduledColumnMark("e1") };

  it("is not an exam column: editable cells, out-of and Delete", () => {
    expect(examColumnsOf([scheduled, { id: "c2", examId: "e2" }], [])).toEqual({
      c2: "e2",
    });
  });

  it("is never offered to another exam or an assignment (EG14)", () => {
    expect(emptyColumnsOf([scheduled], new Set(), "e2")).toEqual([]);
    expect(emptyColumnsOf([scheduled], new Set(), "e1")).toEqual([scheduled]);
    expect(assignmentMayUseColumn(scheduled)).toBe(false);
  });

  it("is labelled Scheduled exam", () => {
    expect(flat(tableSrc)).toContain(
      flat("{col.scheduledExam === true && !(col.id in examColumns) &&"),
    );
    expect(tableSrc).toContain(">Scheduled exam</span>");
  });
});

describe("ticking Online exam", () => {
  it("resets a saved schedule-only exam in a column (owner, 2026-12-16)", () => {
    expect(resetsForOnline({ gradebookMode: "own_column" }, true)).toBe(true);
    expect(resetsForOnline({ gradebookMode: "column" }, true)).toBe(true);
    expect(resetsForOnline({ gradebookMode: "own_column" }, false)).toBe(false);
    expect(resetsForOnline({ gradebookMode: "none" }, true)).toBe(false);
    expect(
      resetsForOnline({ online: true, gradebookMode: "own_column" }, true),
    ).toBe(false);
    expect(resetsForOnline(undefined, true)).toBe(false);
  });
});

describe("the exam form", () => {
  const section = flat(sectionSrc);
  const links = flat(linksSrc);
  const fields = flat(fieldsSrc);

  it("offers the section to schedule-only exams, without the Exams column (EG10)", () => {
    expect(section).toContain(flat("enabled: !readOnly && !resetForOnline"));
    expect(section).toContain(
      flat('c.mode === "exams_average" ? { ...c, mode: "none" } : c'),
    );
    expect(fields).toContain(
      flat('CHOICES.filter((c) => c.mode !== "exams_average")'),
    );
    expect(fields).not.toContain(flat("if (!p.online) return null;"));
  });

  it("restores the saved choice when Online exam is unticked again", () => {
    expect(section).toContain(
      flat("const savedChoice = useRef(choiceFrom(p.saved));"),
    );
    expect(section).toContain(flat(": savedChoice.current"));
  });

  it("makes the own column in the save batch, and checks its out-of", () => {
    expect(section).toContain(
      flat("(makesScheduleColumn ? outOfProblem(outOf) : null))"),
    );
    expect(section).toContain(
      flat("const makesScheduleColumn = schedule.makes && !resetForOnline;"),
    );
    expect(links).toContain(
      flat("batch.set(columnRef(institutionId, c.key, plan.columnId), {"),
    );
    expect(links).toContain(
      flat("c.online ? { examId } : scheduledColumnMark(examId)"),
    );
  });

  it("deletes an own column it left only when a count finds no score, else unmarks it", () => {
    expect(links).toContain(
      flat("snap.data().count === 0 ? deleteDoc(ref) : updateDoc(ref, UNMARK)"),
    );
    expect(links).toContain(flat("else if (!deleted.has(change.columnId))"));
  });

  it("keeps a picked column holding the exam's typed marks on the list", () => {
    expect(section).toContain(
      flat(
        'saved?.gradebookMode === "column" ? saved.gradebookColumnId : undefined',
      ),
    );
  });
});
