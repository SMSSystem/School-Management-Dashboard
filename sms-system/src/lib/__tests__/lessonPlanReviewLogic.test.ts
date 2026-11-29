import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEMPLATE,
  mergeTemplate,
  savedTemplateVersion,
  sectionName,
  templateSections,
  validateTemplate,
  sectionShown,
} from "../lessonPlanTemplate";
import {
  defaultOutdatedTerm,
  outdatedReasons,
  outdatedText,
  schoolYearStart,
  type OutdatedTerm,
} from "../lessonPlanOutdated";
import {
  duplicateFormFrom,
  formSectionHasContent,
  keepOfferedScope,
} from "../lessonPlanDuplicate";
import { emptyPlanForm } from "../lessonPlanForm";
import {
  canManagePlans,
  canReviewPlans,
  planActions,
} from "../lessonPlanStatus";
import { reviewFilters } from "../lessonPlanQueries";
import type { LessonPlanDocument } from "@/types/lessonPlans";

// Lesson plans LP2's pure rules (LESSON_PLANS_FEATURE_SPEC.md sections 6 and 7.6): the school template, the
// "possibly outdated" reasons, and duplicating a plan.

describe("the school template", () => {
  it("uses the built-in template, version 0, when the school has none", () => {
    expect(mergeTemplate(undefined)).toEqual(DEFAULT_TEMPLATE);
    expect(DEFAULT_TEMPLATE.sections.objectives.heading).toBe(
      "Learning objectives",
    );
  });

  it("reads a stored template back, filling gaps and keeping required sections shown", () => {
    const t = mergeTemplate({
      version: 3,
      sections: {
        objectives: { heading: "Goals", shown: false },
        notes: { heading: "  ", shown: false },
        differentiation: { labels: { ready: "Secure" } },
        unknown: { heading: "x" },
      },
    });
    expect(t.version).toBe(3);
    expect(t.sections.objectives).toEqual({ heading: "Goals", shown: true });
    expect(t.sections.notes).toEqual({ heading: "Notes", shown: false });
    expect(t.differentiationLabels).toEqual({
      ready: "Secure",
      nearReady: "Near ready",
      notReady: "Not ready",
    });
    expect(Object.keys(t.sections)).not.toContain("unknown");
  });

  it("round-trips through the stored shape", () => {
    const t = mergeTemplate({
      version: 2,
      sections: { homework: { heading: "Follow-up", shown: false } },
    });
    expect(
      mergeTemplate({ version: 2, sections: templateSections(t) }),
    ).toEqual(t);
  });

  it("checks headings and labels before saving", () => {
    const t = structuredClone(DEFAULT_TEMPLATE);
    t.sections.activities.heading = "";
    t.sections.objectives.shown = false;
    t.sections.notes.heading = "x".repeat(61);
    t.differentiationLabels.ready = " ";
    expect(Object.keys(validateTemplate(t)).sort()).toEqual([
      "activities",
      "labels",
      "notes",
      "objectives",
    ]);
    expect(validateTemplate(DEFAULT_TEMPLATE)).toEqual({});
  });

  it("saves a plan with the current template version, never a lower one than it has", () => {
    expect(savedTemplateVersion(undefined, 3)).toBe(3);
    expect(savedTemplateVersion(2, 3)).toBe(3);
    expect(savedTemplateVersion(3, 0)).toBe(3);
  });

  it("keeps each section's own name for labels, whatever its heading", () => {
    expect(sectionName("homework")).toBe("Homework and follow-up");
  });

  it("still shows a hidden section that already has content", () => {
    const t = structuredClone(DEFAULT_TEMPLATE);
    t.sections.notes.shown = false;
    expect(sectionShown(t, "notes", false)).toBe(false);
    expect(sectionShown(t, "notes", true)).toBe(true);
  });
});

