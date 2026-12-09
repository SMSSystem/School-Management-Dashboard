import { describe, expect, it } from "vitest";
import {
  boxingDayOnSunday,
  easterSunday,
  publicHolidaysBetween,
  publicHolidaysFor,
  type HolidayKey,
} from "../publicHolidays";

// The expected dates are PUBLIC_HOLIDAYS_SPEC.md section 4.2, cell for cell (observed dates).
const TABLE: Record<number, Record<HolidayKey, string>> = {
  2026: {
    new_year: "2026-01-01",
    ash_wednesday: "2026-02-18",
    good_friday: "2026-04-03",
    easter_monday: "2026-04-06",
    labour_day: "2026-05-25",
    emancipation_day: "2026-08-01",
    independence_day: "2026-08-06",
    heroes_day: "2026-10-19",
    christmas: "2026-12-25",
    boxing_day: "2026-12-26",
  },
  2027: {
    new_year: "2027-01-01",
    ash_wednesday: "2027-02-10",
    good_friday: "2027-03-26",
    easter_monday: "2027-03-29",
    labour_day: "2027-05-24",
    emancipation_day: "2027-08-02",
    independence_day: "2027-08-06",
    heroes_day: "2027-10-18",
    christmas: "2027-12-25",
    boxing_day: "2027-12-26",
  },
  2028: {
    new_year: "2028-01-01",
    ash_wednesday: "2028-03-01",
    good_friday: "2028-04-14",
    easter_monday: "2028-04-17",
    labour_day: "2028-05-23",
    emancipation_day: "2028-08-01",
    independence_day: "2028-08-07",
    heroes_day: "2028-10-16",
    christmas: "2028-12-25",
    boxing_day: "2028-12-26",
  },
  2029: {
    new_year: "2029-01-01",
    ash_wednesday: "2029-02-14",
    good_friday: "2029-03-30",
    easter_monday: "2029-04-02",
    labour_day: "2029-05-23",
    emancipation_day: "2029-08-01",
    independence_day: "2029-08-06",
    heroes_day: "2029-10-15",
    christmas: "2029-12-25",
    boxing_day: "2029-12-26",
  },
  2030: {
    new_year: "2030-01-01",
    ash_wednesday: "2030-03-06",
    good_friday: "2030-04-19",
    easter_monday: "2030-04-22",
    labour_day: "2030-05-23",
    emancipation_day: "2030-08-01",
    independence_day: "2030-08-06",
    heroes_day: "2030-10-21",
    christmas: "2030-12-25",
    boxing_day: "2030-12-26",
  },
  2031: {
    new_year: "2031-01-01",
    ash_wednesday: "2031-02-26",
    good_friday: "2031-04-11",
    easter_monday: "2031-04-14",
    labour_day: "2031-05-23",
    emancipation_day: "2031-08-01",
    independence_day: "2031-08-06",
    heroes_day: "2031-10-20",
    christmas: "2031-12-25",
    boxing_day: "2031-12-26",
  },
  2032: {
    new_year: "2032-01-01",
    ash_wednesday: "2032-02-11",
    good_friday: "2032-03-26",
    easter_monday: "2032-03-29",
    labour_day: "2032-05-24",
    emancipation_day: "2032-08-02",
    independence_day: "2032-08-06",
    heroes_day: "2032-10-18",
    christmas: "2032-12-25",
    boxing_day: "2032-12-26",
  },
  2033: {
    new_year: "2033-01-01",
    ash_wednesday: "2033-03-02",
    good_friday: "2033-04-15",
    easter_monday: "2033-04-18",
    labour_day: "2033-05-23",
    emancipation_day: "2033-08-01",
    independence_day: "2033-08-06",
    heroes_day: "2033-10-17",
    christmas: "2033-12-26",
    boxing_day: "2033-12-27",
  },
  2034: {
    new_year: "2034-01-02",
    ash_wednesday: "2034-02-22",
    good_friday: "2034-04-07",
    easter_monday: "2034-04-10",
    labour_day: "2034-05-23",
    emancipation_day: "2034-08-01",
    independence_day: "2034-08-07",
    heroes_day: "2034-10-16",
    christmas: "2034-12-25",
    boxing_day: "2034-12-26",
  },
};

// The cells the spec puts in bold: [year, key, statutory date].
const MOVED: [number, HolidayKey, string][] = [
  [2026, "labour_day", "2026-05-23"],
  [2027, "labour_day", "2027-05-23"],
  [2027, "emancipation_day", "2027-08-01"],
  [2028, "independence_day", "2028-08-06"],
  [2032, "labour_day", "2032-05-23"],
  [2032, "emancipation_day", "2032-08-01"],
  [2033, "christmas", "2033-12-25"],
  [2033, "boxing_day", "2033-12-26"],
  [2034, "new_year", "2034-01-01"],
  [2034, "independence_day", "2034-08-06"],
];

