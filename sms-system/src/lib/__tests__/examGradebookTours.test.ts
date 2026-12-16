// The tours' Exams in the Gradebook steps (EXAMS_IN_GRADEBOOK_SPEC.md, PR EG-D). Both are centred: a gradebook may
// have no exam column, and the results screen's Gradebook button shows only to those who run the exam, until the term
// is completed.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { examResultsTourSteps } from "../examResultsTourSteps";
import tourStepsRaw from "../useTourSteps.ts?raw";
import { flat } from "./sourceText";

const STAFF: Role[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
];
const gradebookStep = (role: Role) =>
  examResultsTourSteps(role).find((s) => s.title === "The Gradebook");

describe("the exam results tour's Gradebook step", () => {
  it("is shown to staff, centred, right after the toolbar", () => {
    for (const role of STAFF) {
      const steps = examResultsTourSteps(role);
      const at = steps.findIndex((s) => s.title === "The Gradebook");
      expect(at).toBeGreaterThan(0);
      expect(steps[at - 1].selector).toBe("#tour-exam-results-toolbar");
      expect(steps[at].selector).toBeUndefined();
      expect(String(steps[at].content)).toContain("Put in Gradebook");
      expect(String(steps[at].content)).toContain("Change Gradebook choice");
      expect(String(steps[at].content)).toContain("Excused");
    }
  });

  it("is left out for a spectator, who can't change the choice", () => {
    expect(gradebookStep("spectator")).toBeUndefined();
    expect(gradebookStep("student")).toBeUndefined();
  });
});

describe("the Gradebook tour's exam step", () => {
  const source = flat(tourStepsRaw);
  const gradebook = source.slice(
    source.indexOf(flat("const gradebookSteps")),
    source.indexOf(flat("export const GRADEBOOK_TERM_STEP_INDEX")),
  );

  it("comes last, after the grid, and is centred", () => {
    const grid = gradebook.indexOf(flat("#tour-gradebook-grid-header"));
    const exams = gradebook.indexOf(flat("title: 'Exams in the Gradebook'"));
    expect(grid).toBeGreaterThan(0);
    expect(exams).toBeGreaterThan(grid);
    expect(gradebook.slice(exams)).not.toContain("selector:");
  });

  it("explains the read-only cells, the Exams column and the missing Delete", () => {
    const exams = gradebook.slice(
      gradebook.indexOf(flat("title: 'Exams in the Gradebook'")),
    );
    for (const words of [
      "cells are read-only",
      "The Exams column",
      "Details",
      "has no Delete",
      "Gradebook choice",
    ])
      expect(exams).toContain(flat(words));
  });
});
