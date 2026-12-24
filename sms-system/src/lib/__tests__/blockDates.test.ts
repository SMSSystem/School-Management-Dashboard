import { describe, expect, it } from "vitest";
import {
  addsDays,
  blockDatesAuditDetail,
  blockDatesRefusals,
  datesDiffer,
  daysOffOutside,
  holidaysToReview,
  removedRanges,
  shortRange,
  termFormRefusal,
} from "../blockDates";
import type { WizardHoliday } from "../academicCalendarLogic";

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

describe("holidaysToReview", () => {
  const covered = { startDate: "2026-10-05", endDate: "2026-12-18" };
  const row = (over: Partial<WizardHoliday>): WizardHoliday =>
    ({
      id: 1,
      name: "Christmas Day",
      isoDate: "2026-12-25",
      key: "christmas",
      rule: { statutoryDate: "2026-12-25", observedDate: "2026-12-25" },
      confirmed: true,
      interacted: false,
      ...over,
    }) as WizardHoliday;

  it("lists a rule holiday of the added days that isn't stored", () => {
    expect(holidaysToReview([row({})], covered, [], "y1")).toHaveLength(1);
  });

  it("leaves out the old range's holidays and a stored date", () => {
    const inside = row({ isoDate: "2026-10-19", key: "heroes_day" });
    const stored = [{ id: "d1", date: "2026-12-25" }];
    expect(holidaysToReview([inside, row({})], covered, stored, "y1")).toEqual(
      [],
    );
  });

  it("leaves out a rule holiday whose stored doc an admin moved to another date", () => {
    // Its fixed id is taken, so writing the rule's date would undo the admin's edit.
    const stored = [{ id: "ph_y1_2026_christmas", date: "2026-12-28" }];
    expect(holidaysToReview([row({})], covered, stored, "y1")).toEqual([]);
  });

  it("keeps a holiday the admin adds in the list, whatever its date", () => {
    const gazette = row({
      key: undefined,
      rule: undefined,
      isoDate: "2026-11-02",
    });
    expect(holidaysToReview([gazette], covered, [], "y1")).toEqual([gazette]);
  });
});

describe("termFormRefusal", () => {
  const year = { startDate: "2026-10-05", endDate: "2026-12-14" };

  it("sends dates that add days to the year to Edit dates", () => {
    expect(
      termFormRefusal(year, { startDate: "2026-10-05", endDate: "2026-12-18" }),
    ).toMatch(/Use Edit dates on the Academic Calendar/);
  });

  it("lets a rename or shorter dates save", () => {
    expect(termFormRefusal(year, year)).toBeNull();
    expect(
      termFormRefusal(year, { startDate: "2026-10-12", endDate: "2026-12-11" }),
    ).toBeNull();
  });
});
