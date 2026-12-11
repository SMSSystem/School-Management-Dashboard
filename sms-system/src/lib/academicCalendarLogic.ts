import { addDaysIso, isoOfUtcDate, weekdayOfIso } from '@/lib/isoDate';
import { publicHolidaysBetween, publicHolidaysFor, type HolidayKey } from '@/lib/publicHolidays';
import { validateTermDates } from '@/lib/assignmentDates';

// The Academic Calendar page's rules (scenes/(dashboard)/academic-calendar): date arithmetic on ISO dates, the
// default terms and public holidays of a year, the status a term is saved with, the next year's draft, and the
// checks the set-up wizards run before moving on or saving. Plain functions, so they can be tested without a
// screen. Dates are "YYYY-MM-DD" strings, read at noon UTC so a time zone never moves the day.

export function buildYearName(start: string, end: string): string {
  return `${start.slice(0, 4)}–${end.slice(0, 4)}`;
}

export function addOneYear(iso: string): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return isoOfUtcDate(d);
}

export function formatDate(iso: string): string {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric',
  });
}

export function nextSchoolMonday(isoDate: string, holidaySet: Set<string>): string {
  const day = weekdayOfIso(isoDate);
  let monday = addDaysIso(isoDate, day === 1 ? 0 : (8 - day) % 7);
  while (holidaySet.has(monday)) monday = addDaysIso(monday, 7);
  return monday;
}

export type DurationUnit = 'days' | 'weeks' | 'months';

export function addDuration(startIso: string, count: number, unit: DurationUnit): string {
  const d = new Date(startIso + 'T12:00:00Z');
  if (unit === 'days') d.setUTCDate(d.getUTCDate() + count);
  else if (unit === 'weeks') d.setUTCDate(d.getUTCDate() + count * 7);
  else d.setUTCMonth(d.getUTCMonth() + count);
  return isoOfUtcDate(d);
}

// Inverse of addDuration — used by the quick-create flow (§9) to express an
// existing time block's own start/end dates as a {count, unit} pair, so its
// duration can be pre-filled as an editable default rather than re-derived
// from scratch. Prefers weeks when the span divides evenly (the common
// case — "10 weeks" reads better than "70 days"), otherwise falls back to
// days; months are deliberately never inferred back (a calendar-month span
// isn't a fixed day count, so round-tripping it isn't reliable).
export function deriveDuration(startIso: string, endIso: string): { count: number; unit: DurationUnit } {
  const start = new Date(startIso + 'T12:00:00Z').getTime();
  const end = new Date(endIso + 'T12:00:00Z').getTime();
  const days = Math.round((end - start) / (24 * 60 * 60 * 1000));
  return days > 0 && days % 7 === 0 ? { count: days / 7, unit: 'weeks' } : { count: Math.max(days, 1), unit: 'days' };
}

export const ALL_WEEK_DAYS = [
  { label: 'Mon', value: 1 },
  { label: 'Tue', value: 2 },
  { label: 'Wed', value: 3 },
  { label: 'Thu', value: 4 },
  { label: 'Fri', value: 5 },
  { label: 'Sat', value: 6 },
];

// ─── Wizard types ─────────────────────────────────────────────────────────────

export interface WizardTerm {
  number: 1 | 2 | 3;
  name: string;
  defaultName: string;
  startDate: string;
  endDate: string;
}

export interface WizardHoliday {
  id: number;
  name: string;
  /** The observed date: the day off actually taken. */
  isoDate: string;
  /** Which holiday from the rules, when it came from them (publicHolidays.ts). */
  key?: HolidayKey;
  /** The date the Act names, when a weekend rule moved the holiday (shown beside the observed date). */
  statutoryDate?: string;
  /**
   * The rule's own dates, kept when the admin edits `isoDate`, so the saved doc still gets its fixed id and is marked
   * edited (publicHolidayDocs.ts). Absent on days that didn't come from the rules.
   */
  rule?: { statutoryDate: string; observedDate: string };
  /** An admin changed this holiday's date or name earlier (a draft read back with `editedByAdmin`). */
  edited?: boolean;
  /** The stored doc a draft read back, for a day without a fixed id, so saving again writes it in place. */
  docId?: string;
  /** The last day of a public holiday stored as a range (a Gazette closure of several days); `isoDate` is the first. */
  endDate?: string;
  /**
   * The `holidayKey` of a stored day whose id doesn't name its rule (never written by the app, but kept safe): written
   * back unchanged, because the rules refuse an update that drops it.
   */
  storedKey?: HolidayKey;
  interacted: boolean;
  confirmed: boolean;
}

