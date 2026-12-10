// What Refresh public holidays adds and turns off (holidayRefresh.ts; PUBLIC_HOLIDAYS_SPEC.md sections 6.3 and 7.4,
// decisions H9 and H10). The 2026-27 year: Labour Day 2027 is a Sunday, so its day off is Monday 24 May.
import { describe, expect, it } from "vitest";
import { planHolidayRefresh, type StoredDay } from "../holidayRefresh";
import { publicHolidaysBetween } from "../publicHolidays";

const scope = {
  academicYearId: "y1",
  startDate: "2026-09-01",
  endDate: "2027-08-31",
};
const all = publicHolidaysBetween(scope.startDate, scope.endDate);
const legacy = (
  id: string,
  date: string,
  reason: string,
  over: Partial<StoredDay> = {},
): StoredDay => ({
  id,
  type: "single",
  date,
  reason,
  source: "public_holiday",
  isActive: true,
  ...over,
});
const keys = (docs: StoredDay[]) =>
  planHolidayRefresh(scope, docs).add.map((h) => h.key);

describe("Refresh public holidays", () => {
  it("adds every holiday to an empty year", () => {
    expect(planHolidayRefresh(scope, [])).toEqual({ add: all, turnOff: [] });
  });

  it("adds nothing when every holiday has its fixed id", () => {
    const docs = all.map((h) => ({
      id: `ph_y1_${h.statutoryDate.slice(0, 4)}_${h.key}`,
    }));
    expect(planHolidayRefresh(scope, docs)).toEqual({ add: [], turnOff: [] });
  });

  it("treats a holiday the school turned off as present (H9)", () => {
    expect(
      keys([{ id: "ph_y1_2027_labour_day", isActive: false }]),
    ).not.toContain("labour_day");
  });

  it("matches an older doc by date, not name, so the renamed Heroes Day isn't added twice", () => {
    expect(
      keys([legacy("old1", "2026-10-19", "National Heroes Day")]),
    ).not.toContain("heroes_day");
  });

  it("adds the observed Monday and turns off the old Sunday entry (H10)", () => {
    const plan = planHolidayRefresh(scope, [
      legacy("old2", "2027-05-23", "National Labour Day"),
    ]);
    expect(plan.add.map((h) => h.observedDate)).toContain("2027-05-24");
    expect(plan.turnOff).toEqual([
      { id: "old2", date: "2027-05-23", reason: "National Labour Day" },
    ]);
  });

  it("adds the Monday but turns nothing off when the old Sunday entry is already off", () => {
    const plan = planHolidayRefresh(scope, [
      legacy("old2", "2027-05-23", "National Labour Day", { isActive: false }),
    ]);
    expect(plan.add.map((h) => h.key)).toContain("labour_day");
    expect(plan.turnOff).toEqual([]);
  });

  it("leaves a weekend entry an admin edited, and adds nothing for it", () => {
    const plan = planHolidayRefresh(scope, [
      legacy("old2", "2027-05-23", "Labour Day", { editedByAdmin: true }),
    ]);
    expect(plan.add.map((h) => h.key)).not.toContain("labour_day");
    expect(plan.turnOff).toEqual([]);
  });

  it("ignores school closures and ranges on a holiday's date", () => {
    const closure = legacy("c1", "2026-10-19", "Staff day", {
      source: "institution_specific",
    });
    const range: StoredDay = {
      id: "r1",
      type: "range",
      source: "public_holiday",
      isActive: true,
    };
    expect(keys([closure, range])).toContain("heroes_day");
  });
});
