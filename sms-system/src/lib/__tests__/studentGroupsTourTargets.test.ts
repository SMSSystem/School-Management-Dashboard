// The Student Groups tours (GROUP_WORK_SPEC.md section 15, PR W4). A step whose target has gone shows its spotlight in
// the wrong place and nothing else would notice, so every target is pinned to the source that draws it. Set cards,
// warnings and notes show only sometimes and must stay centred; editing steps go only to the roles that edit, and a
// super_admin, who has no Student Groups page, gets no tour and no button.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import {
  groupSetEditorTourSteps,
  studentGroupsTourSteps,
} from "../studentGroupsTourSteps";
import { GROUP_SET_LIMITS } from "../groupSets/types";
import { canEditStudentGroups } from "../roleCapabilities";
import tourStepsRaw from "../useTourSteps.ts?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import listRaw from "../../scenes/(dashboard)/list/student-groups/index.tsx?raw";
import filtersRaw from "../../scenes/(dashboard)/list/student-groups/StudentGroupsFilters.tsx?raw";
import editorRaw from "../../scenes/(dashboard)/list/student-groups/[setId]/index.tsx?raw";
import { flat } from "./sourceText";

const STAFF: Role[] = [
  "regular_teacher",
  "senior_teacher",
  "institution_admin",
];
const ROLES: Role[] = [...STAFF, "spectator"];
const text = (steps: { title: string; content: unknown }[]) =>
  steps.map((s) => `${s.title} ${String(s.content)}`).join(" ");
const selectors = (steps: { selector?: string }[]) =>
  steps.map((s) => s.selector).filter((s): s is string => !!s);

describe("the Student Groups tours", () => {
  it("are registered and started only by each page's own button", () => {
    expect(flat(tourStepsRaw)).toContain(
      flat("{ tour: 'studentGroups', steps: studentGroupsTourSteps(role) }"),
    );
    expect(flat(tourStepsRaw)).toContain(
      flat("{ tour: 'groupSetEditor', steps: groupSetEditorTourSteps(role) }"),
    );
    expect(flat(buttonRaw)).toContain(
      flat('| "studentGroups" | "groupSetEditor"'),
    );
    expect(flat(listRaw)).toContain(
      flat('{role !== "super_admin" && <TourButton tour="studentGroups" />}'),
    );
    expect(flat(editorRaw)).toContain(
      flat('{role !== "super_admin" && <TourButton tour="groupSetEditor" />}'),
    );
  });

  it("gives a super_admin, a student and a parent nothing", () => {
    for (const role of ["super_admin", "student", "parent", null] as const) {
      expect(studentGroupsTourSteps(role)).toEqual([]);
      expect(groupSetEditorTourSteps(role)).toEqual([]);
    }
    for (const role of ROLES) {
      expect(studentGroupsTourSteps(role).length).toBeGreaterThan(1);
      expect(groupSetEditorTourSteps(role).length).toBeGreaterThan(1);
    }
  });

  it("spotlights only elements the pages always draw", () => {
    const sources = flat(listRaw + filtersRaw + editorRaw);
    for (const role of ROLES) {
      for (const sel of [
        ...selectors(studentGroupsTourSteps(role)),
        ...selectors(groupSetEditorTourSteps(role)),
      ]) {
        expect(sel.startsWith("#")).toBe(true);
        expect(sources).toContain(flat(`id="${sel.slice(1)}"`));
      }
    }
    // New set, Save and Add group are drawn for every role that edits, and only those roles get their steps.
    expect(flat(listRaw)).toContain(
      flat('{canEdit && ( <button id="tour-student-groups-new"'),
    );
    expect(flat(editorRaw)).toContain(
      flat('{!readOnly && ( <div id="tour-group-set-save"'),
    );
    expect(flat(editorRaw)).toContain(
      flat('{!readOnly && ( <div id="tour-group-set-tools"'),
    );
    for (const role of STAFF) expect(canEditStudentGroups(role)).toBe(true);
    expect(canEditStudentGroups("spectator")).toBe(false);
  });

  it("keeps the parts that show only sometimes centred", () => {
    const all = ROLES.flatMap((r) => [
      ...studentGroupsTourSteps(r),
      ...groupSetEditorTourSteps(r),
    ]);
    for (const title of [
      "A set",
      "Using a set",
      "Moving students",
      "Warnings",
      "Rebuild group details",
    ]) {
      const found = all.filter((s) => s.title === title);
      expect(found.length).toBeGreaterThan(0);
      for (const s of found) expect(s.selector).toBeUndefined();
    }
  });

  it("shows the spectator no editing steps", () => {
    const list = studentGroupsTourSteps("spectator");
    const editor = groupSetEditorTourSteps("spectator");
    for (const sel of [
      "#tour-student-groups-new",
      "#tour-group-set-save",
      "#tour-group-set-tools",
    ])
      expect([...selectors(list), ...selectors(editor)]).not.toContain(sel);
    expect(text(list)).toContain("you can't change anything");
    // The card shows every role whether the set is reusable or for one assignment.
    expect(text(list)).toContain("reusable or made for one assignment");
    expect(text(editor)).not.toContain("Save groups");
    expect(text(editor)).not.toContain("Make groups");
    expect(text(studentGroupsTourSteps("regular_teacher"))).toContain(
      "Copy to next term",
    );
  });

  it("states the limits the editor checks", () => {
    expect(text(studentGroupsTourSteps("regular_teacher"))).toContain(
      `up to ${GROUP_SET_LIMITS.setName} characters`,
    );
    const editor = text(groupSetEditorTourSteps("senior_teacher"));
    expect(editor).toContain(`up to ${GROUP_SET_LIMITS.groups} groups`);
    expect(editor).toContain(`up to ${GROUP_SET_LIMITS.groupName} characters`);
  });
});
