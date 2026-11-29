import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarTermLabel, lessonPlanWeek } from "../lessonPlanWeek";
import {
  planActions,
  canAuthorPlans,
  type PlanFacts,
} from "../lessonPlanStatus";
import {
  cleanDates,
  emptyPlanForm,
  formsDiffer,
  planBodyFields,
  planFormFrom,
  planScopeFields,
  totalMinutes,
  validatePlanForm,
  type PlanFormValues,
} from "../lessonPlanForm";
import {
  clearAllLessonPlanDrafts,
  lessonPlanDraftKey,
  readLessonPlanDraft,
  writeLessonPlanDraft,
} from "../lessonPlanDraft";
import { canOpenLessonPlans } from "../roleCapabilities";
import type { LessonPlanDocument } from "@/types/lessonPlans";

// Lesson plans' pure rules (LESSON_PLANS_FEATURE_SPEC.md, LP1): the week, the actions by role and status (which mirror
// firestore.rules), the editor's values and checks, and the tab draft.

describe("the week of the term", () => {
  it("counts whole weeks from the term's first Monday, from 1", () => {
    // 2026-09-07 is a Monday.
    expect(lessonPlanWeek("2026-09-07", "2026-09-07")).toBe(1);
    expect(lessonPlanWeek("2026-09-11", "2026-09-07")).toBe(1);
    expect(lessonPlanWeek("2026-09-14", "2026-09-07")).toBe(2);
    // A term starting mid-week: its first week is still week 1.
    expect(lessonPlanWeek("2026-09-10", "2026-09-09")).toBe(1);
    expect(lessonPlanWeek("2026-11-30", "2026-09-07")).toBe(13);
  });

  it("has no week before the term or without dates", () => {
    expect(lessonPlanWeek("2026-08-31", "2026-09-07")).toBeNull();
    expect(lessonPlanWeek("", "2026-09-07")).toBeNull();
    expect(lessonPlanWeek("2026-09-07", undefined)).toBeNull();
  });

  it("says Term or Time block by the school's calendar", () => {
    expect(calendarTermLabel("academic_year")).toBe("Term");
    expect(calendarTermLabel(undefined)).toBe("Term");
    expect(calendarTermLabel("custom")).toBe("Time block");
  });
});

describe("who may do what", () => {
  const plan = (over: Partial<PlanFacts> = {}): PlanFacts => ({
    status: "draft",
    teacherId: "t1",
    teacherRole: "regular_teacher",
    departmentId: "d1",
    ...over,
  });
  const teacher = { uid: "t1", role: "regular_teacher", departmentId: "d1" };
  const senior = { uid: "s1", role: "senior_teacher", departmentId: "d1" };
  const admin = { uid: "a1", role: "institution_admin", departmentId: null };
  const spectator = { uid: "x1", role: "spectator", departmentId: null };

  it("lets the author edit, submit and delete a draft or returned plan", () => {
    for (const status of ["draft", "returned"] as const) {
      expect(planActions(plan({ status }), teacher)).toMatchObject({
        edit: true,
        submit: true,
        markReady: false,
        delete: true,
      });
    }
  });

  it("locks a submitted plan, which its author can withdraw", () => {
    expect(planActions(plan({ status: "submitted" }), teacher)).toMatchObject({
      edit: false,
      submit: false,
      withdraw: true,
      delete: true,
    });
  });

  it("keeps a reviewed plan from its author, but not from an admin", () => {
    expect(planActions(plan({ status: "reviewed" }), teacher)).toMatchObject({
      edit: false,
      delete: false,
    });
    expect(planActions(plan({ status: "reviewed" }), admin).delete).toBe(true);
  });

  it("gives an admin's own plan Mark Ready, not Submit", () => {
    expect(
      planActions(
        plan({ teacherId: "a1", teacherRole: "institution_admin" }),
        admin,
      ),
    ).toMatchObject({
      edit: true,
      submit: false,
      markReady: true,
    });
  });

  it("lets a senior teacher review a submitted plan of a regular teacher in their department only", () => {
    expect(planActions(plan({ status: "submitted" }), senior).review).toBe(
      true,
    );
    expect(
      planActions(plan({ status: "submitted", departmentId: "d2" }), senior)
        .review,
    ).toBe(false);
    expect(
      planActions(
        plan({ status: "submitted", teacherRole: "senior_teacher" }),
        senior,
      ).review,
    ).toBe(false);
    expect(planActions(plan({ status: "submitted" }), admin).review).toBe(true);
    expect(planActions(plan({ status: "draft" }), admin).review).toBe(false);
  });

  it("gives the spectator nothing to do", () => {
    expect(Object.values(planActions(plan(), spectator)).some(Boolean)).toBe(
      false,
    );
    expect(canAuthorPlans("spectator")).toBe(false);
    expect(canAuthorPlans("regular_teacher")).toBe(true);
    expect(canAuthorPlans("super_admin")).toBe(false);
  });

  it("opens Lesson Plans to staff and the spectator only", () => {
    for (const role of [
      "institution_admin",
      "senior_teacher",
      "regular_teacher",
      "spectator",
    ])
      expect(canOpenLessonPlans(role as never), role).toBe(true);
    for (const role of ["student", "parent", "super_admin", null])
      expect(canOpenLessonPlans(role as never), String(role)).toBe(false);
  });
});