describe("publicHolidaysFor", () => {
  for (const [year, row] of Object.entries(TABLE)) {
    it(`gives the section 4.2 observed dates for ${year}`, () => {
      const got = Object.fromEntries(
        publicHolidaysFor(Number(year)).map((h) => [h.key, h.observedDate]),
      );
      expect(got).toEqual(row);
    });
  }

  it('marks exactly the moved holidays, with their statutory dates and "(observed)" names', () => {
    const moved = Object.keys(TABLE).flatMap((year) =>
      publicHolidaysFor(Number(year))
        .filter((h) => h.moved)
        .map((h) => [Number(year), h.key, h.statutoryDate]),
    );
    expect(moved).toEqual(MOVED);
    for (const h of publicHolidaysFor(2027)) {
      expect(h.name.endsWith(" (observed)")).toBe(h.moved);
      if (!h.moved) expect(h.statutoryDate).toBe(h.observedDate);
    }
  });

  it("keeps Saturday holidays other than Labour Day on the Saturday", () => {
    const y2026 = publicHolidaysFor(2026);
    expect(y2026.find((h) => h.key === "emancipation_day")).toMatchObject({
      observedDate: "2026-08-01",
      moved: false,
    });
    expect(y2026.find((h) => h.key === "boxing_day")).toMatchObject({
      observedDate: "2026-12-26",
      moved: false,
    });
    expect(publicHolidaysFor(2028)[0]).toMatchObject({
      key: "new_year",
      observedDate: "2028-01-01",
      moved: false,
    });
  });

  it("uses the names in the Act", () => {
    expect(publicHolidaysFor(2026).map((h) => h.name)).toEqual([
      "New Year's Day",
      "Ash Wednesday",
      "Good Friday",
      "Easter Monday",
      "National Labour Day (observed)",
      "Emancipation Day",
      "Independence Day",
      "National Heroes' Day",
      "Christmas Day",
      "Boxing Day",
    ]);
  });

  it("lists the holidays in date order", () => {
    for (const year of [2026, 2033, 2034]) {
      const dates = publicHolidaysFor(year).map((h) => h.observedDate);
      expect(dates).toEqual([...dates].sort());
    }
  });
});

describe("easterSunday", () => {
  it("gives known Easter dates", () => {
    expect(easterSunday(2000)).toBe("2000-04-23");
    expect(easterSunday(2019)).toBe("2019-04-21");
    expect(easterSunday(2024)).toBe("2024-03-31");
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2038)).toBe("2038-04-25");
    expect(easterSunday(2285)).toBe("2285-03-22");
  });

  it("puts Ash Wednesday between 4 February and 10 March, on a Wednesday, from 1900 to 2100", () => {
    for (let year = 1900; year <= 2100; year++) {
      const ash = publicHolidaysFor(year).find(
        (h) => h.key === "ash_wednesday",
      )!.observedDate;
      expect(ash.slice(5) >= "02-04" && ash.slice(5) <= "03-10").toBe(true);
      expect(new Date(`${ash}T12:00:00Z`).getUTCDay()).toBe(3);
    }
  });
});

describe("publicHolidaysBetween", () => {
  it("gives the holidays of a September-to-July school year across two calendar years, in order", () => {
    const got = publicHolidaysBetween("2026-09-01", "2027-07-31");
    expect(got.map((h) => `${h.observedDate} ${h.key}`)).toEqual([
      "2026-10-19 heroes_day",
      "2026-12-25 christmas",
      "2026-12-26 boxing_day",
      "2027-01-01 new_year",
      "2027-02-10 ash_wednesday",
      "2027-03-26 good_friday",
      "2027-03-29 easter_monday",
      "2027-05-24 labour_day",
    ]);
  });

  it("includes both ends and goes by the observed date", () => {
    expect(
      publicHolidaysBetween("2026-05-25", "2026-05-25").map((h) => h.key),
    ).toEqual(["labour_day"]);
    expect(publicHolidaysBetween("2026-05-23", "2026-05-24")).toEqual([]);
  });
});

describe("boxingDayOnSunday", () => {
  it("is true only in years when Christmas is a Saturday", () => {
    expect([2021, 2026, 2027, 2032, 2033].map(boxingDayOnSunday)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
  });
});
