// Source guards for PR B2a (PUBLIC_HOLIDAYS_SPEC.md 7.3 and section 5, "Reads").
import { describe, expect, it } from "vitest";
import summarySrc from "../../scenes/(dashboard)/academic-calendar/CustomTimeBlocksSummaryView.tsx?raw";
import wizardSrc from "../../scenes/(dashboard)/academic-calendar/CustomTimeBlockWizard.tsx?raw";
import quickSrc from "../../scenes/(dashboard)/academic-calendar/QuickTimeBlockModal.tsx?raw";
import reviewSrc from "../../scenes/(dashboard)/academic-calendar/HolidayReviewList.tsx?raw";
import stepsSrc from "../../scenes/(dashboard)/academic-calendar/WizardSteps.tsx?raw";
import hookSrc from "../../hooks/useInstitutionAcademicCalendar.ts?raw";
import { flat } from "./sourceText";

describe("time blocks get holidays (H3)", () => {
  it("each block's Days off opens the manager for that block, read-only unless the admin may edit", () => {
    const src = flat(summarySrc);
    expect(src).toContain(flat("academicYearId: daysOffBlock.year.id"));
    expect(src).toContain(flat("mayEdit={mayEdit}"));
    expect(src).toContain(flat('scopeNoun="block"'));
    expect(src).toContain(flat("<DialogShell"));
  });

  it("both block forms review the holidays and save them with the block", () => {
    for (const src of [wizardSrc, quickSrc]) {
      expect(flat(src)).toContain(
        flat("validateHolidaysReviewed(review.holidays)"),
      );
      expect(flat(src)).toContain(flat("holidays: review.holidays"));
      expect(flat(src)).toContain(flat("<BlockHolidays"));
    }
  });

  it("no longer points admins to a management view custom mode never shows", () => {
    expect(wizardSrc).not.toMatch(/management view/i);
  });

  it("the year wizard's tick boxes now live in the shared list, under the same tour id", () => {
    expect(reviewSrc).toContain(
      "id={`tour-academic-calendar-holiday-${h.id}`}",
    );
    expect(stepsSrc).not.toContain("tour-academic-calendar-holiday-");
  });
});

describe("the custom-mode days query", () => {
  it("reads only the active blocks' days, 30 ids at a time, with the ids in its key", () => {
    const src = flat(hookSrc);
    expect(src).toContain(flat("where('academicYearId', 'in', ids)"));
    expect(src).toContain(flat("chunk(yearIds, FIRESTORE_IN_LIMIT)"));
    expect(src).toContain(
      flat(
        "['nonSchoolDays', institutionId ?? '', 'active-blocks', activeYearIds.join(',')]",
      ),
    );
    expect(src).toContain(flat("n.isActive === true"));
  });
});
