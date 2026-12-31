// The Lesson Plans tours (LESSON_PLANS_FEATURE_SPEC.md section 12): the list's and the editor's. A step whose target
// has gone shows its spotlight in the wrong place and nothing else would notice, so every target is pinned to the
// pages' source, with the role filter and the rule that each button shows only once its page has drawn.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { lessonPlanTourSteps } from "../lessonPlanTourSteps";
import { lessonPlanEditorTourSteps } from "../lessonPlanEditorTourSteps";
import tourStepsRaw from "../useTourSteps.ts?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import listRaw from "../../scenes/(dashboard)/lesson-plans/index.tsx?raw";
import headerRaw from "../../scenes/(dashboard)/lesson-plans/PlanListHeader.tsx?raw";
import tabsRaw from "../../scenes/(dashboard)/lesson-plans/PlanTabs.tsx?raw";
import filtersRaw from "../../scenes/(dashboard)/lesson-plans/PlanListFilters.tsx?raw";
import editorRaw from "../../scenes/(dashboard)/lesson-plans/edit/index.tsx?raw";
import scopeRaw from "../../scenes/(dashboard)/lesson-plans/edit/ScopeFields.tsx?raw";
import sectionsRaw from "../../scenes/(dashboard)/lesson-plans/edit/SectionFields.tsx?raw";
import fieldsRaw from "../../scenes/(dashboard)/lesson-plans/edit/fields.tsx?raw";
import { flat } from "./sourceText";

const PLAN_ROLES: Role[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
  "spectator",
];
const AUTHORS: Role[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
];
const listSources = flat(listRaw + headerRaw + tabsRaw + filtersRaw);
const editorSources = flat(editorRaw + scopeRaw + sectionsRaw);
const selectors = (steps: { selector?: string }[]) =>
  steps.map((s) => s.selector).filter(Boolean) as string[];
const listSelectors = (role: Role) => selectors(lessonPlanTourSteps(role));
const listTitles = (role: Role) =>
  lessonPlanTourSteps(role).map((s) => s.title);
// An id may be written as id="…" or passed to SectionFieldset as tourId="…" (which sets the fieldset's id).
const hasTarget = (sources: string, selector: string) =>
  sources.includes(`id="${selector.slice(1)}"`) ||
  sources.includes(`tourId="${selector.slice(1)}"`);

describe("the Lesson Plans tours", () => {
  it("are registered, and started only by the pages' own button", () => {
    expect(flat(tourStepsRaw)).toContain(
      flat("{ tour: 'lessonPlans', steps: lessonPlanTourSteps(role) }"),
    );
    expect(flat(tourStepsRaw)).toContain(
      flat(
        "{ tour: 'lessonPlanEditor', steps: lessonPlanEditorTourSteps(role) }",
      ),
    );
    expect(flat(buttonRaw)).toContain(flat("collapseForTour();"));
    expect(flat(buttonRaw)).toContain(flat("startNextStep(tour);"));
  });

  it("offer the list tour once the list has loaded, and the editor tour once the form is drawn", () => {
    expect(flat(listRaw)).toContain(flat("showTour={!loading}"));
    expect(flat(headerRaw)).toContain(
      flat('{showTour && <TourButton tour="lessonPlans" />}'),
    );
    // The editor's heading is drawn only after its loading and "can't edit" screens.
    expect(flat(editorRaw)).toContain(
      flat('<TourButton tour="lessonPlanEditor" />'),
    );
    expect(flat(fieldsRaw)).toContain(flat("id={tourId}"));
  });

  it.each(PLAN_ROLES)("target only ids on the list, for %s", (role) => {
    for (const selector of listSelectors(role))
      expect(hasTarget(listSources, selector), selector).toBe(true);
  });

  it.each(AUTHORS)("target only ids in the editor, for %s", (role) => {
    for (const selector of selectors(lessonPlanEditorTourSteps(role)))
      expect(hasTarget(editorSources, selector), selector).toBe(true);
  });

  it("never route away or wait on an action", () => {
    for (const role of PLAN_ROLES) {
      for (const s of [
        ...lessonPlanTourSteps(role),
        ...lessonPlanEditorTourSteps(role),
      ]) {
        expect(s.nextRoute).toBeUndefined();
        expect(s.prevRoute).toBeUndefined();
      }
    }
  });

  it("fit a phone: every card aligns to its target's left edge, and the actions spotlight the full-width row", () => {
    for (const role of PLAN_ROLES) {
      for (const s of lessonPlanTourSteps(role)) {
        if (s.selector === "#tour-lesson-plans-heading")
          expect(s.side, role).toBe("bottom-left");
        if (s.selector === "#tour-lesson-plans-actions")
          expect(s.side, role).toBe("bottom-left");
      }
    }
    // On a phone the buttons wrap under the heading, so a button's own edge is no guide; the row spans the screen.
    expect(flat(headerRaw)).toContain(
      flat(
        'id="tour-lesson-plans-actions" className="flex flex-wrap items-center justify-between gap-3"',
      ),
    );
  });
});

