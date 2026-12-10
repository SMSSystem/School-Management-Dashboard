import { describe, expect, it } from "vitest";
import {
  indexNonSchoolDays,
  nonSchoolRangeOf,
  nonSchoolRangeOn,
  nonSchoolLabel,
  nonSchoolLabelInline,
  upcomingDaysOff,
  type NonSchoolDayLike,
  type NonSchoolRange,
} from "../nonSchoolDays";
import { addDaysIso, isIsoDateString } from "../isoDate";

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
      kind: "closure",
      observed: false,
    });
    expect(nonSchoolRangeOf(range("2027-03-29", "2027-04-09"))).toEqual({
      start: "2027-03-29",
      end: "2027-04-09",
      reason: "Easter break",
      kind: "closure",
      observed: false,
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
        nonSchoolRangeOn(iso, ranges)?.reason ?? null,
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

describe("nonSchoolRangeOn", () => {
  it("gives the reason of the range that covers the date, or null", () => {
    const ranges = [
      {
        start: "2026-10-19",
        end: "2026-10-19",
        reason: "National Heroes' Day",
      },
    ];
    expect(nonSchoolRangeOn("2026-10-19", ranges)?.reason ?? null).toBe(
      "National Heroes' Day",
    );
    expect(nonSchoolRangeOn("2026-10-20", ranges)?.reason ?? null).toBeNull();
    expect(nonSchoolRangeOn("2026-10-19", [])?.reason ?? null).toBeNull();
  });
});

describe("a badly stored date", () => {
  it("is skipped rather than failing", () => {
    for (const date of [
      "",
      "2026-5-25",
      "2026-13-01",
      "2026-02-30",
      "25/05/2026",
    ]) {
      expect(nonSchoolRangeOf(single(date)), date).toBeNull();
      expect(
        indexNonSchoolDays([single(date), single("2026-05-25")])("2026-05-25")
          ?.reason,
        date,
      ).toBe("National Labour Day (observed)");
    }
    expect(nonSchoolRangeOf(range("2027-03-29", "2027-4-09"))).toBeNull();
  });

  it("answers a very long range by comparison, keeping the first one stored", () => {
    const days = [
      range("2026-01-01", "9999-12-31", "Typo"),
      single("2026-05-25"),
    ];
    const dayOff = indexNonSchoolDays(days);
    expect(dayOff("2026-05-25")?.reason).toBe("Typo");
    expect(dayOff("2500-06-01")?.reason).toBe("Typo");
    expect(dayOff("2025-12-31")).toBeNull();
    const shortFirst = indexNonSchoolDays([
      single("2026-05-25"),
      range("2026-01-01", "2028-12-31", "Long"),
    ]);
    expect(shortFirst("2026-05-25")?.reason).toBe(
      "National Labour Day (observed)",
    );
    expect(shortFirst("2027-01-04")?.reason).toBe("Long");
  });
});

describe("isIsoDateString", () => {
  it("accepts only real dates written as YYYY-MM-DD", () => {
    expect(isIsoDateString("2028-02-29")).toBe(true);
    for (const value of [
      "2027-02-29",
      "2026-13-01",
      "2026-5-25",
      "",
      undefined,
      20260525,
    ]) {
      expect(isIsoDateString(value), String(value)).toBe(false);
    }
  });
});

describe("the shared label and kind (PR C1, spec section 8)", () => {
  it("reads a public holiday, an observed one, and anything else as a closure", () => {
    expect(
      nonSchoolRangeOf(
        single("2027-05-24", {
          source: "public_holiday",
          statutoryDate: "2027-05-23",
        }),
      ),
    ).toMatchObject({ kind: "public", observed: true });
    expect(
      nonSchoolRangeOf(
        single("2027-05-24", { source: "institution_specific" }),
      ),
    ).toMatchObject({ kind: "closure", observed: false });
  });

  it("names the kind, adds (observed) once, and stands alone without a name", () => {
    const r = (over: Partial<NonSchoolRange>): NonSchoolRange => ({
      start: "2027-05-24",
      end: "2027-05-24",
      reason: "National Labour Day",
      kind: "public",
      ...over,
    });
    expect(nonSchoolLabel(r({}))).toBe("Public holiday: National Labour Day");
    expect(nonSchoolLabel(r({ observed: true }))).toBe(
      "Public holiday: National Labour Day (observed)",
    );
    expect(
      nonSchoolLabel(
        r({ observed: true, reason: "National Labour Day (observed)" }),
      ),
    ).toBe("Public holiday: National Labour Day (observed)");
    expect(nonSchoolLabel(r({ kind: "closure", reason: "Sports Day" }))).toBe(
      "School closed: Sports Day",
    );
    expect(nonSchoolLabel(r({ kind: undefined, reason: " " }))).toBe(
      "School closed",
    );
    expect(nonSchoolLabel(r({ reason: "" }))).toBe("Public holiday");
    expect(nonSchoolLabelInline(r({ observed: true }))).toBe(
      "public holiday: National Labour Day (observed)",
    );
    expect(nonSchoolLabelInline(r({ kind: "closure", reason: "" }))).toBe(
      "school closed",
    );
  });

  it("lists the next days off, one under way included, once each, in date order", () => {
    const day = (
      start: string,
      end = start,
      reason = start,
    ): NonSchoolRange => ({
      start,
      end,
      reason,
      kind: "closure",
    });
    const ranges = [
      day("2027-06-01"),
      day("2027-05-20", "2027-05-28", "Break"),
      day("2027-05-01"),
      day("2027-06-01"),
      day("2027-07-01"),
      day("2027-05-24"),
    ];
    expect(
      upcomingDaysOff(ranges, "2027-05-22", 3).map((r) => r.start),
    ).toEqual(["2027-05-20", "2027-05-24", "2027-06-01"]);
    expect(upcomingDaysOff(ranges, "2027-08-01", 3)).toEqual([]);
  });
});
