import { describe, expect, it } from "vitest";
import {
  activeClasses,
  classInActiveTerms,
  classesInTerms,
  type ActiveTermScope,
} from "@/lib/scopeLinking";
import {
  narrowClassChoices,
  type ScheduleChoices,
} from "@/lib/schedule/scheduleChoices";
import activeHookRaw from "@/hooks/useActiveClasses.ts?raw";
import weekIdsRaw from "@/scenes/(dashboard)/schedule/useWeekClassIds.ts?raw";
import scheduleRaw from "@/scenes/(dashboard)/schedule/useSchedulePage.ts?raw";
import studentsRaw from "@/scenes/(dashboard)/list/students/index.tsx?raw";
import housesRaw from "@/scenes/(dashboard)/list/houses/index.tsx?raw";
import createRaw from "@/components/forms/AdminCreateUserForm.tsx?raw";
import studentFormRaw from "@/components/forms/StudentForm.tsx?raw";
import teacherFormRaw from "@/components/forms/TeacherForm.tsx?raw";
import backfillRaw from "@/scenes/(dashboard)/admin/backfill-student-classes/index.tsx?raw";
import { flat } from "./sourceText";

// Linked class menus in places with no Term dropdown, PR 4a (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL8, TL27, TL28): the
// Students and Houses class filters, the Schedule's class menu, Create Account, Edit Student, the homeroom on the
// Create Account and Teacher forms, and Backfill Student Classes.

// A custom calendar: blocks b1 and b2 are active (5a, 6a), b3 has ended (7a).
const BLOCKS = [{ id: "b1" }, { id: "b2" }, { id: "b3" }];
const CLASSES = [
  { id: "5a", termId: "b1" },
  { id: "6a", termId: "b2" },
  { id: "7a", termId: "b3" },
  { id: "old" }, // no term
];
const custom: ActiveTermScope = {
  isCustomMode: true,
  activeBlockIds: ["b1", "b2"],
  currentTermId: "b1",
  terms: BLOCKS,
};
// An academic-year calendar: year y1 has terms t1 and t2 (classes c1, c2), year y2 has t3 (class c3).
const TERMS = [
  { id: "t1", academicYearId: "y1" },
  { id: "t2", academicYearId: "y1" },
  { id: "t3", academicYearId: "y2" },
];
const YEAR_CLASSES = [
  { id: "c1", termId: "t1" },
  { id: "c2", termId: "t2" },
  { id: "c3", termId: "t3" },
];
const academic: ActiveTermScope = {
  isCustomMode: false,
  activeBlockIds: [],
  currentTermId: "t2",
  terms: TERMS,
};
const ids = (list: readonly { id: string }[]) => list.map((x) => x.id);

describe("the classes running now (TL8, TL27)", () => {
  it("lists every active block's classes in a custom calendar, not just the current block's", () => {
    expect(ids(activeClasses(CLASSES, custom))).toEqual(["5a", "6a", "old"]);
  });

  it("lists the current term's year in an academic-year calendar", () => {
    expect(ids(activeClasses(YEAR_CLASSES, academic))).toEqual(["c1", "c2"]);
  });

  it("keeps a saved or chosen class that is not running (TL12)", () => {
    expect(ids(activeClasses(CLASSES, custom, ["7a"]))).toEqual([
      "5a",
      "6a",
      "7a",
      "old",
    ]);
    expect(ids(activeClasses(YEAR_CLASSES, academic, ["c3", ""]))).toEqual([
      "c1",
      "c2",
      "c3",
    ]);
  });

  it("hides nothing on a guess: no active block, no current term, or a class with no term", () => {
    expect(
      ids(activeClasses(CLASSES, { ...custom, activeBlockIds: [] })),
    ).toEqual(["5a", "6a", "7a", "old"]);
    expect(
      ids(activeClasses(YEAR_CLASSES, { ...academic, currentTermId: "" })),
    ).toEqual(["c1", "c2", "c3"]);
    expect(classInActiveTerms(undefined, custom)).toBe(true);
  });

  it("is applied by one hook, which leaves another school's classes alone", () => {
    const hook = flat(activeHookRaw);
    expect(hook).toContain(
      flat("activeBlockIds: activeTimeBlocks.map((b) => b.term.id)"),
    );
    expect(hook).toContain(
      flat(
        "const sameSchool = !listInstitutionId || listInstitutionId === institutionId;",
      ),
    );
    expect(hook).toContain(
      flat(
        "sameSchool ? activeClasses(classes, scope, keepIds) : [...classes]",
      ),
    );
  });
});

