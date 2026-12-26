import { describe, expect, it } from "vitest";
import {
  keepSaved,
  linkScope,
  newFormTerm,
  savedOnTerm,
} from "@/lib/scopeLinking";
import hookRaw from "@/hooks/useFormScopeLinks.ts?raw";
import assignmentRaw from "@/components/forms/AssignmentForm.tsx?raw";
import examRaw from "@/components/forms/ExamForm.tsx?raw";
import { flat } from "./sourceText";

// Linked Term, Subject and Class fields, PR 3a (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL23): the Assignment and Exam
// forms, through hooks/useFormScopeLinks.ts.

// A custom calendar: block b1 has classes 5a and 5b, block b2 has 6a.
const TERMS = [{ id: "b1" }, { id: "b2" }];
const CLASSES = [
  { id: "5a", termId: "b1" },
  { id: "5b", termId: "b1" },
  { id: "6a", termId: "b2" },
];
const SUBJECTS = [
  { id: "maths", classScope: "class", classIds: ["5a", "5b"] },
  { id: "art", classScope: "class", classIds: ["6a"] },
  { id: "pe", classScope: "institution", classIds: [] },
];
const ids = (list: { id: string }[]) => list.map((x) => x.id);

// The form's call: the subject leads and nothing is picked for the person (useFormScopeLinks).
const formScope = (
  termId: string,
  subjectId: string,
  classId: string,
  saved?: { classId?: string; subjectId?: string },
) =>
  linkScope({
    terms: TERMS,
    classes: CLASSES,
    subjects: SUBJECTS,
    isCustomMode: true,
    termId,
    subjectId,
    classId,
    saved,
    lead: "subject",
    autoPick: false,
  });

describe("the term narrows Subject and Class, and the subject leads (TL23)", () => {
  it("offers every subject and class before a term is chosen", () => {
    const open = formScope("", "", "");
    expect(ids(open.subjectOptions)).toEqual(["maths", "art", "pe"]);
    expect(ids(open.classOptions)).toEqual(["5a", "5b", "6a"]);
  });

  it("offers the term's subjects (whole-institution ones too) and the term's classes of the subject", () => {
    const b1 = formScope("b1", "", "");
    expect(ids(b1.subjectOptions)).toEqual(["maths", "pe"]);
    expect(ids(b1.classOptions)).toEqual(["5a", "5b"]);
    expect(ids(formScope("b2", "art", "").classOptions)).toEqual(["6a"]);
    expect(ids(formScope("b1", "pe", "").classOptions)).toEqual(["5a", "5b"]);
  });

  it("never narrows the subject by the class, so the subject can always be changed", () => {
    expect(ids(formScope("b1", "maths", "5a").subjectOptions)).toEqual([
      "maths",
      "pe",
    ]);
  });

  it("clears a subject and class the new term does not offer, and picks nothing, not even a lone option", () => {
    const moved = formScope("b2", "maths", "5a");
    expect(moved.subjectId).toBe("");
    expect(moved.classId).toBe("");
    expect(ids(moved.subjectOptions)).toEqual(["art", "pe"]);
    expect(formScope("b2", "art", "").classId).toBe("");
  });

  it("clears the class, never the subject, when the two do not fit", () => {
    const clash = formScope("", "art", "5a");
    expect(clash.subjectId).toBe("art");
    expect(clash.classId).toBe("");
  });

  it("keeps an edited record's own subject and class on its own term, not on another (TL12)", () => {
    const record = { termId: "b1", subjectId: "art", classId: "5a" };
    const own = formScope("b1", "art", "5a", savedOnTerm(record, "b1"));
    expect([own.subjectId, own.classId]).toEqual(["art", "5a"]);
    expect(ids(own.subjectOptions)).toContain("art");
    const other = formScope("b2", "art", "5a", savedOnTerm(record, "b2"));
    expect([other.subjectId, other.classId]).toEqual(["art", ""]);
  });
});

describe("savedOnTerm", () => {
  it("gives the saved record only while its own term is chosen", () => {
    const record = { termId: "b1", subjectId: "maths" };
    expect(savedOnTerm(record, "b1")).toBe(record);
    expect(savedOnTerm(record, "b2")).toBeUndefined();
    expect(savedOnTerm(undefined, "b1")).toBeUndefined();
    expect(savedOnTerm(null, "b1")).toBeUndefined();
  });
});

describe("newFormTerm: a new record starts on the current term (TL10, TL23)", () => {
  const none = { termId: "", subjectId: "", classId: "" };
  it("starts on the current term while nothing is chosen and the form offers it", () => {
    expect(newFormTerm(none, ["b1", "b2"], "b2")).toBe("b2");
  });

  it("leaves the form alone once anything is chosen, as in a duplicate or a draft from the Gradebook", () => {
    expect(newFormTerm({ ...none, termId: "b1" }, ["b1", "b2"], "b2")).toBe("");
    expect(
      newFormTerm({ ...none, subjectId: "maths" }, ["b1", "b2"], "b2"),
    ).toBe("");
    expect(newFormTerm({ ...none, classId: "5a" }, ["b1", "b2"], "b2")).toBe(
      "",
    );
  });

  it("picks nothing with no current term, or one the form does not offer", () => {
    expect(newFormTerm(none, ["b1", "b2"], "")).toBe("");
    expect(newFormTerm(none, ["b1"], "b2")).toBe("");
  });
});

