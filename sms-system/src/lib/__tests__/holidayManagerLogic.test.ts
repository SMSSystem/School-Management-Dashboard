// The holiday manager's list order, filter, tags, Christmas hint and Refresh report (PUBLIC_HOLIDAYS_SPEC.md 7.4).
import { describe, expect, it } from "vitest";
import {
  boxingDayHintYears,
  easterLine,
  formatHolidayDate,
  holidayListRows,
  holidayTag,
  refreshReport,
} from "../holidayManagerLogic";
import { publicHolidaysFor } from "../publicHolidays";

const days = [
  {
    id: "c",
    type: "range" as const,
    startDate: "2026-12-21",
    endDate: "2027-01-04",
    source: "institution_specific" as const,
  },
  {
    id: "b",
    type: "single" as const,
    date: "2026-10-19",
    source: "public_holiday" as const,
  },
  {
    id: "a",
    type: "single" as const,
    date: "2026-09-10",
    source: "institution_specific" as const,
  },
];

describe("the holiday list", () => {
  it("is one list sorted by date, ranges by their first day", () => {
    expect(holidayListRows(days, "all").map((d) => d.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("filters public holidays and school closures", () => {
    expect(holidayListRows(days, "public").map((d) => d.id)).toEqual(["b"]);
    expect(holidayListRows(days, "closures").map((d) => d.id)).toEqual([
      "a",
      "c",
    ]);
  });

  it("tags an edited holiday Edited, a moved one Observed, and others nothing", () => {
    expect(
      holidayTag({
        ...days[1],
        statutoryDate: "2026-10-18",
        editedByAdmin: true,
      }),
    ).toBe("Edited");
    expect(holidayTag({ ...days[1], statutoryDate: "2027-05-23" })).toBe(
      "Observed",
    );
    expect(holidayTag(days[1])).toBeNull();
  });

  it("shows the day of the week", () => {
    expect(formatHolidayDate("2027-05-24")).toBe("Mon 24 May 2027");
  });
});

describe("the Christmas-on-Saturday hint", () => {
  it("shows for a year whose 26 December is a Sunday, inside the scope", () => {
    expect(boxingDayHintYears("2027-09-01", "2028-08-31")).toEqual([2027]);
    expect(boxingDayHintYears("2026-09-01", "2027-08-31")).toEqual([]);
    expect(boxingDayHintYears("2027-01-01", "2027-12-25")).toEqual([]);
  });
});

describe("the Refresh report", () => {
  it("says nothing was added", () => {
    expect(refreshReport({ add: [], turnOff: [] })).toMatch(/^Nothing to add/);
  });

  it("names what was added and turned off", () => {
    const labour = publicHolidaysFor(2027).find((h) => h.key === "labour_day")!;
    expect(
      refreshReport({
        add: [labour],
        turnOff: [
          { id: "x", date: "2027-05-23", reason: "National Labour Day" },
        ],
      }),
    ).toBe(
      "Added 1 holiday: National Labour Day (observed), Mon 24 May 2027. " +
        "Turned off 1 old weekend entry: National Labour Day, Sun 23 May 2027.",
    );
  });
});

describe("the draft year's Easter line", () => {
  it("names that year's Easter dates, which move every year", () => {
    expect(easterLine("2026-09-01", "2027-08-31")).toBe(
      "Easter 2027: Ash Wednesday Wed 10 Feb, Good Friday Fri 26 Mar, Easter Monday Mon 29 Mar.",
    );
    expect(easterLine("2026-09-01", "2026-12-31")).toBeNull();
  });
});