describe("the places that use it", () => {
  it("narrows the Students and Houses class filters, keeping the chosen class", () => {
    expect(flat(studentsRaw)).toContain(
      flat("activeOf(liveClasses, [list.extra])"),
    );
    expect(flat(housesRaw)).toContain(
      flat("activeOf(classes ?? [], [classFilter])"),
    );
  });

  it("narrows Create Account's class menus for the school picked in the form", () => {
    const form = flat(createRaw);
    expect(form).toContain(
      flat("const activeOf = useActiveClasses(institutionIdValue);"),
    );
    expect(form).toContain(
      flat("classes={activeOf(classes, [homeroomIdValue])}"),
    );
    expect(form).toContain(
      flat(
        "classes={activeOf(classes, [homeClassIdValue, ...extras.extraClassIds])}",
      ),
    );
  });

  it("keeps an edited student's saved classes and the current choices", () => {
    const form = flat(studentFormRaw);
    expect(form).toContain(
      flat("const activeOf = useActiveClasses(institutionId);"),
    );
    expect(form).toContain(flat("homeClassId, ...extras.extraClassIds"));
    expect(form).toContain(flat("{shownClasses.map((c) =>"));
    expect(form).toContain(flat("classes={shownClasses}"));
  });

  it("keeps a teacher's saved homeroom and a backfill row's own class", () => {
    expect(flat(teacherFormRaw)).toContain(
      flat(
        'activeOf(classes, [loadedUser?.assignedClassId as string | undefined, watch("assignedClassId")])',
      ),
    );
    expect(flat(backfillRaw)).toContain(
      flat("activeOf(classes, [s.classId, s.pendingClassId])"),
    );
  });
});

describe("the Schedule's class menu (TL28)", () => {
  const choices: ScheduleChoices = {
    canChoose: true,
    initial: { by: "class", id: "7a" },
    classes: [
      { id: "5a", name: "5A" },
      { id: "6a", name: "6A" },
      { id: "7a", name: "7A" },
    ],
    teachers: [{ id: "t", name: "T" }],
  };

  it("lists the classes of the terms the shown week falls in", () => {
    expect(
      ids(
        classesInTerms(CLASSES, ["b2"], { terms: BLOCKS, isCustomMode: true }),
      ),
    ).toEqual(["6a", "old"]);
    expect(
      ids(
        classesInTerms(YEAR_CLASSES, ["t1"], {
          terms: TERMS,
          isCustomMode: false,
        }),
      ),
    ).toEqual(["c1", "c2"]);
    expect(
      ids(classesInTerms(CLASSES, [], { terms: BLOCKS, isCustomMode: true })),
    ).toEqual(ids(CLASSES));
  });

  it("keeps the class shown, and opens on a class of the week", () => {
    const narrowed = narrowClassChoices(choices, new Set(["5a", "6a"]));
    expect(ids(narrowed.classes)).toEqual(["5a", "6a"]);
    expect(narrowed.initial).toEqual({ by: "class", id: "5a" });
    expect(
      ids(narrowClassChoices(choices, new Set(["5a"]), "7a").classes),
    ).toEqual(["5a", "7a"]);
    expect(narrowClassChoices(choices, new Set(["5a"]), "7a").initial).toEqual({
      by: "class",
      id: "7a",
    });
  });

  it("changes nothing for a week in no term, or for someone who cannot choose", () => {
    expect(narrowClassChoices(choices, null)).toBe(choices);
    const fixed = { ...choices, canChoose: false };
    expect(narrowClassChoices(fixed, new Set(["5a"]))).toBe(fixed);
  });

  it("checks a link against the whole list and narrows only the menu", () => {
    const page = flat(scheduleRaw);
    expect(page).toContain(
      flat(
        'const linkedClassId = params.get("by") === "class" ? params.get("id") : null;',
      ),
    );
    expect(page).toContain(
      flat(
        "weekClassIds(termsCovering(urlWeekStart(params, today, base.calendar), base.calendar)),",
      ),
    );
    expect(page).toContain(flat("weekClassIds(shown.weekTermIds),"));
    expect(page).toContain(flat("choices: menuChoices,"));
    expect(flat(weekIdsRaw)).toContain(flat("termIds.length === 0 ? null"));
  });
});
