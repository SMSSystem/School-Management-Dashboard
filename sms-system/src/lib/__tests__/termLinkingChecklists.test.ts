import { describe, expect, it } from "vitest";
import { activeSubjects } from "@/lib/scopeLinking";
import activeHookRaw from "@/hooks/useActiveClasses.ts?raw";
import subjectFormRaw from "@/components/forms/SubjectForm.tsx?raw";
import teacherFormRaw from "@/components/forms/TeacherForm.tsx?raw";
import lessonNoteFormRaw from "@/components/forms/LessonNoteForm.tsx?raw";
import { flat } from "./sourceText";

// Linked checklists in places with no Term dropdown, PR 4b (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL9, TL27, TL30): the
// Subject form's classes, the Teacher form's subjects and the Lesson Note form.

// 5a and 6a are running; 7a's block has ended, so it is not passed as running.
const RUNNING = [{ id: "5a" }, { id: "6a" }];
const SUBJECTS = [
  { id: "maths", classScope: "institution" },
  { id: "art", classScope: "class", classIds: ["5a"] },
  { id: "music", classScope: "class", classIds: ["7a"] },
  { id: "legacy" }, // no classScope: whole institution (TL6)
  { id: "none", classScope: "class", classIds: [] },
];
const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe("activeSubjects (TL9, TL27)", () => {
  it("lists whole-school subjects and those of a running class", () => {
    expect(ids(activeSubjects(SUBJECTS, RUNNING))).toEqual([
      "maths",
      "art",
      "legacy",
    ]);
  });

  it("keeps a saved or ticked subject (TL12)", () => {
    expect(ids(activeSubjects(SUBJECTS, RUNNING, ["music", null]))).toEqual([
      "maths",
      "art",
      "music",
      "legacy",
    ]);
  });

  it("hides nothing when no running class is known", () => {
    expect(ids(activeSubjects(SUBJECTS, []))).toEqual(ids(SUBJECTS));
  });
});

describe("the hook and the three forms (PR 4b)", () => {
  it("useActiveSubjects narrows over the running classes", () => {
    expect(flat(activeHookRaw)).toContain(
      flat("activeSubjects(subjects, activeOf(classes), keepIds)"),
    );
  });

  it("the Subject form's checklist keeps the ticked classes; enrolment reads the whole list", () => {
    const form = flat(subjectFormRaw);
    expect(form).toContain(
      flat(
        "liveClasses={activeOf(liveClasses, [...selectedClassIds, ...(data?.classIds ?? [])])}",
      ),
    );
    expect(form).toContain(
      flat(
        "classesToEnroll: enrollmentClassesFor(classScope, selectedClassIds, selectedClassNames, liveClasses)",
      ),
    );
  });

  it("the Teacher form's subjects keep the teacher's own and the ticked ones", () => {
    const form = flat(teacherFormRaw);
    expect(form).toContain(
      flat("const shownSubjects = subjectsOf(subjects, classes, ["),
    );
    expect(form).toContain(flat("{shownSubjects.length === 0 ?"));
    expect(form).toContain(flat("shownSubjects.map((subject) =>"));
    expect(form).toContain(flat("...selectedSubjectIds"));
    expect(form).toContain(
      flat(
        "...subjects.filter((s) => uid && s.teacherIds?.includes(uid)).map((s) => s.id)",
      ),
    );
  });

  it("the Lesson Note form keeps the note's own subjects and classes", () => {
    const form = flat(lessonNoteFormRaw);
    expect(form).toContain(
      flat("activeOf(institutionClasses, noteClassIds(data ?? {}))"),
    );
    expect(form).toContain(
      flat(
        "subjectsOf(institutionSubjects, institutionClasses, noteSubjectIds(data ?? {}))",
      ),
    );
    expect(form).toContain(
      flat(
        "useNoteTargets({ note: data, rawSubjects, allClasses, uid: user?.uid, isTeacherRole })",
      ),
    );
  });
});
