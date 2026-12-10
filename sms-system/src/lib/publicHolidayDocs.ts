// How a public holiday from the rules (publicHolidays.ts) is stored as a non-school day
// (docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md, sections 5 and 6.2).
//
// Owns: the fixed doc id `ph_{academicYearId}_{yyyy}_{key}`, where `yyyy` is the calendar year of the statutory date,
// and the fields a rule-filled holiday is written with. A fixed id lets Refresh add only what is missing, and keeps two
// holidays with the same key apart in a year or block longer than twelve months.
// Doesn't own: writing (academicCalendarSave.ts, nonSchoolDaysSave.ts) or deciding what Refresh adds (holidayRefresh.ts).
// Pure, with no Firebase imports.

import {
  publicHolidaysFor,
  type HolidayKey,
  type PublicHoliday,
} from "./publicHolidays";
import type { WizardHoliday } from "./academicCalendarLogic";

export function publicHolidayDocId(
  academicYearId: string,
  key: HolidayKey,
  statutoryDate: string,
): string {
  return `ph_${academicYearId}_${statutoryDate.slice(0, 4)}_${key}`;
}

/** The fields a holiday from the rules is saved with, before `institutionId`, `academicYearId` and `createdAt`. */
export type PublicHolidayFields = {
  type: "single";
  date: string;
  reason: string;
  source: "public_holiday";
  isActive: boolean;
  holidayKey: HolidayKey;
  statutoryDate?: string;
  editedByAdmin?: boolean;
};

/** A rule holiday as stored: the observed date, its name, and the statutory date only when a weekend rule moved it. */
export function publicHolidayFields(
  h: PublicHoliday,
  isActive = true,
): PublicHolidayFields {
  return {
    type: "single",
    date: h.observedDate,
    reason: h.name,
    source: "public_holiday",
    isActive,
    holidayKey: h.key,
    ...(h.moved ? { statutoryDate: h.statutoryDate } : {}),
  };
}

/**
 * The rule holiday a stored doc came from, read back from its fixed id (`ph_{yearId}_{yyyy}_{key}`), or null for a doc
 * with another id (older docs, hand-added days).
 */
export function ruleHolidayOfDoc(
  docId: string,
  holidayKey: HolidayKey | undefined,
): PublicHoliday | null {
  if (
    !holidayKey ||
    !docId.startsWith("ph_") ||
    !docId.endsWith(`_${holidayKey}`)
  )
    return null;
  const year = Number(docId.slice(0, -(holidayKey.length + 1)).slice(-4));
  if (!Number.isInteger(year)) return null;
  return publicHolidaysFor(year).find((h) => h.key === holidayKey) ?? null;
}

/**
 * A public holiday as a year or draft saves it: a fixed id when it came from the rules, the id it was read from for a
 * Gazette day, or null for an automatic id.
 */
export type HolidayDocPlan = {
  id: string | null;
  fields:
    | (Omit<PublicHolidayFields, "holidayKey"> & { holidayKey?: HolidayKey })
    | {
        type: "range";
        startDate: string;
        endDate: string;
        reason: string;
        source: "public_holiday";
        isActive: boolean;
        holidayKey?: HolidayKey;
        editedByAdmin?: true;
      };
};

/**
 * A wizard row as stored. Unticked rows are kept turned off (spec S-3), so ticking them again later brings them back. A
 * row whose date was changed from the rule's, or that an admin edited before, is marked `editedByAdmin`.
 */
export function wizardHolidayDoc(
  academicYearId: string,
  h: WizardHoliday,
): HolidayDocPlan {
  const base = {
    type: "single" as const,
    date: h.isoDate,
    reason: h.name,
    source: "public_holiday" as const,
    isActive: h.confirmed,
  };
  if (!h.key || !h.rule) {
    // A Gazette day or an older doc: written back at the id it was read from, so a draft re-save keeps it.
    const span = h.endDate
      ? {
          type: "range" as const,
          startDate: h.isoDate,
          endDate: h.endDate,
          reason: h.name,
          source: "public_holiday" as const,
          isActive: h.confirmed,
        }
      : base;
    return {
      id: h.docId ?? null,
      fields: {
        ...span,
        // Never dropped: the rules refuse an update that removes a holidayKey.
        ...(h.storedKey ? { holidayKey: h.storedKey } : {}),
        ...(h.edited ? { editedByAdmin: true } : {}),
      },
    };
  }
  const edited = h.edited === true || h.isoDate !== h.rule.observedDate;
  return {
    id: publicHolidayDocId(academicYearId, h.key, h.rule.statutoryDate),
    fields: {
      ...base,
      holidayKey: h.key,
      ...(h.statutoryDate ? { statutoryDate: h.statutoryDate } : {}),
      ...(edited ? { editedByAdmin: true } : {}),
    },
  };
}
