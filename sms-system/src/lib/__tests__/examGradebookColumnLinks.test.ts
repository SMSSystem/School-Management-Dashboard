import { describe, expect, it } from "vitest";
import { columnAfterExamDelete } from "../examGradebookChoice";
import {
  assignmentMayUseColumn,
  teacherMayDeleteExamColumn,
} from "../gradebookExamColumns";
import { flat } from "./sourceText";
import deleteSrc from "../examDelete.ts?raw";
import optionsSrc from "../../hooks/useAssignmentFormOptions.ts?raw";
import examOptionsSrc from "../../hooks/useExamGradebookOptions.ts?raw";
import editModalSrc from "../../scenes/(dashboard)/list/gradebook/ColumnEditModal.tsx?raw";
import gradebookSrc from "../../scenes/(dashboard)/list/gradebook/index.tsx?raw";
import tableSrc from "../../scenes/(dashboard)/list/gradebook/GradebookTable.tsx?raw";
import sectionSrc from "../../components/forms/exam/useExamGradebookSection.ts?raw";

// What an exam's Gradebook column becomes when the exam is deleted (EXAMS_IN_GRADEBOOK_SPEC.md EG11, EG12), and keeping
// assignments and exams out of each other's columns (EG14), PR EG-A2.

const place = { online: true, classId: "c1", subjectId: "s1", termId: "t1" };

describe("deleting an exam frees its column", () => {
  it("unmarks a draft's picked column, which holds none of its scores", () => {
    expect(
      columnAfterExamDelete({
        ...place,
        status: "draft",
        gradebookMode: "column",
        gradebookColumnId: "col1",
      }),
    ).toEqual({
      gradebookId: "c1_s1_t1",
      columnId: "col1",
      unmark: true,
    });
  });

  it("marks its own column, or a picked column that may hold its scores, as exam deleted", () => {
    expect(
      columnAfterExamDelete({
        ...place,
        status: "published",
        gradebookMode: "column",
        gradebookColumnId: "col1",
      })?.unmark,
    ).toBe(false);
    expect(
      columnAfterExamDelete({
        ...place,
        status: "draft",
        gradebookMode: "own_column",
        gradebookColumnId: "exam_e1",
      })?.unmark,
    ).toBe(false);
  });

  it("only unmarks a schedule-only exam's column, which holds typed marks (EG6, PR EG-C2a)", () => {
    for (const gradebookMode of ["column", "own_column"] as const)
      expect(
        columnAfterExamDelete({
          ...place,
          online: false,
          gradebookMode,
          gradebookColumnId: "exam_e1",
        })?.unmark,
      ).toBe(true);
  });

  it("does nothing for an exam with no column", () => {
    expect(
      columnAfterExamDelete({ ...place, gradebookMode: "none" }),
    ).toBeNull();
    expect(columnAfterExamDelete({ ...place })).toBeNull();
    expect(
      columnAfterExamDelete({
        gradebookMode: "column",
        gradebookColumnId: "col1",
      }),
    ).toBeNull();
  });

  it("runs after the exam is deleted, and never fails the delete", () => {
    const f = flat(deleteSrc);
    expect(f).toContain(
      flat(
        "await last.commit();\n  await freeGradebookColumn(p.institutionId, exam);",
      ),
    );
    expect(f).toContain(
      flat(
        "plan.unmark ? { examId: deleteField(), scheduledExam: deleteField() } : { examDeleted: true }).catch(() => undefined);",
      ),
    );
  });
});

describe("a deleted exam's column in the Gradebook", () => {
  it("can be deleted by a teacher once it holds none of the exam's scores", () => {
    expect(
      teacherMayDeleteExamColumn("col1", [
        { id: "r1", gradebookColumnId: "col1" },
      ]),
    ).toBe(true);
    expect(
      teacherMayDeleteExamColumn("col1", [
        { id: "exam_e1_u1", gradebookColumnId: "col1", examId: "e1" },
      ]),
    ).toBe(false);
    expect(
      teacherMayDeleteExamColumn("col1", [
        { id: "exam_e1_u1", gradebookColumnId: "col2", examId: "e1" },
      ]),
    ).toBe(true);
  });

  it("shows Exam deleted and offers Delete again", () => {
    expect(flat(tableSrc)).toContain(
      flat("deleted={col.examDeleted === true}"),
    );
    expect(flat(gradebookSrc)).toContain(
      flat("examDeleted={editingColumn.examDeleted === true}"),
    );
    expect(flat(gradebookSrc)).toContain(
      flat("teacherMayDeleteExamColumn(editingColumn.id, results)"),
    );
    expect(flat(editModalSrc)).toContain(
      flat("if (examColumn && !examDeleted) return"),
    );
  });
});

describe("assignments and exams keep to their own columns", () => {
  it("an assignment is never offered an exam's column, except the one it already uses", () => {
    expect(assignmentMayUseColumn({ id: "a" })).toBe(true);
    expect(assignmentMayUseColumn({ id: "b", examId: "e1" })).toBe(false);
    expect(assignmentMayUseColumn({ id: "c", examsAverage: true })).toBe(false);
    expect(assignmentMayUseColumn({ id: "b", examId: "e1" }, "b")).toBe(true);
    expect(flat(optionsSrc)).toContain(
      flat(
        ".filter((d) => assignmentMayUseColumn({ id: d.id, ...d.data() }, keepColumnId))",
      ),
    );
  });

  it("the exam form leaves out columns an assignment is graded into, and counts scores instead of reading them", () => {
    const f = flat(examOptionsSrc);
    expect(f).toContain(flat('where("gradingMode", "==", "gradebook")'));
    expect(f).toContain(flat("getCountFromServer("));
    expect(f).not.toContain(flat('where("source", "==", "gradebook")'));
  });

  it("a teacher's query lists only their own assignments, as the rules require", () => {
    const f = flat(examOptionsSrc);
    expect(f).toContain(
      flat('...(ownerUid ? [where("teacherId", "==", ownerUid)] : [])'),
    );
    expect(f).toContain(
      flat('role === "senior_teacher" || role === "regular_teacher"'),
    );
  });

  it("Save waits when the columns could not be read, so the first-scores warning is never skipped", () => {
    expect(flat(sectionSrc)).toContain(
      flat('options.error && choice.mode !== "none"'),
    );
  });
});
