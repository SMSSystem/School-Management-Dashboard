// The Assignments tours (SUBMISSION_FILES_SPEC.md PR F2). A step whose target has gone shows its spotlight in the
// wrong place and nothing else would notice, so every target is pinned to the source that draws it. Parts that show
// only sometimes (the subject filter, the "Has ungraded work" box, the rubric, the student's lazy upload area) must
// stay centred, and a super_admin gets no tour and no button (owner, 2026-12-14).
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import {
  assignmentListTourSteps,
  assignmentPageTourSteps,
  groupAssignmentPageTourSteps,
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
    // A group assignment's page starts its own tour (GROUP_WORK_SPEC.md section 15, PR W4).
    expect(flat(tourStepsRaw)).toContain(
      flat(
        "{ tour: 'groupAssignmentPage', steps: groupAssignmentPageTourSteps(role) }",
      ),
    );
    expect(flat(buttonRaw)).toContain(flat('| "groupAssignmentPage"'));
    expect(flat(pageRaw)).toContain(
      flat(
        '{role !== "super_admin" && ( <TourButton tour={assignment.groupWork ? "groupAssignmentPage" : "assignmentPage"} /> )}',
      ),
    );
  });

  it("gives a super_admin nothing, and every other role both tours", () => {
    expect(assignmentListTourSteps("super_admin")).toEqual([]);
    expect(assignmentPageTourSteps("super_admin")).toEqual([]);
    expect(groupAssignmentPageTourSteps("super_admin")).toEqual([]);
    expect(assignmentListTourSteps(null)).toEqual([]);
    for (const role of ROLES) {
      expect(assignmentListTourSteps(role).length).toBeGreaterThan(1);
      expect(assignmentPageTourSteps(role).length).toBeGreaterThan(1);
      expect(groupAssignmentPageTourSteps(role).length).toBeGreaterThan(1);
    }
  });

  it("spotlights only elements the pages always draw", () => {
    const sources = flat(listRaw + pageRaw + infoRaw);
    for (const role of ROLES) {
      for (const sel of [
        ...selectors(assignmentListTourSteps(role)),
        ...selectors(assignmentPageTourSteps(role)),
        ...selectors(groupAssignmentPageTourSteps(role)),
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
      ...groupAssignmentPageTourSteps(r),
    ]);
    for (const title of [
      "Filter by subject",
      "Work still to grade",
      "The rubric",
      "Before the term ends",
      "Group assignments",
      "Grading a group",
      "Handing in for your group",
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

  it("explains group work to each role on a group assignment", () => {
    // The form's step goes to the roles that set assignments, right after the + button.
    for (const role of ["regular_teacher", "institution_admin"] as const) {
      const titles = assignmentListTourSteps(role).map((s) => s.title);
      expect(titles.indexOf("Group assignments")).toBe(
        titles.indexOf("Set an assignment") + 1,
      );
    }
    for (const role of ["spectator", "student", "parent"] as const)
      expect(text(assignmentListTourSteps(role))).not.toContain(
        "Group assignment",
      );
    // Ordinary assignments keep their tour; the group one swaps only the parts about groups.
    expect(text(assignmentPageTourSteps("regular_teacher"))).not.toContain(
      "group",
    );
    const teacher = text(groupAssignmentPageTourSteps("senior_teacher"));
    expect(teacher).toContain("Shared");
    expect(teacher).toContain("Individual");
    expect(teacher).toContain("Return for resubmission");
    expect(teacher).toContain("Students in no group");
    const spectator = text(groupAssignmentPageTourSteps("spectator"));
    expect(spectator).toContain("can't open, download or grade");
    expect(spectator).not.toContain("Grade opens");
    expect(selectors(groupAssignmentPageTourSteps("student"))).toEqual([
      "#tour-assignment-info",
      "#tour-assignment-work",
    ]);
    expect(text(groupAssignmentPageTourSteps("student"))).toContain(
      `up to ${SUBMISSION_MAX_ATTEMPTS} times`,
    );
    // Parents see the group's name and size, never its members' names (GW14), and who handed it in as GW23 says.
    const parent = text(groupAssignmentPageTourSteps("parent"));
    expect(parent).toContain("how many members it has");
    expect(parent).toContain("Submitted by your child, or by a group member");
    expect(parent).not.toContain("members' names");
    // A child in no group, or who joined after it handed in, sees their own work (parentChildView gives "own").
    expect(parent).toContain("isn't in a group");
  });
});
