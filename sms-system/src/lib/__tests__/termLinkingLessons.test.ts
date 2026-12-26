import { describe, expect, it } from "vitest";
import type { LessonPlan } from "@/hooks/useLessonPlans";
import type { SubjectDoc } from "@/lib/gradebookLogic";
import { visibleSubjectsFor } from "@/lib/gradebookLogic";
import { groupSubjectsFor } from "@/lib/groupSets/scope";
import { gradebookStepOptions } from "@/lib/importGradebookScope";
import { fitChoice } from "@/lib/scopeLinking";
import { emptyPlanForm } from "@/lib/lessonPlanForm";
import {
  NO_FILTERS,
  filterOptions,
  fitPlanFilters,
} from "../../scenes/(dashboard)/lesson-plans/lessonPlansView";
import {
  fitScopeToTerm,
  scopeOptionsFor,
  type ScopeLists,
} from "@/lib/lessonPlanScope";
import outdatedRaw from "@/scenes/(dashboard)/lesson-plans/outdated/index.tsx?raw";
import editorRaw from "@/scenes/(dashboard)/lesson-plans/edit/useLessonPlanEditor.ts?raw";
import stepRaw from "@/scenes/(dashboard)/import/GradebookSetupStep.tsx?raw";
import fetchRaw from "@/lib/importFetch.ts?raw";
import { flat } from "./sourceText";

// Linked Term, Subject and Class menus, PR 2c (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL19–TL22): the Lesson Plans list,
// Possibly Outdated Plans, the Lesson Plan editor, the Import Gradebook step, and the Gradebook and Student Groups.

const plan = (
  id: string,
  termId: string,
  subjectId: string,
  classIds: string[],
  week = 1,
): LessonPlan =>
  ({
    id,
    termId,
    termName: termId.toUpperCase(),
    subjectId,
    subjectName: subjectId.toUpperCase(),
    classIds,
    classNames: classIds.map((c) => c.toUpperCase()),
    week,
    title: id,
    teacherId: "t1",
    teacherName: "T",
    status: "draft",
  }) as unknown as LessonPlan;

const PLANS = [
  plan("p1", "t1", "maths", ["5a"], 1),
  plan("p2", "t1", "art", ["5b"], 2),
  plan("p3", "t2", "maths", ["6a"], 1),
];
const values = (o: { value: string }[]) => o.map((x) => x.value);

describe("Lesson Plans list filters narrow each other (TL19)", () => {
  it("lists only values with plans matching the other filters", () => {
    const o = filterOptions(PLANS, { ...NO_FILTERS, termId: "t1" });
    expect(values(o.subjects)).toEqual(["art", "maths"]);
    expect(values(o.classes)).toEqual(["5a", "5b"]);
    expect(values(o.weeks)).toEqual(["1", "2"]);
    expect(values(o.terms)).toEqual(["t1", "t2"]);
    const bySubject = filterOptions(PLANS, { ...NO_FILTERS, subjectId: "art" });
    expect(values(bySubject.terms)).toEqual(["t1"]);
    expect(values(bySubject.classes)).toEqual(["5b"]);
  });

  it("keeps a chosen value listed even when it no longer fits", () => {
    const o = filterOptions(PLANS, {
      ...NO_FILTERS,
      termId: "t2",
      classId: "5a",
    });
    expect(values(o.classes)).toContain("5a");
    expect(o.classes.find((c) => c.value === "5a")?.label).toBe("5A");
  });

  it("sends other filters that no longer fit back to All, keeping the changed one", () => {
    const f = { ...NO_FILTERS, subjectId: "art", classId: "5b" };
    expect(fitPlanFilters(PLANS, { ...f, termId: "t2" }, ["termId"])).toEqual({
      ...NO_FILTERS,
      termId: "t2",
    });
    expect(fitPlanFilters(PLANS, { ...f, termId: "t1" }, ["termId"])).toEqual({
      ...f,
      termId: "t1",
    });
    expect(fitPlanFilters([], { ...f, termId: "t2" }, ["termId"])).toEqual({
      ...f,
      termId: "t2",
    });
  });
});

