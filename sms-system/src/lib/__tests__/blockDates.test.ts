import { describe, expect, it } from "vitest";
import {
  addsDays,
  blockDatesAuditDetail,
  blockDatesRefusals,
  datesDiffer,
  daysOffOutside,
  removedRanges,
  shortRange,
} from "../blockDates";

const OLD = { startDate: "2026-10-05", endDate: "2026-12-18" };

describe("removedRanges", () => {
  it("is empty when the dates only grow or stay", () => {
    expect(removedRanges(OLD, OLD)).toEqual([]);
    expect(
      removedRanges(OLD, { startDate: "2026-09-28", endDate: "2027-01-08" }),
    ).toEqual([]);
  });

  it("lists the days taken from the start and from the end", () => {
    expect(
      removedRanges(OLD, { startDate: "2026-10-12", endDate: "2026-12-11" }),
    ).toEqual([
      { startDate: "2026-10-05", endDate: "2026-10-11" },
      { startDate: "2026-12-12", endDate: "2026-12-18" },
    ]);
  });

  it("takes the whole old range when the new one lies after it", () => {
    expect(
      removedRanges(OLD, { startDate: "2027-01-04", endDate: "2027-03-26" }),
    ).toEqual([{ startDate: "2026-10-05", endDate: "2026-12-18" }]);
  });
});

describe("addsDays", () => {
  it("is true when either end grows", () => {
    expect(
      addsDays(OLD, { startDate: "2026-10-01", endDate: "2026-12-18" }),
    ).toBe(true);
    expect(
      addsDays(OLD, { startDate: "2026-10-05", endDate: "2026-12-19" }),
    ).toBe(true);
    expect(
      addsDays(OLD, { startDate: "2026-10-12", endDate: "2026-12-11" }),
    ).toBe(false);
  });
});

describe("datesDiffer", () => {
  it("compares the year doc's dates with the term doc's", () => {
    expect(datesDiffer({ year: OLD, term: OLD })).toBe(false);
    expect(
      datesDiffer({ year: { ...OLD, endDate: "2026-12-14" }, term: OLD }),
    ).toBe(true);
  });
});

describe("daysOffOutside", () => {
  const day = (id: string, date: string, holidayKey?: string) =>
    ({
      id,
      type: "single" as const,
      date,
      reason: id,
      ...(holidayKey ? { holidayKey } : {}),
    }) as never;
  const range = (id: string, startDate: string, endDate: string) =>
    ({ id, type: "range" as const, startDate, endDate, reason: id }) as never;

  it("offers the admin's days outside for deletion and keeps the rule holidays", () => {
    const days = [
      day("inside", "2026-10-20"),
      day("closure", "2026-12-16"),
      day("christmas", "2026-12-25", "christmas"),
      range("overlap", "2026-12-09", "2026-12-15"),
    ];
    const out = daysOffOutside(days, {
      startDate: "2026-10-05",
      endDate: "2026-12-11",
    });
    expect(out.deletable.map((d: { id: string }) => d.id)).toEqual(["closure"]);
    expect(out.kept.map((d: { id: string }) => d.id)).toEqual(["christmas"]);
  });
});

describe("blockDatesRefusals", () => {
  const next = { startDate: "2026-10-05", endDate: "2026-12-11" };

  it("is empty with nothing outside", () => {
    expect(blockDatesRefusals({ registersOutside: [], next })).toEqual([]);
  });

  it("names each register outside by class and subject", () => {
    expect(
      blockDatesRefusals({
        registersOutside: [
          { className: "Class A", date: "2026-12-14" },
          {
            className: "Class A",
            subjectName: "Subject B",
            date: "2026-12-16",
          },
        ],
        next,
      }),
    ).toEqual([
      "Class A has a saved register on 14 Dec 2026, outside the new dates.",
      "Subject B with Class A has a saved register on 16 Dec 2026, outside the new dates.",
    ]);
  });

  it("refuses session changes the new dates would strand (from SC-C)", () => {
    const lines = blockDatesRefusals({
      registersOutside: [],
      next,
      sessionChanges: [
        { kind: "postponed", originalDate: "2026-12-14", newDate: null },
        { kind: "added", newDate: "2027-04-12" },
        { kind: "added", newDate: "2027-01-08" },
      ],
    });
    expect(lines).toEqual([
      "A session change on 14 Dec 2026 would fall outside the new dates.",
      "A session moved to 12 Apr 2027 would fall outside the new dates.",
    ]);
  });
});

describe("audit detail", () => {
  it("shows both ranges, with the year once when it doesn't change", () => {
    expect(shortRange(OLD)).toBe("5 Oct–18 Dec 2026");
    expect(shortRange({ startDate: "2026-10-05", endDate: "2027-01-08" })).toBe(
      "5 Oct 2026–8 Jan 2027",
    );
    expect(
      blockDatesAuditDetail("Block A", { ...OLD, endDate: "2026-12-14" }, OLD),
    ).toBe("Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026");
  });

  it("is cut to the Audit Log's limit", () => {
    expect(blockDatesAuditDetail("x".repeat(400), OLD, OLD)).toHaveLength(300);
  });
});
