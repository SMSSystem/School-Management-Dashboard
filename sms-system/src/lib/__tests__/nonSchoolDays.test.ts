import { describe, expect, it } from "vitest";
import {
  indexNonSchoolDays,
  nonSchoolRangeOf,
  nonSchoolReasonOn,
  type NonSchoolDayLike,
} from "../nonSchoolDays";
import { addDaysIso } from "../isoDate";

// The one day-off check (PUBLIC_HOLIDAYS_SPEC.md, sections 6.1 and 12). Turned-off days are skipped everywhere,
// because holidays are turned off rather than deleted (H9, H10).

const single = (
  date: string,
  over: Partial<NonSchoolDayLike> = {},
): NonSchoolDayLike => ({
  type: "single",
  date,
  reason: "National Labour Day (observed)",
  isActive: true,
  ...over,
});
const range = (
  startDate: string,
  endDate: string,
  reason = "Easter break",
): NonSchoolDayLike => ({
  type: "range",
  startDate,
  endDate,
  reason,
  isActive: true,
});

describe("nonSchoolRangeOf", () => {
  it("reads a single day and a range, both ends included", () => {
    expect(nonSchoolRangeOf(single("2026-05-25"))).toEqual({
      start: "2026-05-25",
      end: "2026-05-25",
      reason: "National Labour Day (observed)",
    });
    expect(nonSchoolRangeOf(range("2027-03-29", "2027-04-09"))).toEqual({
      start: "2027-03-29",
      end: "2027-04-09",
      reason: "Easter break",
    });
  });

  it("skips a day that is turned off or has no isActive", () => {
    expect(
      nonSchoolRangeOf(single("2026-05-25", { isActive: false })),
    ).toBeNull();
    expect(
      nonSchoolRangeOf(single("2026-05-25", { isActive: undefined })),
    ).toBeNull();
  });

  it("reads a day with no type as a single day, and skips an incomplete one", () => {
    expect(
      nonSchoolRangeOf(single("2026-05-25", { type: undefined }))?.start,
    ).toBe("2026-05-25");
    expect(nonSchoolRangeOf(single("", {}))).toBeNull();
    expect(
      nonSchoolRangeOf({
        ...range("2027-03-29", "2027-04-09"),
        endDate: undefined,
      }),
    ).toBeNull();
    expect(
      nonSchoolRangeOf({ type: "range", date: "2027-03-29", isActive: true }),
    ).toBeNull();
  });

  it("gives an empty reason when none was stored", () => {
    expect(
      nonSchoolRangeOf(single("2026-05-25", { reason: undefined }))?.reason,
    ).toBe("");
  });
});

describe("indexNonSchoolDays", () => {
  const days = [
    single("2026-05-25"),
    range("2026-05-27", "2026-05-29", "Storm"),
    single("2026-05-28", { reason: "Sports day" }),
    single("2026-05-26", { isActive: false }),
  ];
  const dayOff = indexNonSchoolDays(days);

  it("finds the day off for each date, skipping turned-off days", () => {
    expect(dayOff("2026-05-25")?.reason).toBe("National Labour Day (observed)");
    expect(dayOff("2026-05-26")).toBeNull();
    expect(dayOff("2026-05-27")?.reason).toBe("Storm");
    expect(dayOff("2026-05-30")).toBeNull();
  });

  it("gives the first stored day when two overlap", () => {
    expect(dayOff("2026-05-28")?.reason).toBe("Storm");
  });

  it("agrees with a check of each range, day by day", () => {
    const ranges = days.map(nonSchoolRangeOf).filter((r) => r !== null);
    for (
      let iso = "2026-05-20";
      iso <= "2026-06-02";
      iso = addDaysIso(iso, 1)
    ) {
      expect(dayOff(iso)?.reason ?? null, iso).toBe(
        nonSchoolReasonOn(iso, ranges),
      );
    }
  });

  it("builds one lookup per list", () => {
    expect(indexNonSchoolDays(days)).toBe(dayOff);
    expect(indexNonSchoolDays([...days])).not.toBe(dayOff);
  });

  it("ignores a range whose end is before its start", () => {
    expect(
      indexNonSchoolDays([range("2026-05-29", "2026-05-27")])("2026-05-28"),
    ).toBeNull();
  });
});

describe("nonSchoolReasonOn", () => {
  it("gives the reason of the range that covers the date, or null", () => {
    const ranges = [
      {
        start: "2026-10-19",
        end: "2026-10-19",
        reason: "National Heroes' Day",
      },
    ];
    expect(nonSchoolReasonOn("2026-10-19", ranges)).toBe(
      "National Heroes' Day",
    );
    expect(nonSchoolReasonOn("2026-10-20", ranges)).toBeNull();
    expect(nonSchoolReasonOn("2026-10-19", [])).toBeNull();
  });
});
