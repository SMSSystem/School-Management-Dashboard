import { describe, expect, it } from "vitest";
import {
  STUDENT_TEMPORARILY_HIDDEN,
  TEACHER_TEMPORARILY_HIDDEN,
} from "@/lib/sidebarNav";
import { roles } from "../content";

// Who it's for (LANDING_REDESIGN_SPEC.md 7.1, LR44): four roles, each with a sentence and three points, and no point
// that offers a role a page its menu hides. content/roles.ts names each source.

const lines = (id: string) => {
  const role = roles.items.find((r) => r.id === id);
  if (!role) throw new Error(`no role ${id}`);
  return [role.sentence, ...role.points];
};

// The words each hidden menu item would be offered by, keyed by its sidebar id (src/lib/sidebarNav.ts). A new hidden
// item fails the last check of its test until it is added here.
const WORDS: Record<string, RegExp> = {
  "tour-sidebar-nav-report-cards": /report card/i,
  "tour-sidebar-nav-progress-reports": /progress report/i,
  "tour-sidebar-nav-disciplinary-actions": /disciplin|merit|conduct/i,
  "tour-sidebar-nav-teachers": /\bteachers\b|staff list/i,
  "tour-sidebar-nav-parents": /\bparents\b/i,
};

describe("who it's for", () => {
  it("has the four roles in order, each with a sentence and three points", () => {
    expect(roles.items.map((r) => r.tab)).toEqual([
      "Administrators",
      "Teachers",
      "Parents",
      "Students",
    ]);
    expect(new Set(roles.items.map((r) => r.id)).size).toBe(4);
    for (const role of roles.items) {
      expect(role.points).toHaveLength(3);
      for (const line of [role.sentence, ...role.points]) {
        expect(line.length, line).toBeGreaterThanOrEqual(30);
        expect(line.length, line).toBeLessThanOrEqual(120);
        expect(line, line).toMatch(/^[A-Z].*\.$/);
        expect(line, line).not.toMatch(/\d/);
      }
    }
  });

  it("never offers students a page their menu hides", () => {
    for (const id of STUDENT_TEMPORARILY_HIDDEN) {
      expect(WORDS[id], `add words for ${id}`).toBeDefined();
      for (const line of lines("student"))
        expect(line, `${line} (${id})`).not.toMatch(WORDS[id]);
    }
  });

  it("never offers teachers a page their menu hides, nor a head of department's registers", () => {
    for (const id of TEACHER_TEMPORARILY_HIDDEN) {
      expect(WORDS[id], `add words for ${id}`).toBeDefined();
      for (const line of lines("teacher"))
        expect(line, `${line} (${id})`).not.toMatch(WORDS[id]);
    }
    for (const line of lines("teacher"))
      expect(line, line).not.toMatch(
        /general register|summary register|department/i,
      );
  });

  it("says imports cover students and records, never classes, terms or subjects", () => {
    const point = roles.items[0].points.find((p) => /import/i.test(p));
    expect(point).toBeDefined();
    expect(point).not.toMatch(/import (them|it all)\b/i);
    expect(point).not.toMatch(/import[^.]*\b(classes|terms|subjects)\b/i);
  });

  it("uses a different picture for each role", () => {
    expect(new Set(roles.items.map((r) => r.shot)).size).toBe(4);
  });
});
