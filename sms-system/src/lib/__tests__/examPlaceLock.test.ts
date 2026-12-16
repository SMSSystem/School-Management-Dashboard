import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import { formLocks, keepLockedPlace, placeLocked } from "../examFormLogic";
import { ownColumnAfterQuestionSave } from "../examGradebookChoice";
import formSrc from "../../components/forms/ExamForm.tsx?raw";
import fieldsSrc from "../../components/forms/TermSubjectClassTeacherFields.tsx?raw";
import pickerSrc from "../../components/forms/PickerField.tsx?raw";
import contentSrc from "../examContent.ts?raw";
import builderSrc from "../../hooks/useExamBuilder.ts?raw";
import rulesSrc from "../../../firestore.rules?raw";

// Exams in the Gradebook, PR EG-C2b (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG20): a published or closed
// online exam in the Gradebook keeps its class, subject and term, and its own column's out-of follows the questions
// saved before it opens.

describe("the class, subject and term of an online exam in the Gradebook", () => {
  const published = {
    online: true,
    status: "published",
    gradebookMode: "column",
  };

  it("lock on a published or closed online exam with any choice but none", () => {
    expect(placeLocked(published)).toBe(true);
    expect(placeLocked({ ...published, status: "closed" })).toBe(true);
    expect(placeLocked({ ...published, gradebookMode: "own_column" })).toBe(
      true,
    );
    expect(placeLocked({ ...published, gradebookMode: "exams_average" })).toBe(
      true,
    );
    expect(formLocks(published).lockPlace).toBe(true);
  });

  it("stay free on a draft, a finalized exam (read-only anyway), Not in the Gradebook, and a schedule-only exam", () => {
    expect(placeLocked({ ...published, status: "draft" })).toBe(false);
    expect(placeLocked({ ...published, status: "finalized" })).toBe(false);
    expect(placeLocked({ ...published, gradebookMode: "none" })).toBe(false);
    expect(placeLocked({ online: true, status: "published" })).toBe(false);
    expect(placeLocked({ ...published, online: false })).toBe(false);
    expect(placeLocked(undefined)).toBe(false);
  });

  it("are put back from the saved exam when locked, so a save never moves it", () => {
    const form = {
      termId: "t2",
      subjectId: "s2",
      classId: "c2",
      title: "Quiz",
    };
    const saved = { termId: "t1", subjectId: "s1", classId: "c1" };
    expect(keepLockedPlace(form, saved, true)).toEqual({
      termId: "t1",
      subjectId: "s1",
      classId: "c1",
      title: "Quiz",
    });
    expect(keepLockedPlace(form, saved, false)).toBe(form);
    expect(keepLockedPlace(form, undefined, true)).toBe(form);
  });

  it("are shown disabled on the form, with a note on how to move it", () => {
    expect(flat(formSrc)).toContain(
      flat(
        "const formData = keepLockedPlace(formInput, saved, locks.lockPlace);",
      ),
    );
    expect(flat(formSrc)).toContain(flat("lockPlace={locks.lockPlace}"));
    expect(formSrc).toContain("first choose Not in the Gradebook on its");
    expect(flat(fieldsSrc)).toContain(
      flat('disabled: lockPlace && name !== "teacherId"'),
    );
    expect(flat(pickerSrc)).toContain(flat("disabled={disabled}"));
  });

  it("are kept by the rules too", () => {
    expect(flat(rulesSrc)).toContain(
      flat(`|| !(o.get('status', 'draft') in ['published','closed'])
                || o.get('gradebookMode', 'none') == 'none'
                || !changed.hasAny(['classId','subjectId','termId'])`),
    );
  });
});

describe("its own column's out-of after a question save", () => {
  const exam = {
    id: "e1",
    status: "published",
    gradebookMode: "own_column",
    classId: "c1",
    subjectId: "s1",
    termId: "t1",
  };

  it("follows the total points of a published exam saved before it opens", () => {
    expect(ownColumnAfterQuestionSave(exam, "full", 12)).toEqual({
      gradebookId: "c1_s1_t1",
      columnId: "exam_e1",
      maxScore: 12,
    });
    expect(ownColumnAfterQuestionSave(exam, "full", 0)?.maxScore).toBe(1);
  });

  it("is left alone for a key correction, a draft, another choice, or a missing place", () => {
    expect(ownColumnAfterQuestionSave(exam, "key_only", 12)).toBeNull();
    expect(
      ownColumnAfterQuestionSave({ ...exam, status: "draft" }, "full", 12),
    ).toBeNull();
    expect(
      ownColumnAfterQuestionSave(
        { ...exam, gradebookMode: "column" },
        "full",
        12,
      ),
    ).toBeNull();
    expect(
      ownColumnAfterQuestionSave({ ...exam, termId: undefined }, "full", 12),
    ).toBeNull();
  });

  it("is written in the save's transaction, read first and skipped when the column is gone", () => {
    const content = flat(contentSrc);
    expect(content).toContain(flat("const snap = await tx.get(ref);"));
    expect(content).toContain(
      flat("return () => tx.update(ref, { maxScore: column.maxScore });"),
    );
    expect(content.indexOf(flat("updateOwnColumn?.();"))).toBeLessThan(
      content.indexOf(
        flat("tx.set(questionsRef(p.institutionId, p.examId), {"),
      ),
    );
    expect(flat(builderSrc)).toContain(
      flat("gradebookMode: exam.gradebookMode,"),
    );
  });
});