describe("possibly outdated plans", () => {
  const at = (iso: string) => ({
    toMillis: () => Date.parse(`${iso}T12:00:00Z`),
  });
  const now = Date.parse("2026-11-29T12:00:00Z");
  const today = "2026-11-29";
  const terms: OutdatedTerm[] = [
    {
      id: "t1",
      startDate: "2025-09-01",
      endDate: "2025-12-15",
      status: "completed",
      academicYearId: "y25",
    },
    {
      id: "t4",
      startDate: "2026-09-07",
      endDate: "2026-12-18",
      status: "active",
      academicYearId: "y26",
    },
    {
      id: "t5",
      startDate: "2027-01-05",
      endDate: "2027-04-01",
      status: "upcoming",
      academicYearId: "y26",
    },
  ];
  const ctx = (termId: string, templateVersion = 0) => ({
    term: terms.find((t) => t.id === termId),
    templateVersion,
    templateUpdatedAt: Date.parse("2026-10-15T12:00:00Z"),
    today,
    now,
    yearStart: schoolYearStart(terms, today, now),
  });

  it("starts the school year at the first term of the active term's year", () => {
    expect(schoolYearStart(terms, today, now)).toBe("2026-09-07");
    expect(
      schoolYearStart([{ id: "b1", startDate: "2026-01-01" }], today, now),
    ).toBe("2025-11-29");
  });

  it("flags a plan whose term has ended, until an admin confirms it this school year", () => {
    const plan = { termId: "t1", updatedAt: at("2026-10-01") };
    expect(outdatedReasons(plan, ctx("t1"))).toEqual(["term-ended"]);
    expect(
      outdatedReasons(
        { ...plan, confirmedCurrentAt: at("2026-06-01") },
        ctx("t1"),
      ),
    ).toEqual(["term-ended"]);
    expect(
      outdatedReasons(
        { ...plan, confirmedCurrentAt: at("2026-10-02") },
        ctx("t1"),
      ),
    ).toEqual([]);
    expect(outdatedReasons({ ...plan, termId: "t4" }, ctx("t4"))).toEqual([]);
  });

  it("flags an older template and a year without updates", () => {
    expect(
      outdatedReasons(
        { termId: "t4", templateVersion: 1, updatedAt: at("2025-11-01") },
        ctx("t4", 2),
      ),
    ).toEqual(["old-template", "not-updated"]);
    // Confirmed after the template changed: current until the next change; confirmed before it: still outdated.
    expect(
      outdatedReasons(
        {
          termId: "t4",
          templateVersion: 1,
          updatedAt: at("2026-09-01"),
          confirmedCurrentAt: at("2026-10-20"),
        },
        ctx("t4", 2),
      ),
    ).toEqual([]);
    expect(
      outdatedReasons(
        {
          termId: "t4",
          templateVersion: 1,
          updatedAt: at("2026-09-01"),
          confirmedCurrentAt: at("2026-10-01"),
        },
        ctx("t4", 2),
      ),
    ).toEqual(["old-template"]);
    expect(
      outdatedReasons(
        {
          termId: "t4",
          updatedAt: at("2025-11-01"),
          confirmedCurrentAt: at("2026-03-01"),
        },
        ctx("t4"),
      ),
    ).toEqual([]);
    expect(defaultOutdatedTerm(terms, today)).toBe("t1");
    expect(defaultOutdatedTerm(terms.slice(1), today)).toBe("t4");
    expect(defaultOutdatedTerm([], today)).toBeUndefined();
    expect(outdatedText(["term-ended", "old-template"])).toBe(
      "Outdated: its term has ended; written with an older template",
    );
  });
});

describe("duplicating a plan", () => {
  const plan = {
    title: "Fractions",
    subjectId: "s1",
    classIds: ["c1", "c2"],
    termId: "t1",
    lessonDates: ["2026-09-14"],
  } as LessonPlanDocument;

  it("copies the plan with no lesson dates", () => {
    const v = duplicateFormFrom(plan, null);
    expect(v.title).toBe("Fractions");
    expect(v.lessonDates).toEqual([""]);
    expect(v.classIds).toEqual(["c1", "c2"]);
  });

  it("keeps only the subject and classes this person plans for", () => {
    const v = duplicateFormFrom(plan, null);
    expect(
      keepOfferedScope(v, [{ id: "s1" }], [{ id: "c2" }]).classIds,
    ).toEqual(["c2"]);
    // A subject they plan for but teach no class of keeps no classes.
    expect(keepOfferedScope(v, [{ id: "s1" }], []).classIds).toEqual([]);
    expect(keepOfferedScope(v, [{ id: "s9" }], [])).toMatchObject({
      subjectId: "",
      classIds: [],
    });
    expect(
      keepOfferedScope(v, [{ id: "s1" }], [{ id: "c1" }, { id: "c2" }]),
    ).toBe(v);
  });

  it("knows when a hideable section holds content", () => {
    const v = emptyPlanForm();
    expect(formSectionHasContent(v, "notes")).toBe(false);
    expect(
      formSectionHasContent({ ...v, notes: "Bring rulers" }, "notes"),
    ).toBe(true);
    expect(
      formSectionHasContent(
        {
          ...v,
          differentiation: { ready: "", nearReady: "Pairs", notReady: "" },
        },
        "differentiation",
      ),
    ).toBe(true);
  });

  it("lets authors duplicate, never the spectator", () => {
    const facts = {
      status: "reviewed" as const,
      teacherId: "t1",
      teacherRole: "regular_teacher",
    };
    expect(
      planActions(facts, {
        uid: "t2",
        role: "regular_teacher",
        departmentId: null,
      }).duplicate,
    ).toBe(true);
    expect(
      planActions(facts, { uid: "x", role: "spectator", departmentId: null })
        .duplicate,
    ).toBe(false);
  });
});

describe("who reviews and manages plans", () => {
  it("gives the review tab to admins and senior teachers, and the template to admins", () => {
    expect(canReviewPlans("senior_teacher")).toBe(true);
    expect(canReviewPlans("regular_teacher")).toBe(false);
    expect(canManagePlans("institution_admin")).toBe(true);
    expect(canManagePlans("senior_teacher")).toBe(false);
    expect(canManagePlans("spectator")).toBe(false);
  });

  it("builds a review query only for those who review, with the department's filters for a senior teacher", () => {
    const who = (role: string, departmentId: string | null = "d1") => ({
      role: role as never,
      uid: "u",
      departmentId,
    });
    expect(reviewFilters(who("institution_admin"))[0]).toHaveLength(1);
    expect(reviewFilters(who("senior_teacher"))[0]).toHaveLength(3);
    expect(reviewFilters(who("senior_teacher", null))).toEqual([]);
    expect(reviewFilters(who("regular_teacher"))).toEqual([]);
    expect(reviewFilters(who("spectator"))).toEqual([]);
  });
});