export interface CustomNSD {
  id: number;
  type: 'single' | 'range';
  date: string;
  startDate: string;
  endDate: string;
  reason: string;
  /** The stored doc a draft read back, so saving again writes it in place. */
  docId?: string;
}

// ─── What the wizard starts from ──────────────────────────────────────────────

/** The three terms offered for a year that starts in `yearStart`'s calendar year (Christmas, Easter, Summer). */
export function defaultTermsFor(yearStart: string): WizardTerm[] {
  const year = parseInt(yearStart.slice(0, 4));
  const holidaySet = new Set(
    [...publicHolidaysFor(year), ...publicHolidaysFor(year + 1)].map((h) => h.observedDate)
  );
  return [
    { number: 1, name: 'Christmas Term', defaultName: 'Christmas Term', startDate: nextSchoolMonday(`${year}-09-01`, holidaySet),     endDate: `${year}-12-20` },
    { number: 2, name: 'Easter Term',    defaultName: 'Easter Term',    startDate: nextSchoolMonday(`${year + 1}-01-06`, holidaySet), endDate: `${year + 1}-04-04` },
    { number: 3, name: 'Summer Term',    defaultName: 'Summer Term',    startDate: nextSchoolMonday(`${year + 1}-04-22`, holidaySet), endDate: `${year + 1}-08-15` },
  ];
}

/** The public holidays observed inside the year, in date order, all ticked but none yet reviewed. */
export function initialHolidaysFor(yearStart: string, yearEnd: string): WizardHoliday[] {
  return publicHolidaysBetween(yearStart, yearEnd).map((h, i) => ({
    id: i,
    name: h.name,
    isoDate: h.observedDate,
    key: h.key,
    ...(h.moved ? { statutoryDate: h.statutoryDate } : {}),
    rule: { statutoryDate: h.statutoryDate, observedDate: h.observedDate },
    interacted: false,
    confirmed: true, // default checked, user must explicitly interact
  }));
}

/**
 * The list again for new dates: the rules' holidays fresh, plus every Gazette or hand-added day (no rule) that still
 * falls inside the dates, as it was (ticked or not, its doc id kept). Days outside the new dates go.
 */
export function regenerateHolidayRows(prev: WizardHoliday[], start: string, end: string): WizardHoliday[] {
  const kept = prev.filter((h) => !h.rule && h.isoDate >= start && (h.endDate ?? h.isoDate) <= end);
  return [...initialHolidaysFor(start, end), ...kept]
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate))
    .map((h, id) => ({ ...h, id }));
}

/** The status a term is saved with: over, running today, or still to come. */
export function termStatusFor(startDate: string, endDate: string, todayISO: string): 'completed' | 'active' | 'upcoming' {
  return endDate < todayISO ? 'completed' : startDate <= todayISO ? 'active' : 'upcoming';
}

/** The draft made automatically when the active year has ended: the same length and school week, a year on. */
export function nextYearDraftFor(activeYear: { startDate: string; endDate: string; schoolWeekDays: number[] }) {
  const nextStart = addOneYear(activeYear.startDate);
  const nextEnd   = addOneYear(activeYear.endDate);
  return {
    name: buildYearName(nextStart, nextEnd),
    startDate: nextStart,
    endDate: nextEnd,
    schoolWeekDays: activeYear.schoolWeekDays,
  };
}

// ─── Checks before moving on or saving: the message to show, or null ─────────

export function validateYearDates(yearStart: string, yearEnd: string): string | null {
  if (!yearStart || !yearEnd || yearEnd <= yearStart) return 'Enter valid start and end dates (end must be after start).';
  return null;
}

export function validateTerms(terms: WizardTerm[]): string | null {
  for (const t of terms) {
    if (!t.name.trim()) return `Term ${t.number} name is required.`;
    // The shared term-date check (SUBMISSION_FILES_SPEC.md S13), with this wizard's wording.
    if (validateTermDates(t.startDate, t.endDate)) return `Term ${t.number}: end date must be after start date.`;
  }
  return null;
}

