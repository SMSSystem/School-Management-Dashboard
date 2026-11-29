import { describe, expect, it } from "vitest";
import {
  NO_FILTERS,
  chosenTab,
  nextTabIndex,
  parsePlanFilters,
  tabsFor,
} from "../../scenes/(dashboard)/lesson-plans/lessonPlansView";

// The Lesson Plans list's tabs and its remembered filters (LESSON_PLANS_FEATURE_SPEC.md section 11.2).

describe("the list's tabs", () => {
  it("gives each role its own tabs, opening on the first", () => {
    expect(tabsFor("senior_teacher")).toEqual(["mine", "review", "department"]);
    expect(tabsFor("institution_admin")).toEqual(["mine", "review", "all"]);
    expect(tabsFor("spectator")).toEqual(["all"]);
    expect(tabsFor("student")).toEqual([]);
    expect(chosenTab("department", "regular_teacher")).toBe("mine");
    expect(chosenTab("all", "institution_admin")).toBe("all");
  });

  it("moves between tabs with the arrow keys, Home and End, wrapping around", () => {
    expect(nextTabIndex("ArrowRight", 0, 2)).toBe(1);
    expect(nextTabIndex("ArrowRight", 1, 2)).toBe(0);
    expect(nextTabIndex("ArrowLeft", 0, 2)).toBe(1);
    expect(nextTabIndex("Home", 1, 2)).toBe(0);
    expect(nextTabIndex("End", 0, 2)).toBe(1);
    expect(nextTabIndex("Enter", 0, 2)).toBeNull();
  });
});

describe("the remembered filters", () => {
  it("reads back what was kept", () => {
    const kept = { ...NO_FILTERS, search: "fractions", status: "returned" };
    expect(parsePlanFilters(JSON.stringify(kept))).toEqual(kept);
  });

  it("drops what isn't a real filter, and survives junk", () => {
    expect(
      parsePlanFilters(
        JSON.stringify({ status: "deleted", week: 3, termId: "t1", extra: 1 }),
      ),
    ).toEqual({ ...NO_FILTERS, termId: "t1" });
    expect(parsePlanFilters("")).toEqual(NO_FILTERS);
    expect(parsePlanFilters("not json")).toEqual(NO_FILTERS);
    expect(parsePlanFilters("null")).toEqual(NO_FILTERS);
  });
});
