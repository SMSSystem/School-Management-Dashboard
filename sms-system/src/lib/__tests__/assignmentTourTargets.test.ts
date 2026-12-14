// The Assignments tours (SUBMISSION_FILES_SPEC.md PR F2). A step whose target has gone shows its spotlight in the
// wrong place and nothing else would notice, so every target is pinned to the source that draws it. Parts that show
// only sometimes (the subject filter, the "Has ungraded work" box, the rubric, the student's lazy upload area) must
// stay centred, and a super_admin gets no tour and no button (owner, 2026-12-14).
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import {
  assignmentListTourSteps,
  assignmentPageTourSteps,
} from "../assignmentTourSteps";
import { RECORD_FILES_MAX, SUBMISSION_MAX_ATTEMPTS } from "../fileLimits";
import tourStepsRaw from "../useTourSteps.ts?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import listRaw from "../../scenes/(dashboard)/list/assignments/index.tsx?raw";
import pageRaw from "../../scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import infoRaw from "../../scenes/(dashboard)/list/assignments/[id]/AssignmentInfoCard.tsx?raw";
import { flat } from "./sourceText";

const ROLES: Role[] = [
  "regular_teacher",
  "senior_teacher",
  "institution_admin",
  "spectator",
  "student",
  "parent",
];
const text = (steps: { title: string; content: unknown }[]) =>
  steps.map((s) => `${s.title} ${String(s.content)}`).join(" ");
const selectors = (steps: { selector?: string }[]) =>
  steps.map((s) => s.selector).filter((s): s is string => !!s);

describe("the Assignments tours", () => {
  it("are registered and started only by each page's own button", () => {
    expect(flat(tourStepsRaw)).toContain(
      flat("{ tour: 'assignments', steps: assignmentListTourSteps(role) }"),
    );
    expect(flat(tourStepsRaw)).toContain(
      flat("{ tour: 'assignmentPage', steps: assignmentPageTourSteps(role) }"),
    );
    expect(flat(buttonRaw)).toContain(
      flat('| "assignments" | "assignmentPage"'),
    );
    expect(flat(listRaw)).toContain(
      flat(
        '{role !== "super_admin" && !loading && ( <TourButton tour="assignments" /> )}',
      ),
    );
    expect(flat(pageRaw)).toContain(
      flat('{role !== "super_admin" && <TourButton tour="assignmentPage" />}'),
    );
  });

  it("gives a super_admin nothing, and every other role both tours", () => {
    expect(assignmentListTourSteps("super_admin")).toEqual([]);
    expect(assignmentPageTourSteps("super_admin")).toEqual([]);
    expect(assignmentListTourSteps(null)).toEqual([]);
    for (const role of ROLES) {
      expect(assignmentListTourSteps(role).length).toBeGreaterThan(1);
      expect(assignmentPageTourSteps(role).length).toBeGreaterThan(1);
    }
  });

  it("spotlights only elements the pages always draw", () => {
    const sources = flat(listRaw + pageRaw + infoRaw);
    for (const role of ROLES) {
      for (const sel of [
        ...selectors(assignmentListTourSteps(role)),
        ...selectors(assignmentPageTourSteps(role)),
      ]) {
        expect(sel.startsWith("#")).toBe(true);
        expect(sources).toContain(flat(`id="${sel.slice(1)}"`));
      }
    }
    // The work area wraps both the student's lazy section and the parent's, so it is there before either loads.
    expect(flat(pageRaw)).toContain(
      flat('<div id="tour-assignment-work"> <Suspense fallback={null}>'),
    );
  });

  it("keeps the parts that show only sometimes centred", () => {
    const all = ROLES.flatMap((r) => [
      ...assignmentListTourSteps(r),
      ...assignmentPageTourSteps(r),
    ]);
    for (const title of [
      "Filter by subject",
      "Work still to grade",
      "The rubric",
      "Before the term ends",
    ]) {
      const found = all.filter((s) => s.title === title);
      expect(found.length).toBeGreaterThan(0);
      for (const s of found) expect(s.selector).toBeUndefined();
    }
  });

  it("shows each role only its own steps", () => {
    expect(selectors(assignmentListTourSteps("student"))).not.toContain(
      "#tour-assignments-add",
    );
    expect(selectors(assignmentListTourSteps("spectator"))).not.toContain(
      "#tour-assignments-add",
    );
    expect(selectors(assignmentPageTourSteps("student"))).not.toContain(
      "#tour-assignment-roster",
    );
    expect(selectors(assignmentPageTourSteps("parent"))).toContain(
      "#tour-assignment-work",
    );
    expect(text(assignmentPageTourSteps("spectator"))).toContain(
      "can't open, download or grade",
    );
    expect(text(assignmentPageTourSteps("spectator"))).not.toContain(
      "Download all",
    );
  });

  it("states the limits the upload checks", () => {
    const student = text(assignmentPageTourSteps("student"));
    expect(student).toContain(
      `up to ${RECORD_FILES_MAX} files, 5 MB each and 15 MB in all`,
    );
    expect(student).toContain(`up to ${SUBMISSION_MAX_ATTEMPTS} times`);
    expect(text(assignmentPageTourSteps("regular_teacher"))).toContain(
      `${SUBMISSION_MAX_ATTEMPTS} attempts in all`,
    );
  });
});
