// How rule holidays are stored (publicHolidayDocs.ts; PUBLIC_HOLIDAYS_SPEC.md sections 5 and 6.2): the fixed id, the
// fields, reading the rule back from a stored id, and a wizard row as saved.
import { describe, expect, it } from "vitest";
import { publicHolidaysFor } from "../publicHolidays";
import { initialHolidaysFor } from "../academicCalendarLogic";
import {
  publicHolidayDocId,
  publicHolidayFields,
  ruleHolidayOfDoc,
  wizardHolidayDoc,
} from "../publicHolidayDocs";

const labour2027 = publicHolidaysFor(2027).find((h) => h.key === "labour_day")!;
const heroes2026 = publicHolidaysFor(2026).find((h) => h.key === "heroes_day")!;

describe("the fixed id", () => {
  it("names the year or block, the statutory date's calendar year and the key", () => {
    expect(
      publicHolidayDocId("inst1_2026-2027", "labour_day", "2027-05-23"),
    ).toBe("ph_inst1_2026-2027_2027_labour_day");
  });

  it("keeps the same holiday apart in a scope longer than a year", () => {
    expect(publicHolidayDocId("b1", "new_year", "2027-01-01")).not.toBe(
      publicHolidayDocId("b1", "new_year", "2028-01-01"),
    );
  });

  it("is read back as the rule it came from", () => {
    const id = publicHolidayDocId(
      "inst1_2026-2027",
      "labour_day",
      labour2027.statutoryDate,
    );
    expect(ruleHolidayOfDoc(id, "labour_day")).toEqual(labour2027);
    expect(ruleHolidayOfDoc("autoId123", "labour_day")).toBeNull();
    expect(ruleHolidayOfDoc(id, undefined)).toBeNull();
    expect(ruleHolidayOfDoc(id, "christmas")).toBeNull();
  });
});

describe("the stored fields", () => {
  it("keeps the statutory date only when a weekend rule moved the holiday", () => {
    expect(labour2027.moved).toBe(true);
    expect(publicHolidayFields(labour2027)).toEqual({
      type: "single",
      date: "2027-05-24",
      reason: "National Labour Day (observed)",
      source: "public_holiday",
      isActive: true,
      holidayKey: "labour_day",
      statutoryDate: "2027-05-23",
    });
    expect(publicHolidayFields(heroes2026)).not.toHaveProperty("statutoryDate");
  });
});

describe("a wizard row as saved", () => {
  const rows = initialHolidaysFor("2026-09-01", "2027-08-31");
  const labour = rows.find((h) => h.key === "labour_day")!;

  it("gets its fixed id and the rule's fields", () => {
    const plan = wizardHolidayDoc("y1", labour);
    expect(plan.id).toBe("ph_y1_2027_labour_day");
    expect(plan.fields).toMatchObject({
      date: "2027-05-24",
      holidayKey: "labour_day",
      statutoryDate: "2027-05-23",
      isActive: true,
    });
    expect(plan.fields).not.toHaveProperty("editedByAdmin");
  });

  it("is kept turned off when unticked (spec S-3)", () => {
    expect(
      wizardHolidayDoc("y1", { ...labour, confirmed: false }).fields.isActive,
    ).toBe(false);
  });

  it("is marked edited when its date was changed, and keeps its id", () => {
    const plan = wizardHolidayDoc("y1", {
      ...labour,
      isoDate: "2027-05-25",
      statutoryDate: undefined,
    });
    expect(plan.id).toBe("ph_y1_2027_labour_day");
    expect(plan.fields).toMatchObject({
      date: "2027-05-25",
      editedByAdmin: true,
    });
    expect(plan.fields).not.toHaveProperty("statutoryDate");
  });

  it("stays edited once an admin has edited it", () => {
    expect(
      wizardHolidayDoc("y1", { ...labour, edited: true }).fields.editedByAdmin,
    ).toBe(true);
  });

  it("gets an automatic id and no key when it didn't come from the rules", () => {
    const plan = wizardHolidayDoc("y1", {
      id: 9,
      name: "Gazette day",
      isoDate: "2027-03-01",
      interacted: true,
      confirmed: true,
    });
    expect(plan.id).toBeNull();
    expect(plan.fields).not.toHaveProperty("holidayKey");
  });
});