describe("Possibly Outdated Plans (TL22)", () => {
  const page = flat(outdatedRaw);
  it("resets Teacher and Subject, but not Reason, on a term change", () => {
    expect(page).toContain(
      flat(`setFilters((f) => ({ ...f, teacherId: "", subjectId: "" }));`),
    );
  });
  it("narrows Teacher and Subject by each other", () => {
    expect(page).toContain(
      flat(`(p) => !filters.subjectId || p.subjectId === filters.subjectId`),
    );
    expect(page).toContain(
      flat(`(p) => !filters.teacherId || p.teacherId === filters.teacherId`),
    );
  });
});

const LISTS: ScopeLists = {
  subjects: [
    {
      id: "maths",
      name: "Maths",
      classScope: "class",
      classIds: ["5a", "6a"],
      teacherIds: ["u1"],
    },
    {
      id: "art",
      name: "Art",
      classScope: "class",
      classIds: ["5b"],
      teacherIds: ["u2"],
    },
    { id: "pe", name: "PE", classScope: "institution", teacherIds: ["u1"] },
  ],
  classes: [
    { id: "5a", name: "5A", termId: "b1" },
    { id: "5b", name: "5B", termId: "b1" },
    { id: "6a", name: "6A", termId: "b2" },
  ],
  terms: [{ id: "b1" }, { id: "b2" }],
  role: "institution_admin",
  uid: "admin",
  isCustomMode: true,
};
const ids = (o: { id: string }[]) => o.map((x) => x.id);

describe("Lesson Plan editor follows the term (TL20)", () => {
  it("narrows the subjects and the classes to the term", () => {
    const o = scopeOptionsFor(LISTS, "maths", "b2", null);
    expect(ids(o.subjects)).toEqual(["maths", "pe"]);
    expect(ids(o.classes)).toEqual(["6a"]);
    expect(ids(scopeOptionsFor(LISTS, "", "", null).subjects)).toEqual([
      "maths",
      "art",
      "pe",
    ]);
  });

  it("keeps a teacher to their own subjects and classes", () => {
    const teacher = { ...LISTS, role: "regular_teacher", uid: "u1" };
    const o = scopeOptionsFor(teacher, "pe", "b1", null);
    expect(ids(o.subjects)).toEqual(["maths", "pe"]);
    expect(ids(o.classes)).toEqual(["5a", "5b"]);
  });

  it("keeps a saved plan's choices listed while its own term is chosen (TL12)", () => {
    const saved = { subjectId: "art", classIds: ["5b"], termId: "b2" };
    const own = scopeOptionsFor(LISTS, "art", "b2", saved);
    expect(ids(own.subjects)).toContain("art");
    expect(ids(own.classes)).toEqual(["5b"]);
    const other = scopeOptionsFor(LISTS, "art", "b1", saved);
    expect(ids(other.classes)).toEqual(["5b"]);
    expect(ids(scopeOptionsFor(LISTS, "maths", "b2", saved).classes)).toEqual([
      "6a",
    ]);
  });

  it("keeps a saved plan's subject listed for a teacher who no longer teaches it (TL12)", () => {
    const teacher = { ...LISTS, role: "regular_teacher", uid: "u1" };
    const saved = { subjectId: "art", classIds: ["5b"], termId: "b1" };
    const own = scopeOptionsFor(teacher, "art", "b1", saved);
    expect(ids(own.subjects)).toEqual(["maths", "pe", "art"]);
    expect(ids(own.classes)).toEqual(["5b"]);
    expect(ids(scopeOptionsFor(teacher, "art", "b2", saved).subjects)).toEqual([
      "maths",
      "pe",
    ]);
  });

  it("unticks classes outside a new term and clears a subject it no longer offers", () => {
    const v = {
      ...emptyPlanForm(),
      subjectId: "maths",
      classIds: ["5a", "6a"],
    };
    expect(
      fitScopeToTerm({ ...v, termId: "b2" }, LISTS, null).classIds,
    ).toEqual(["6a"]);
    const art = { ...emptyPlanForm(), subjectId: "art", classIds: ["5b"] };
    const moved = fitScopeToTerm({ ...art, termId: "b2" }, LISTS, null);
    expect([moved.subjectId, moved.classIds]).toEqual(["", []]);
    const same = { ...v, classIds: ["6a"], termId: "b2" };
    expect(fitScopeToTerm(same, LISTS, null)).toBe(same);
  });

  it("starts a new plan on the current term and fits a term change", () => {
    const editor = flat(editorRaw);
    expect(editor).toContain(
      flat(
        `useStartOnCurrentTerm(mode === "new", baseline, values, options, restart);`,
      ),
    );
    expect(editor).toContain(
      flat(`restart({ ...baseline, termId: currentTermId });`),
    );
    expect(editor).toContain(flat(`? options.fitTerm({ ...v, ...patch })`));
  });
});

