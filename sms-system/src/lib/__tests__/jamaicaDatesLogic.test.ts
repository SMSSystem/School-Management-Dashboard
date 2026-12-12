import { describe, expect, it } from "vitest";
import {
  defaultCloseDate as scriptCloseDate,
  jamaicaEndOfDayMs,
} from "../../../scripts/jamaicaDatesLogic.mjs";
import { defaultCloseDate, termEndMoment } from "../assignmentDates";

// The scripts' copy of the assignment date rules (used by the demo seed) must match the app's.

describe("jamaicaDatesLogic", () => {
  it("keeps its date rules in step with the app's", () => {
    for (const [due, end] of [
      ["2026-11-01", "2026-12-18"],
      ["2026-12-17", "2026-12-18"],
      ["2027-02-27", "2027-03-01"],
    ]) {
      expect(scriptCloseDate(due, end)).toBe(defaultCloseDate(due, end));
      expect(jamaicaEndOfDayMs(end)).toBe(termEndMoment(end).getTime());
    }
  });

  it("puts the end of a Jamaica day at 04:59:59 UTC the next day", () => {
    expect(jamaicaEndOfDayMs("2026-12-18")).toBe(
      Date.parse("2026-12-19T04:59:59Z"),
    );
  });

  it("closes 3 days before the term ends, but never before the due day", () => {
    expect(scriptCloseDate("2026-11-01", "2026-12-18")).toBe("2026-12-15");
    expect(scriptCloseDate("2026-12-17", "2026-12-18")).toBe("2026-12-17");
  });
});