const filledForm = (over: Partial<PlanFormValues> = {}): PlanFormValues => ({
  ...emptyPlanForm(),
  title: "  Fractions  ",
  subjectId: "s1",
  classIds: ["c1", "c2"],
  termId: "t1",
  lessonDates: ["2026-09-15", "", "2026-09-14", "2026-09-15"],
  objectives: ["Add fractions", " "],
  activities: [
    { phase: "introduction", title: "Warm-up", minutes: "10", description: "" },
    { phase: "development", title: "", minutes: "", description: "" },
  ],
  links: [{ url: " https://example.org ", label: "" }],
  ...over,
});

describe("the editor's values", () => {
  it("cleans dates: real ones only, sorted, each once", () => {
    expect(
      cleanDates(["2026-09-15", "", "2026-09-14", "2026-09-15", "nope"]),
    ).toEqual(["2026-09-14", "2026-09-15"]);
  });

  it("asks for the scope and one objective", () => {
    const errors = validatePlanForm(emptyPlanForm());
    expect(Object.keys(errors).sort()).toEqual([
      "classIds",
      "lessonDates",
      "objectives",
      "subjectId",
      "termId",
      "title",
    ]);
    expect(validatePlanForm(filledForm())).toEqual({});
  });

  it("enforces the caps and checks links", () => {
    expect(
      validatePlanForm(filledForm({ classIds: ["1", "2", "3", "4", "5", "6"] }))
        .classIds,
    ).toMatch(/at most 5/);
    const dates = Array.from(
      { length: 11 },
      (_, i) => `2026-09-${String(i + 1).padStart(2, "0")}`,
    );
    expect(
      validatePlanForm(filledForm({ lessonDates: dates })).lessonDates,
    ).toMatch(/at most 10/);
    expect(
      validatePlanForm(
        filledForm({ links: [{ url: "javascript:alert(1)", label: "" }] }),
      ).links,
    ).toMatch(/http/);
    expect(
      validatePlanForm(
        filledForm({
          activities: [
            { phase: "other", title: "", minutes: "5", description: "x" },
          ],
        }),
      ).activities,
    ).toMatch(/title/);
  });

  it("builds the plan's scope fields and week", () => {
    expect(
      planScopeFields(filledForm(), {
        subjectName: "Maths",
        classNames: { c1: "5A", c2: "5B" },
        termName: "Term 1",
        termStartDate: "2026-09-07",
        templateVersion: 3,
      }),
    ).toEqual({
      title: "Fractions",
      subjectId: "s1",
      subjectName: "Maths",
      classIds: ["c1", "c2"],
      classNames: ["5A", "5B"],
      termId: "t1",
      termName: "Term 1",
      lessonDates: ["2026-09-14", "2026-09-15"],
      firstLessonDate: "2026-09-14",
      week: 2,
      templateVersion: 3,
      slotIds: [],
      slotLabels: [],
    });
  });

  it("builds the body with blank rows dropped", () => {
    const body = planBodyFields(filledForm());
    expect(body.objectives).toEqual(["Add fractions"]);
    expect(body.activities).toEqual([
      { phase: "introduction", title: "Warm-up", minutes: 10, description: "" },
    ]);
    expect(body.links).toEqual([{ url: "https://example.org" }]);
    expect(body.linked).toEqual([]);
    expect(totalMinutes(filledForm().activities)).toBe(10);
  });

  it("reads a saved plan back, with a blank row to type into", () => {
    const plan = {
      title: "T",
      subjectId: "s",
      classIds: ["c"],
      termId: "t",
      lessonDates: ["2026-09-14"],
    } as LessonPlanDocument;
    const values = planFormFrom(plan, null);
    expect(values.objectives).toEqual([""]);
    expect(values.lessonDates).toEqual(["2026-09-14"]);
    expect(formsDiffer(values, planFormFrom(plan, null))).toBe(false);
    expect(formsDiffer(values, { ...values, title: "U" })).toBe(true);
  });
});

describe("the tab draft", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is kept per person and plan, read back, and cleared at sign-out", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const key = lessonPlanDraftKey("u1", null);
    expect(key).toBe("lesson_plan_draft:u1:new");
    expect(lessonPlanDraftKey("u1", null, "p9")).toBe(
      "lesson_plan_draft:u1:copy-p9",
    );
    expect(lessonPlanDraftKey("u1", "p1", "p9")).toBe(
      "lesson_plan_draft:u1:p1",
    );
    expect(writeLessonPlanDraft(key, emptyPlanForm(), 42)).toBe(true);
    expect(readLessonPlanDraft(key)).toEqual({
      savedAt: 42,
      values: emptyPlanForm(),
    });
    store.set("other", "1");
    clearAllLessonPlanDrafts();
    expect([...store.keys()]).toEqual(["other"]);
    expect(readLessonPlanDraft(key)).toBeNull();
  });
});
