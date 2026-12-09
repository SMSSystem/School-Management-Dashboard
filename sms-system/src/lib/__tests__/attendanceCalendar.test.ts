import { describe, expect, it } from "vitest";
import type { Timestamp } from "firebase/firestore";
import type { NonSchoolDayDocument } from "@/lib/firebase";
import {
  countExpectedSessions,
  isFortnightlySessionDay,
  isSchoolDay,
} from "../attendanceCalendar";

// The school-day rule every attendance percentage and report card counts with. Pinned before the range check moves
// to one shared module (PUBLIC_HOLIDAYS_SPEC.md, PR A2), so the move can't change a count unnoticed.

const MON_FRI = [1, 2, 3, 4, 5];

function day(over: Partial<NonSchoolDayDocument>): NonSchoolDayDocument {
  return {
    institutionId: "i1",
    academicYearId: "y1",
    type: "single",
    reason: "National Labour Day (observed)",
    source: "public_holiday",
    isActive: true,
    createdAt: {} as Timestamp,
    ...over,
  };
}

const labourDay = day({ date: "2026-05-25" });

describe("isSchoolDay", () => {
  it("is false on a weekend and on an active non-school day, true otherwise", () => {
    expect(isSchoolDay("2026-05-23", MON_FRI, [])).toBe(false); // Saturday
    expect(isSchoolDay("2026-05-25", MON_FRI, [labourDay])).toBe(false); // the observed Monday
    expect(isSchoolDay("2026-05-26", MON_FRI, [labourDay])).toBe(true);
  });

  it("ignores a turned-off day", () => {
    expect(
      isSchoolDay("2026-05-25", MON_FRI, [
        day({ date: "2026-05-25", isActive: false }),
      ]),
    ).toBe(true);
  });

  it("covers every day of a range, both ends included", () => {
    const closure = day({
      type: "range",
      startDate: "2026-05-26",
      endDate: "2026-05-28",
      reason: "Storm",
      source: "institution_specific",
    });
    expect(
      ["2026-05-25", "2026-05-26", "2026-05-28", "2026-05-29"].map((d) =>
        isSchoolDay(d, MON_FRI, [closure]),
      ),
    ).toEqual([true, false, false, true]);
  });

  it("follows the school week", () => {
    expect(isSchoolDay("2026-05-30", [1, 2, 3, 4, 5, 6], [])).toBe(true); // a Saturday school
  });
});

describe("countExpectedSessions", () => {
  it("leaves out weekends and the observed Monday", () => {
    // 18 to 29 May 2026: ten weekdays, less Monday 25 May.
    expect(
      countExpectedSessions(
        "2026-05-18",
        "2026-05-29",
        MON_FRI,
        [labourDay],
        2,
      ),
    ).toBe(18);
    expect(
      countExpectedSessions(
        "2026-05-18",
        "2026-05-29",
        MON_FRI,
        [labourDay],
        1,
      ),
    ).toBe(9);
    expect(
      countExpectedSessions("2026-05-18", "2026-05-29", MON_FRI, [], 1),
    ).toBe(10);
  });

  it("counts a Saturday holiday as nothing to leave out", () => {
    expect(
      countExpectedSessions(
        "2026-05-18",
        "2026-05-29",
        MON_FRI,
        [day({ date: "2026-05-23" })],
        1,
      ),
    ).toBe(10);
  });
});

describe("isFortnightlySessionDay", () => {
  it("meets in alternate weeks from the term start", () => {
    expect(isFortnightlySessionDay("2026-09-07", "2026-09-07", 0)).toBe(true);
    expect(isFortnightlySessionDay("2026-09-14", "2026-09-07", 0)).toBe(false);
    expect(isFortnightlySessionDay("2026-09-14", "2026-09-07", 1)).toBe(true);
    expect(isFortnightlySessionDay("2026-09-01", "2026-09-07", 0)).toBe(false);
  });
});
