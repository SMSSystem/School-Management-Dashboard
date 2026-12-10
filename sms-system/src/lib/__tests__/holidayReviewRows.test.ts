// The holiday review list's row changes and how a Gazette day is written back (PUBLIC_HOLIDAYS_SPEC.md 7.1, 7.3;
// PR B2a): ticking marks a row reviewed, a date set by hand drops the statutory line, an added Gazette day is kept in
// date order, and a day read back from a draft keeps its doc id and range.
import { describe, expect, it } from "vitest";
import {
  addHolidayRow,
  regenerateHolidayRows,
  setHolidayRowDate,
  toggleHolidayRow,
  validateAddedHoliday,
  validateHolidaysReviewed,
  type WizardHoliday,
} from "../academicCalendarLogic";
import { wizardHolidayDoc } from "../publicHolidayDocs";

const row = (over: Partial<WizardHoliday>): WizardHoliday => ({
  id: 0,
  name: "Holiday",
  isoDate: "2027-01-01",
  interacted: false,
  confirmed: true,
  ...over,
});

describe("row changes", () => {
  it("ticking or unticking marks the row reviewed", () => {
    const [h] = toggleHolidayRow([row({})], 0);
    expect(h).toMatchObject({ confirmed: false, interacted: true });
  });

  it("a date set by hand drops the statutory date and leaves the review alone", () => {
    const [h] = setHolidayRowDate(
      [row({ statutoryDate: "2027-05-23" })],
      0,
      "2027-05-25",
    );
    expect(h).toMatchObject({ isoDate: "2027-05-25", interacted: false });
    expect(h.statutoryDate).toBeUndefined();
  });

  it("an added Gazette day is ticked, reviewed, gets a new id and sits in date order", () => {
    const rows = addHolidayRow(
      [
        row({ id: 0, isoDate: "2027-01-01" }),
        row({ id: 4, isoDate: "2027-05-24" }),
      ],
      "  Day of Mourning ",
      "2027-03-02",
    );
    expect(rows.map((h) => h.isoDate)).toEqual([
      "2027-01-01",
      "2027-03-02",
      "2027-05-24",
    ]);
    expect(rows[1]).toMatchObject({
      id: 5,
      name: "Day of Mourning",
      interacted: true,
      confirmed: true,
    });
    expect(rows[1].key).toBeUndefined();
    expect(validateHolidaysReviewed(rows.slice(1, 2))).toBeNull();
  });
});

describe("validateAddedHoliday", () => {
  const check = (name: string, date: string) =>
    validateAddedHoliday(name, date, "2026-09-01", "2027-08-31");
  it("needs a name of 1 to 100 characters and a date inside the year or block", () => {
    expect(check("Day of Mourning", "2027-03-02")).toBeNull();
    expect(check("   ", "2027-03-02")).toMatch(/name/);
    expect(check("x".repeat(101), "2027-03-02")).toMatch(/100/);
    expect(check("Day of Mourning", "")).toMatch(/date/);
    expect(check("Day of Mourning", "2027-09-01")).toMatch(/inside/);
  });
});

describe("a Gazette day written back (wizardHolidayDoc)", () => {
  it("keeps the doc id it was read from, and stays a range when stored as one", () => {
    const plan = wizardHolidayDoc(
      "y9",
      row({
        docId: "gazette1",
        isoDate: "2027-03-01",
        endDate: "2027-03-03",
        edited: true,
      }),
    );
    expect(plan.id).toBe("gazette1");
    expect(plan.fields).toEqual({
      type: "range",
      startDate: "2027-03-01",
      endDate: "2027-03-03",
      reason: "Holiday",
      source: "public_holiday",
      isActive: true,
      editedByAdmin: true,
    });
  });

  it("gets an automatic id when it was never stored", () => {
    expect(wizardHolidayDoc("y9", row({})).id).toBeNull();
  });
});

describe("regenerateHolidayRows (new dates)", () => {
  it("lists the rules' holidays fresh and keeps Gazette days still inside the dates, as they were", () => {
    const prev = [
      row({
        id: 0,
        isoDate: "2027-01-01",
        key: "new_year",
        rule: { statutoryDate: "2027-01-01", observedDate: "2027-01-01" },
        interacted: true,
        confirmed: false,
      }),
      row({
        id: 1,
        name: "Day of Mourning",
        isoDate: "2027-03-02",
        docId: "gazette1",
        interacted: true,
        confirmed: false,
      }),
      row({
        id: 2,
        name: "Gazette range",
        isoDate: "2027-07-30",
        endDate: "2027-08-02",
        interacted: true,
      }),
      row({ id: 3, name: "Too late", isoDate: "2027-09-10", interacted: true }),
    ];
    const rows = regenerateHolidayRows(prev, "2027-01-01", "2027-07-31");
    const ruleRows = rows.filter((h) => h.rule);
    expect(ruleRows.length).toBeGreaterThan(0);
    expect(ruleRows.every((h) => !h.interacted && h.confirmed)).toBe(true);
    expect(rows.filter((h) => !h.rule)).toEqual([
      expect.objectContaining({
        name: "Day of Mourning",
        docId: "gazette1",
        confirmed: false,
        interacted: true,
      }),
    ]);
    expect(rows.map((h) => h.id)).toEqual(rows.map((_, i) => i));
    expect(rows.map((h) => h.isoDate)).toEqual(
      [...rows.map((h) => h.isoDate)].sort(),
    );
  });
});

describe("a stored day whose id doesn't name its rule", () => {
  it("is written back with its holidayKey, which the rules never let an update drop", () => {
    const plan = wizardHolidayDoc(
      "y9",
      row({ docId: "odd-id", storedKey: "labour_day" }),
    );
    expect(plan.id).toBe("odd-id");
    expect(plan.fields).toMatchObject({
      holidayKey: "labour_day",
      type: "single",
    });
  });
});