describe("the hook and the two forms", () => {
  const hook = flat(hookRaw);
  it("lets the subject lead, picks nothing, and changes nothing before the lists load or while the place is locked", () => {
    expect(hook).toContain(flat(`lead: "subject",`));
    expect(hook).toContain(flat(`autoPick: false`));
    expect(hook).toContain(flat(`ready: lists.loaded && !locked,`));
    expect(hook).toContain(
      flat(
        `const own = isNew ? undefined : savedOnTerm(record, chosen.termId);`,
      ),
    );
    expect(hook).toContain(
      flat(
        `const start = newFormTerm(chosen, terms.map((t) => t.id), currentTermId);`,
      ),
    );
  });

  it("is used by the Assignment form, which keeps its pickable terms and locked group place", () => {
    const form = flat(assignmentRaw);
    expect(form).toContain(flat(`const scope = useFormScopeLinks({`));
    expect(form).toContain(
      flat(`lists: { classes, subjects, terms, loaded },`),
    );
    expect(form).toContain(flat(`locked: lockPlace,`));
    expect(form).toContain(flat(`subjects={scope.subjects}`));
    expect(form).toContain(flat(`classOptions={scope.classes}`));
  });

  it("is used by the Exam form, which keeps the online exam's locked place", () => {
    const form = flat(examRaw);
    expect(form).toContain(flat(`const scope = useFormScopeLinks({`));
    expect(form).toContain(flat(`locked: locks.lockPlace,`));
    expect(form).toContain(
      flat(`subjects: scope.subjects, classes: scope.classes`),
    );
  });

  it("clears an admin's teacher choice with the subject, never a teacher's own name", () => {
    expect(hook).toContain(flat(`if (!keepTeacher) set("teacherId", "");`));
    for (const form of [flat(assignmentRaw), flat(examRaw)]) {
      expect(form).toContain(flat(`keepTeacher: isTeacherRole`));
    }
  });
});

describe("a teacher who no longer teaches an edited record's subject (TL12, TL23)", () => {
  // Their own list lacks "art"; the hook adds it from the whole school's list, on the record's own term only.
  const record = { termId: "b2", subjectId: "art", classId: "6a" };
  const teacherSubjects = SUBJECTS.filter((s) => s.id !== "art");
  const art = SUBJECTS.filter((s) => s.id === "art");
  const listed = (termId: string) => {
    const own = savedOnTerm(record, termId);
    const linked = linkScope({
      terms: TERMS,
      classes: CLASSES,
      subjects: teacherSubjects,
      isCustomMode: true,
      termId,
      subjectId: "art",
      classId: "6a",
      saved: { classId: own?.classId, subjectId: own?.subjectId },
      lead: "subject",
      autoPick: false,
    });
    return {
      ...linked,
      subjects: keepSaved(linked.subjectOptions, own?.subjectId, art),
    };
  };

  it("keeps the subject chosen and listed on the record's own term", () => {
    const own = listed("b2");
    expect([own.subjectId, own.classId]).toEqual(["art", "6a"]);
    expect(ids(own.subjects)).toEqual(["pe", "art"]);
  });

  it("does not offer it on another term", () => {
    const other = listed("b1");
    expect(other.subjectId).toBe("");
    expect(ids(other.subjects)).toEqual(["maths", "pe"]);
  });

  it("reads the whole school's subjects only for an edit whose subject the person's list lacks", () => {
    const hook = flat(hookRaw);
    expect(hook).toContain(
      flat(
        `const savedId = type === "update" ? idOf(record?.subjectId) : undefined;`,
      ),
    );
    expect(hook).toContain(
      flat(`loaded && !!savedId && !subjects.some((s) => s.id === savedId);`),
    );
    expect(hook).toContain(
      flat(`useAllInstitutionSubjects({ enabled: missing })`),
    );
  });

  it("is used by both forms for the Subject menu, the teachers and the saved subject name", () => {
    for (const form of [flat(assignmentRaw), flat(examRaw)]) {
      expect(form).toContain(
        flat(`const selectedSubject = find(watchedSubjectId);`),
      );
      expect(form).toContain(flat(`keepTeacher: isTeacherRole, savedSubject`));
    }
    expect(flat(assignmentRaw)).toContain(
      flat(`useSavedSubject(subjects, type, data, loaded)`),
    );
    expect(flat(examRaw)).toContain(
      flat(`useSavedSubject(subjects, type, saved, loaded)`),
    );
  });
});
