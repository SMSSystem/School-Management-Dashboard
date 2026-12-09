import { afterEach, describe, expect, it } from "vitest";
import {
  addDaysIso,
  inRangeIso,
  isoFromParts,
  isoOfUtcDate,
  jamaicaNow,
  jamaicaWallClock,
  mondayOfIso,
  todayIso,
  weekdayOfIso,
} from "../isoDate";
import { isoDate } from "../nextClass";

// "Today" is Jamaica's date (UTC−5, no daylight saving) whatever the device's zone, and the arithmetic never moves
// a day (PUBLIC_HOLIDAYS_SPEC.md, D-2 and D-3).

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("todayIso", () => {
  it("is still today at 19:30 and at 23:30 in Jamaica, though UTC has moved on", () => {
    expect(todayIso(new Date("2026-05-25T00:30:00Z"))).toBe("2026-05-24"); // 19:30 Sunday in Jamaica
    expect(todayIso(new Date("2026-05-25T04:30:00Z"))).toBe("2026-05-24"); // 23:30 Sunday in Jamaica
    expect(todayIso(new Date("2026-05-25T05:00:00Z"))).toBe("2026-05-25"); // midnight in Jamaica
  });

  it("does not depend on the device time zone", () => {
    const instant = new Date("2026-12-31T23:30:00Z"); // 18:30 on 31 December in Jamaica
    for (const zone of [
      "Asia/Tokyo",
      "America/Los_Angeles",
      "Europe/London",
      "America/Jamaica",
    ]) {
      process.env.TZ = zone;
      expect(todayIso(instant)).toBe("2026-12-31");
    }
  });

  it("reads Jamaica wall-clock time through the UTC fields", () => {
    expect(jamaicaNow(new Date("2026-05-25T20:00:00Z")).getUTCHours()).toBe(15);
  });
});

describe("date arithmetic", () => {
  it("never shifts a day, east or west of UTC", () => {
    for (const zone of [
      "Asia/Tokyo",
      "Pacific/Kiritimati",
      "America/Los_Angeles",
      "Pacific/Pago_Pago",
    ]) {
      process.env.TZ = zone;
      expect(isoFromParts(2026, 8, 1)).toBe("2026-08-01");
      expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
      expect(addDaysIso("2024-03-01", -1)).toBe("2024-02-29");
      expect(weekdayOfIso("2026-05-23")).toBe(6);
      expect(mondayOfIso("2026-05-24")).toBe("2026-05-18");
    }
  });

  it("finds the Monday of a Monday-to-Sunday week", () => {
    expect(mondayOfIso("2026-05-25")).toBe("2026-05-25");
    expect(mondayOfIso("2026-05-31")).toBe("2026-05-25");
    expect(mondayOfIso("2027-01-01")).toBe("2026-12-28");
  });

  it("includes both ends of a range", () => {
    expect(inRangeIso("2026-05-25", "2026-05-25", "2026-05-29")).toBe(true);
    expect(inRangeIso("2026-05-29", "2026-05-25", "2026-05-29")).toBe(true);
    expect(inRangeIso("2026-05-30", "2026-05-25", "2026-05-29")).toBe(false);
  });
});

describe("jamaicaWallClock", () => {
  it("reads Jamaica's wall clock through the local fields, on any device", () => {
    const instant = new Date("2026-05-25T03:30:00Z"); // 22:30 on Sunday 24 May in Jamaica
    for (const zone of [
      "Asia/Tokyo",
      "America/Los_Angeles",
      "Europe/London",
      "America/Jamaica",
    ]) {
      process.env.TZ = zone;
      const clock = jamaicaWallClock(instant);
      expect(
        [clock.getDay(), clock.getHours(), clock.getMinutes()],
        zone,
      ).toEqual([0, 22, 30]);
      expect(isoDate(clock), zone).toBe(todayIso(instant));
    }
  });
});

describe("isoOfUtcDate", () => {
  it("gives the UTC date of a Date", () => {
    process.env.TZ = "Asia/Tokyo";
    expect(isoOfUtcDate(new Date("2026-10-05T12:00:00Z"))).toBe("2026-10-05");
    expect(isoOfUtcDate(new Date("2026-10-05T23:59:00Z"))).toBe("2026-10-05");
  });
});