describe("cards on a phone", () => {
  it("align every spotlit card to its target's left edge (a centred card ran off a 375 px screen)", () => {
    for (const role of PLAN_ROLES)
      for (const s of [
        ...lessonPlanTourSteps(role),
        ...lessonPlanEditorTourSteps(role),
      ])
        if (s.selector)
          expect(
            ["bottom-left", "top-left"],
            `${role} ${s.selector}`,
          ).toContain(s.side);
  });
});

describe("the list steps each role sees", () => {
  it("shows the actions (New plan) to authors only", () => {
    for (const role of PLAN_ROLES)
      expect(
        listSelectors(role).includes("#tour-lesson-plans-actions"),
        role,
      ).toBe(role !== "spectator");
  });

  it("shows the tabs to the admin and the senior teacher only (the others have one tab, so none is drawn)", () => {
    for (const role of PLAN_ROLES)
      expect(
        listSelectors(role).includes("#tour-lesson-plans-tabs"),
        role,
      ).toBe(["institution_admin", "senior_teacher"].includes(role));
  });

  it("shows the template and outdated screens to the admin only", () => {
    for (const role of PLAN_ROLES) {
      const text = lessonPlanTourSteps(role)
        .map((s) => String(s.content))
        .join(" ");
      expect(text.includes("School template"), role).toBe(
        role === "institution_admin",
      );
      expect(listTitles(role).includes("Outdated plans"), role).toBe(
        role === "institution_admin",
      );
    }
  });

  it("explains reviewing to reviewers, and submitting to teachers, as centred steps", () => {
    for (const role of PLAN_ROLES) {
      expect(listTitles(role).includes("Reviewing"), role).toBe(
        ["institution_admin", "senior_teacher"].includes(role),
      );
      expect(listTitles(role).includes("From draft to reviewed"), role).toBe(
        ["senior_teacher", "regular_teacher"].includes(role),
      );
    }
    const centred = lessonPlanTourSteps("senior_teacher").filter((s) =>
      ["Reviewing", "From draft to reviewed", "The reflection"].includes(
        String(s.title),
      ),
    );
    expect(centred).toHaveLength(3);
    for (const s of centred) expect(s.selector).toBeUndefined();
  });

  it("gives the spectator a read-only tour", () => {
    expect(listTitles("spectator")).toContain("Reading plans");
    const text = lessonPlanTourSteps("spectator")
      .map((s) => String(s.content))
      .join(" ");
    expect(text).not.toMatch(/New plan opens|Save and submit|Mark reviewed/);
  });

  it("gives every role the heading, the filters and the list", () => {
    for (const role of PLAN_ROLES)
      expect(listSelectors(role)).toEqual(
        expect.arrayContaining([
          "#tour-lesson-plans-heading",
          "#tour-lesson-plans-filters",
          "#tour-lesson-plans-list",
        ]),
      );
  });
});

describe("the editor steps", () => {
  it("explain the slots and the homework assignment in centred steps (they aren't always drawn)", () => {
    const steps = lessonPlanEditorTourSteps("regular_teacher");
    for (const title of ["Timetable slots", "Homework"])
      expect(steps.find((s) => s.title === title)?.selector).toBeUndefined();
  });

  it("finish a plan by submitting it, or for an admin by marking it ready", () => {
    const saveText = (role: Role) =>
      String(
        lessonPlanEditorTourSteps(role).find((s) => s.title === "Saving")
          ?.content,
      );
    expect(saveText("institution_admin")).toContain("Save and mark ready");
    for (const role of ["senior_teacher", "regular_teacher"] as Role[])
      expect(saveText(role)).toContain("Save and submit for review");
  });
});

describe("the words match who does what", () => {
  const allText = (role: Role) =>
    [...lessonPlanTourSteps(role), ...lessonPlanEditorTourSteps(role)]
      .map((s) => String(s.content))
      .join(" ");

  it("sends a senior teacher's own plan to an administrator only (they review regular teachers' plans)", () => {
    expect(allText("senior_teacher")).not.toContain("head of department");
    expect(allText("regular_teacher")).toContain(
      "your head of department or an administrator",
    );
  });

  it("says only an assignment link opens its own page (the others open their lists)", () => {
    const planPage = lessonPlanTourSteps("regular_teacher").find(
      (s) => s.title === "On a plan's page",
    );
    expect(String(planPage?.content)).toContain(
      "lesson notes, rubrics and exams open their lists",
    );
  });

  it("says a PDF's or photo's name opens it to read, on the plan page and in the read-only tour (DV36)", () => {
    for (const [role, title] of [
      ["regular_teacher", "On a plan's page"],
      ["spectator", "Reading plans"],
    ] as const) {
      const found = lessonPlanTourSteps(role).find((s) => s.title === title);
      expect(String(found?.content), role).toContain(
        "A PDF's or photo's name opens it",
      );
    }
  });

  it("shows the reflection to every author, admins included", () => {
    for (const role of AUTHORS)
      expect(listTitles(role).includes("The reflection"), role).toBe(true);
  });

  it("names time blocks as well as terms in the dates step", () => {
    const dates = lessonPlanEditorTourSteps("regular_teacher").find(
      (s) => s.title === "Lesson dates",
    );
    expect(String(dates?.content)).toContain("term or time block");
  });
});
