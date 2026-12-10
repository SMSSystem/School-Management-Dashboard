// The production check before the rules deploy (scripts/non-school-days-report.mjs): which stored non-school days the
// new rules would refuse to update (PUBLIC_HOLIDAYS_SPEC.md 6.4), with the same checks as validNonSchoolDay.
import { describe, expect, it } from "vitest";
import rulesSrc from "../../../firestore.rules?raw";
import {
  ALLOWED_FIELDS,
  ruleProblems,
  summariseNonSchoolDays,
} from "../../../scripts/nonSchoolDaysReportLogic.mjs";

const good = {
  institutionId: "i1",
  academicYearId: "y1",
  type: "single",
  date: "2026-10-19",
  reason: "National Heroes Day",
  source: "public_holiday",
  isActive: true,
  createdAt: {},
};

describe("the non-school days report", () => {
  it("allows the same fields as the rules", () => {
    const listed =
      /validNonSchoolDay\(d\) \{\s*return d\.keys\(\)\.hasOnly\(\[([^\]]+)\]/.exec(
        rulesSrc,
      )?.[1] ?? "";
    expect([...listed.matchAll(/'(\w+)'/g)].map((m) => m[1])).toEqual(
      ALLOWED_FIELDS,
    );
  });

  it("accepts an older holiday and a range closure", () => {
    expect(ruleProblems(good)).toEqual([]);
    expect(
      ruleProblems({
        ...good,
        type: "range",
        date: undefined,
        startDate: "2026-12-21",
        endDate: "2027-01-04",
        source: "institution_specific",
      }).filter((p) => !p.startsWith("fields")),
    ).toEqual([]);
  });

  it("names what the rules would refuse", () => {
    expect(
      ruleProblems({
        ...good,
        colour: "red",
        reason: "",
        isActive: "yes",
        date: "19/10/2026",
      }),
    ).toEqual([
      "fields the rules don't allow: colour",
      "type and dates",
      "reason length",
      "isActive",
    ]);
  });

  it("sums a school without names or reasons", () => {
    const s = summariseNonSchoolDays([
      { id: "a", data: good },
      { id: "b", data: { ...good, holidayKey: "heroes_day", isActive: false } },
      {
        id: "c",
        data: {
          ...good,
          reason: "x".repeat(120),
          source: "institution_specific",
        },
      },
    ]);
    expect(s).toMatchObject({
      documents: 3,
      publicHolidays: 2,
      withKey: 1,
      turnedOff: 1,
      longestReason: 120,
    });
    expect(s.refused).toEqual([{ id: "c", problems: ["reason length"] }]);
    expect(JSON.stringify(s)).not.toContain("Heroes");
  });
});
