// Jamaica's public holidays, from the Schedule to the Holidays (Public General) Act.
//
// Owns: which days are public holidays in a calendar year, including the day a weekend holiday is moved to (the
// "observed" date). The rules and the test table are in docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md, section 4:
//   - New Year's Day, Emancipation Day and Independence Day move to Monday when they fall on a Sunday;
//   - National Labour Day moves to Monday from a Saturday or a Sunday;
//   - Christmas on a Sunday makes Monday 26 and Tuesday 27 December the holidays;
//   - every other Saturday holiday stays on the Saturday.
// Doesn't own: days the Minister adds by notice in the Gazette (schools enter those), or storing holidays.
// Pure, with no Firebase imports. Dates are "YYYY-MM-DD" strings built from numbers, so no time zone moves a day.
// scripts/seedDemoPrimaryLogic.mjs keeps a copy for the demo seed; seedDemoPrimaryRoster.test.ts keeps them equal.

import { addDaysIso, isoFromParts, weekdayOfIso } from "./isoDate";

export type HolidayKey =
  | "new_year"
  | "ash_wednesday"
  | "good_friday"
  | "easter_monday"
  | "labour_day"
  | "emancipation_day"
  | "independence_day"
  | "heroes_day"
  | "christmas"
  | "boxing_day";

export interface PublicHoliday {
  key: HolidayKey;
  /** "National Labour Day", or "National Labour Day (observed)" when moved. */
  name: string;
  /** The date the Act names, before any weekend rule. */
  statutoryDate: string;
  /** The day off actually taken. */
  observedDate: string;
  moved: boolean;
}

const SUNDAY = 0;
const SATURDAY = 6;

/** Easter Sunday by the Anonymous Gregorian (Meeus–Jones–Butcher) method. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoFromParts(year, month, day);
}

/** The nth Monday of a month (1–12). */
function nthMonday(year: number, month: number, n: number): string {
  const first = isoFromParts(year, month, 1);
  const toMonday = (8 - weekdayOfIso(first)) % 7;
  return addDaysIso(first, toMonday + (n - 1) * 7);
}

function holiday(
  key: HolidayKey,
  name: string,
  statutoryDate: string,
  observedDate = statutoryDate,
): PublicHoliday {
  const moved = observedDate !== statutoryDate;
  return {
    key,
    name: moved ? `${name} (observed)` : name,
    statutoryDate,
    observedDate,
    moved,
  };
}

/** A fixed-date holiday that moves to the next Monday from the weekdays in `movesFrom`. */
function fixed(
  key: HolidayKey,
  name: string,
  year: number,
  month: number,
  day: number,
  movesFrom: number[],
): PublicHoliday {
  const date = isoFromParts(year, month, day);
  const weekday = weekdayOfIso(date);
  if (!movesFrom.includes(weekday)) return holiday(key, name, date);
  return holiday(
    key,
    name,
    date,
    addDaysIso(date, weekday === SATURDAY ? 2 : 1),
  );
}

/** Christmas and Boxing Day. Christmas on a Sunday: Monday 26 and Tuesday 27 December. Otherwise neither moves. */
function christmasAndBoxingDay(year: number): PublicHoliday[] {
  const christmas = isoFromParts(year, 12, 25);
  const boxingDay = isoFromParts(year, 12, 26);
  if (weekdayOfIso(christmas) !== SUNDAY) {
    return [
      holiday("christmas", "Christmas Day", christmas),
      holiday("boxing_day", "Boxing Day", boxingDay),
    ];
  }
  return [
    holiday("christmas", "Christmas Day", christmas, boxingDay),
    holiday("boxing_day", "Boxing Day", boxingDay, isoFromParts(year, 12, 27)),
  ];
}

/** Jamaica's public holidays in a calendar year, in date order. */
export function publicHolidaysFor(year: number): PublicHoliday[] {
  const easter = easterSunday(year);
  return [
    fixed("new_year", "New Year's Day", year, 1, 1, [SUNDAY]),
    holiday("ash_wednesday", "Ash Wednesday", addDaysIso(easter, -46)),
    holiday("good_friday", "Good Friday", addDaysIso(easter, -2)),
    holiday("easter_monday", "Easter Monday", addDaysIso(easter, 1)),
    fixed("labour_day", "National Labour Day", year, 5, 23, [SATURDAY, SUNDAY]),
    fixed("emancipation_day", "Emancipation Day", year, 8, 1, [SUNDAY]),
    fixed("independence_day", "Independence Day", year, 8, 6, [SUNDAY]),
    holiday("heroes_day", "National Heroes' Day", nthMonday(year, 10, 3)),
    ...christmasAndBoxingDay(year),
  ];
}

/** The holidays observed between two dates, both included, across calendar years, in date order. */
export function publicHolidaysBetween(
  startIso: string,
  endIso: string,
): PublicHoliday[] {
  const first = Number(startIso.slice(0, 4));
  const last = Number(endIso.slice(0, 4));
  const all: PublicHoliday[] = [];
  for (let year = first; year <= last; year++)
    all.push(...publicHolidaysFor(year));
  return all
    .filter((h) => startIso <= h.observedDate && h.observedDate <= endIso)
    .sort((x, y) => x.observedDate.localeCompare(y.observedDate));
}

/**
 * True in a year when Christmas is a Saturday, so Boxing Day falls on a Sunday. The Act doesn't move it, but the
 * Minister has added Monday 27 December by notice before (2021), so the holiday screens show a hint.
 */
export function boxingDayOnSunday(year: number): boolean {
  return weekdayOfIso(isoFromParts(year, 12, 26)) === SUNDAY;
}
