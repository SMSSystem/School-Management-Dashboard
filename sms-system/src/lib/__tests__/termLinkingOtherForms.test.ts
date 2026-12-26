import { describe, expect, it } from "vitest";
import {
  fitChoice,
  newFormTerm,
  studentsForSubject,
  termsForClass,
} from "@/lib/scopeLinking";
import studentTermRaw from "@/hooks/useStudentTermLinks.ts?raw";
import formScopeRaw from "@/hooks/useFormScopeLinks.ts?raw";
import resultRaw from "@/components/forms/ResultForm.tsx?raw";
import feedbackRaw from "@/components/forms/FeedbackCommentForm.tsx?raw";
import timetableRaw from "@/components/forms/TimetableSlotForm.tsx?raw";
import panelRaw from "@/components/reports/GenerateReportPanel.tsx?raw";
import panelStateRaw from "@/hooks/useGeneratePanelState.ts?raw";
import { flat } from "./sourceText";

// Linked Term, Subject and Class menus, PR 3b (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL23–TL25): the Result and Feedback
// Comment forms, the Timetable Slot form and the Generate Report panel's batch mode.

// A custom calendar: block b1 has class 5a, block b2 has 6a.
const BLOCKS = [{ id: "b1" }, { id: "b2" }];
// An academic-year calendar: year y1 has terms t1 and t2, year y2 has t3.
const TERMS = [
  { id: "t1", academicYearId: "y1" },
  { id: "t2", academicYearId: "y1" },
  { id: "t3", academicYearId: "y2" },
];
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);

describe("the students a subject offers (TL5, TL13)", () => {
  const students = [
    { id: "ann", classId: "5a" },
    { id: "ben", classId: "6a" },
    { id: "cal" }, // no home class
  ];

  it("offers everyone before a subject is chosen, and for a whole-institution subject", () => {
    expect(ids(studentsForSubject(students, null))).toEqual([
      "ann",
      "ben",
      "cal",
    ]);
    expect(
      ids(
        studentsForSubject(students, {
          classScope: "institution",
          classIds: [],
        }),
      ),
    ).toEqual(["ann", "ben", "cal"]);
    // Older data with no classScope is for the whole institution, as the rules read it.
    expect(ids(studentsForSubject(students, {}))).toEqual([
      "ann",
      "ben",
      "cal",
    ]);
  });

  it("offers only the students of a class-scoped subject's classes", () => {
    expect(
      ids(
        studentsForSubject(students, { classScope: "class", classIds: ["5a"] }),
      ),
    ).toEqual(["ann"]);
  });

  it("offers no one for a class-scoped subject that lists no class (it used to offer everyone)", () => {
    expect(
      studentsForSubject(students, { classScope: "class", classIds: [] }),
    ).toEqual([]);
  });
});

describe("the Result and Feedback Comment Term follows the student (TL24)", () => {
  it("lists the time block of the student's class in a custom calendar", () => {
    expect(ids(termsForClass(BLOCKS, "b2", true))).toEqual(["b2"]);
  });

  it("lists the terms of the class's school year in an academic-year calendar", () => {
    expect(ids(termsForClass(TERMS, "t1", false))).toEqual(["t1", "t2"]);
  });

  it("lists every term before a student is chosen, or for a class whose term is unknown", () => {
    expect(ids(termsForClass(TERMS, undefined, false))).toEqual([
      "t1",
      "t2",
      "t3",
    ]);
    expect(ids(termsForClass(TERMS, "gone", false))).toEqual([
      "t1",
      "t2",
      "t3",
    ]);
  });

  it("starts a new record on the current term only while the form offers it", () => {
    const empty = { termId: "", subjectId: "", classId: "" };
    expect(newFormTerm(empty, ["t1", "t2", "t3"], "t2")).toBe("t2");
    expect(newFormTerm(empty, ["t1", "t2"], "t3")).toBe("");
  });

  it("is worked out by the forms' shared hook, which leaves an edit's locked term alone", () => {
    const hook = flat(studentTermRaw);
    expect(hook).toContain(
      flat(
        "isNew ? termsForClass(terms, classTermId, isCustomMode) : [...terms]",
      ),
    );
    expect(hook).toContain(flat("useStartOnCurrentTerm(isNew && loaded,"));
    expect(hook).toContain(
      flat('if (isNew && loaded && !fits) setTermId("");'),
    );
    expect(flat(formScopeRaw)).toContain(
      flat("export function useStartOnCurrentTerm("),
    );
  });

  it("is used by both forms, which give the subject's students and the student's terms to their pickers", () => {
    for (const [name, raw] of [
      ["ResultForm", resultRaw],
      ["FeedbackCommentForm", feedbackRaw],
    ] as const) {
      const form = flat(raw);
      expect(form, name).toContain(
        flat("const termOptions = useStudentTermLinks({"),
      );
      expect(form, name).toContain(flat("terms: termOptions,"));
      expect(form, name).toContain(
        flat("studentsForSubject(liveStudents, selectedSubject)"),
      );
      expect(form, name).not.toContain("classIds.length === 0");
    }
  });
});

describe("the Timetable Slot form asks Term, Subject, Class (TL23)", () => {
  const form = flat(timetableRaw);

  it("links its fields through the forms' shared hook and keeps the Teacher choice", () => {
    expect(form).toContain(flat("const scope = useFormScopeLinks({"));
    expect(form).toContain(flat("record: data,"));
    expect(form).toContain(flat("locked: false,"));
    // Its Teacher list is the teaching staff, not the subject's teachers.
    expect(form).toContain(flat("keepTeacher: true"));
  });

  it("shows the linked lists and the form's own values, so a cleared choice shows as cleared", () => {
    expect(form).toContain(flat("{scope.subjects.map("));
    expect(form).toContain(flat("{scope.classes.map("));
    for (const field of ["TermId", "SubjectId", "ClassId"])
      expect(form).toContain(flat(`value={watched${field} ?? ""}`));
  });
});

describe("the Generate Report panel's batch: the Class leads (TL25)", () => {
  it("picks a custom-calendar class's only block for it", () => {
    expect(fitChoice("b1", termsForClass(BLOCKS, "b2", true))).toBe("b2");
  });

  it("keeps the current term when the class's year has it, and clears it when not", () => {
    expect(fitChoice("t2", termsForClass(TERMS, "t1", false))).toBe("t2");
    expect(fitChoice("t3", termsForClass(TERMS, "t1", false))).toBe("");
  });

  it("narrows only the batch's Term list, after a class is chosen and the terms have loaded", () => {
    const state = flat(panelStateRaw);
    expect(state).toContain(
      flat(
        "const fitted = batchClassId && terms.length > 0 ? fitChoice(batchTermId, options) : batchTermId;",
      ),
    );
    const panel = flat(panelRaw);
    expect(panel).toContain(
      flat("const batchTerms = useBatchTerms(panel, terms, classes);"),
    );
    expect(panel).toContain(flat("{batchTerms.map("));
    // The single-student mode keeps every term.
    expect(panel).toContain(flat("{terms.map("));
  });
});