export function validateSchoolWeekDays(schoolWeekDays: number[]): string | null {
  if (schoolWeekDays.length === 0) return 'Select at least one school day.';
  return null;
}

export function validateHolidaysReviewed(holidays: WizardHoliday[]): string | null {
  const notInteracted = holidays.filter((h) => !h.interacted);
  if (notInteracted.length > 0) {
    return `Please check or uncheck each holiday before proceeding. ${notInteracted.length} holiday(s) not reviewed.`;
  }
  return null;
}

// ─── Changes to the holiday review list (HolidayReviewList.tsx) ──────────────

/** Ticking or unticking a row also marks it reviewed. */
export function toggleHolidayRow(rows: WizardHoliday[], id: number): WizardHoliday[] {
  return rows.map((h) => (h.id === id ? { ...h, confirmed: !h.confirmed, interacted: true } : h));
}

/**
 * A date set by hand (DEV_NOTES Item 12.1): a one-off for this year or block. It is no longer the weekend rule's date,
 * so the statutory-date line goes; whether the day is taken stays a separate decision (`interacted`).
 */
export function setHolidayRowDate(rows: WizardHoliday[], id: number, isoDate: string): WizardHoliday[] {
  return rows.map((h) => (h.id === id ? { ...h, isoDate, statutoryDate: undefined } : h));
}

/** A public holiday the Minister appointed in the Gazette, added by hand: ticked and reviewed, kept in date order. */
export function addHolidayRow(rows: WizardHoliday[], name: string, isoDate: string): WizardHoliday[] {
  const id = rows.reduce((max, h) => Math.max(max, h.id), -1) + 1;
  const added: WizardHoliday = { id, name: name.trim(), isoDate, interacted: true, confirmed: true };
  return [...rows, added].sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.id - b.id);
}

/** The Add a holiday row: a name of 1 to 100 characters (the rules' limit) and a date inside the year or block. */
export function validateAddedHoliday(name: string, isoDate: string, minDate: string, maxDate: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter the holiday\'s name.';
  if (trimmed.length > 100) return 'The name can be at most 100 characters.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'Choose the holiday\'s date.';
  if (isoDate < minDate || isoDate > maxDate) return 'The date must be inside these dates.';
  return null;
}

export function validateCustomNonSchoolDays(customNSDs: CustomNSD[]): string | null {
  for (const n of customNSDs) {
    if (!n.reason.trim()) return 'Each non-school day entry requires a reason.';
    if (n.type === 'single' && !n.date) return 'Each single non-school day requires a date.';
    if (n.type === 'range' && (!n.startDate || !n.endDate)) return 'Each date range requires start and end dates.';
    if (n.type === 'range' && n.endDate < n.startDate) return 'Range end date must be on or after start date.';
  }
  return null;
}

/** One non-school day added or edited in the holiday manager. */
export function validateNewNonSchoolDay(n: Omit<CustomNSD, 'id'>): string | null {
  if (!n.reason.trim()) return 'Reason is required.';
  if (n.type === 'single' && !n.date) return 'Date is required.';
  if (n.type === 'range' && (!n.startDate || !n.endDate)) return 'Start and end dates are required.';
  if (n.type === 'range' && n.endDate < n.startDate) return 'Range end date must be on or after start date.';
  return null;
}

/**
 * A new time block (custom-calendar mode): the first-time wizard asks for a duration only when it is chosen
 * over an end date (`checkDuration`); the quick-create modal always asks for one.
 */
export function validateTimeBlock({
  name,
  startDate,
  checkDuration,
  parsedDurationCount,
  effectiveEndDate,
  schoolWeekDays,
}: {
  name: string;
  startDate: string;
  checkDuration: boolean;
  parsedDurationCount: number;
  effectiveEndDate: string;
  schoolWeekDays: number[];
}): string | null {
  if (!name.trim()) return 'Time block name is required.';
  if (!startDate) return 'Start date is required.';
  if (checkDuration && !(parsedDurationCount > 0)) return 'Duration must be a positive number.';
  if (validateTermDates(startDate, effectiveEndDate)) return 'End date must be after the start date.';
  if (schoolWeekDays.length === 0) return 'Select at least one session day.';
  return null;
}

/** Session days a time block loses when its list changes from `current` to `next`. */
export function computeRemovedDays(current: number[], next: number[]): number[] {
  return current.filter((d) => !next.includes(d));
}