describe("Import Gradebook step: the class leads (TL21)", () => {
  const lists = {
    classes: [
      { id: "5a", name: "5A", termId: "b1" },
      { id: "6a", name: "6A", termId: "b2" },
      { id: "x", name: "No subjects", termId: "b1" },
    ],
    subjects: [
      {
        id: "maths",
        name: "Maths",
        classScope: "class",
        classIds: ["5a", "6a"],
      },
    ],
    terms: [
      { id: "b1", name: "B1" },
      { id: "b2", name: "B2" },
    ],
    isCustomMode: true,
  };

  it("lists classes with a subject, and the class's subjects and terms", () => {
    expect(ids(gradebookStepOptions(lists, "").classes)).toEqual(["5a", "6a"]);
    const o = gradebookStepOptions(lists, "6a");
    expect(ids(o.subjects)).toEqual(["maths"]);
    expect(ids(o.terms)).toEqual(["b2"]);
    expect(ids(gradebookStepOptions(lists, "").terms)).toEqual(["b1", "b2"]);
  });

  it("keeps a choice that fits, picks a lone option, and clears the rest", () => {
    expect(fitChoice("b1", [{ id: "b1" }, { id: "b2" }])).toBe("b1");
    expect(fitChoice("b1", [{ id: "b2" }])).toBe("b2");
    expect(fitChoice("", [{ id: "b2" }])).toBe("b2");
    expect(fitChoice("b1", [{ id: "b2" }, { id: "b3" }])).toBe("");
  });

  it("wires the menus to the linked options and reads the linking fields", () => {
    const step = flat(stepRaw);
    expect(step).toContain(
      flat(`onChange={(e) => chooseClass(e.target.value)}`),
    );
    expect(step).toContain(flat(`{options.subjects.map((s) =>`));
    expect(step).toContain(flat(`{options.terms.map((t) =>`));
    expect(flat(fetchRaw)).toContain(
      flat(
        `const classes = await fetchScopeCandidates(() => institutionCollection(institutionId, "classes"));`,
      ),
    );
  });
});

describe("Gradebook and Student Groups use subjectCoversClass", () => {
  const older = { id: "old", name: "Old", teacherIds: ["u1"] } as SubjectDoc;
  const scoped = {
    id: "s",
    name: "S",
    classScope: "class",
    classIds: [],
    teacherIds: ["u1"],
  } as unknown as SubjectDoc;

  it("treats a subject with no classScope as whole-institution and an empty class list as none (TL5, TL6)", () => {
    const shown = visibleSubjectsFor({
      subjects: [older, scoped],
      selectedClassId: "5a",
      role: "institution_admin",
      uid: "a",
    });
    expect(ids(shown)).toEqual(["old"]);
    const user = {
      role: "institution_admin" as const,
      uid: "a",
      departmentId: null,
    };
    expect(ids(groupSubjectsFor([older, scoped], "5a", user))).toEqual(["old"]);
  });
});
