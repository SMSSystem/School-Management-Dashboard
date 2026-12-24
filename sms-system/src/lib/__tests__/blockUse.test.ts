// Session changes PR SC-B2 (SESSION_CHANGES_SPEC.md SC27): what can still point to a custom time block, and the lines
// the delete dialog shows for it.
import { describe, expect, it } from "vitest";
import {
  BLOCK_USE_KINDS,
  blockDeleteRefusal,
  blockUseLines,
} from "@/lib/blockUse";

describe("BLOCK_USE_KINDS", () => {
  it("lists 18 kinds, each collection once", () => {
    expect(BLOCK_USE_KINDS).toHaveLength(18);
    const names = BLOCK_USE_KINDS.map((k) => k.collection);
    expect(new Set(names).size).toBe(names.length);
  });

  it("checks the registers and report data by year, the rest by term", () => {
    const byYear = BLOCK_USE_KINDS.filter((k) => k.field === "academicYearId")
      .map((k) => k.collection)
      .sort();
    expect(byYear).toEqual([
      "attendanceSummaries",
      "enrollmentRegistrations",
      "generalAttendance",
      "reportCardComments",
      "studentActivities",
      "studentResponsibilities",
      "subjectAttendance",
    ]);
    expect(
      BLOCK_USE_KINDS.filter((k) => k.field === "termId").map(
        (k) => k.collection,
      ),
    ).toEqual(
      expect.arrayContaining(["classes", "timetable_slots", "assignments"]),
    );
  });
});

describe("blockUseLines", () => {
  it("skips kinds with none, and says one or many", () => {
    expect(
      blockUseLines({
        classes: 2,
        exams: 0,
        subjectAttendance: 1,
        results: 14,
      }),
    ).toEqual(["2 classes", "14 results", "1 subject register"]);
  });

  it("is empty when nothing points to the block", () => {
    expect(blockUseLines({})).toEqual([]);
  });
});

describe("blockDeleteRefusal", () => {
  it("lists what uses the block and says what to do", () => {
    expect(blockDeleteRefusal(["2 classes", "1 subject register"])).toBe(
      "This time block is still in use: 2 classes, 1 subject register. Remove or move these first.",
    );
  });

  it("allows the delete when nothing uses the block", () => {
    expect(blockDeleteRefusal([])).toBeNull();
  });
});
