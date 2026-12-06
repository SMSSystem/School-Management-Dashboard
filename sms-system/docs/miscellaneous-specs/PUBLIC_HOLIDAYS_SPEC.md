# Public Holidays: Spec

> **Status (2026-12-06): spec only, nothing built.** The owner made decisions H1–H8 (section 2) on 2026-12-05. The work ships as a docs pull request (this spec), then four code pull requests (section 13).
> **Base:** app v2.82.1. Where this spec says "today", it means the app as of that version.
> **Scope of this document:** which days are public holidays and why, how they are stored and kept up to date, how each calendar in the app shows them, the Firebase cost, the accessibility contract and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

Every school in the app is in Jamaica. Its public holidays are days with no school, so they decide:

- which register columns can be filled in;
- how many sessions a term expects, and so every attendance percentage and report card;
- what the Schedule page, the lesson-plan warnings and the dashboard calendars show.

The owner wants three things:

- the holiday dates to be **right**, including the days a weekend holiday moves to;
- **Custom Calendar** schools to get public holidays too;
- **every calendar the app shows** to mark them.

### 1.1 What the app does today

| Piece           | File                                                                                                                                  | What it does                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Holiday rules   | `src/lib/holidays.ts`                                                                                                                 | `getJamaicanPublicHolidays(year)` lists the ten holidays with correct base dates (Easter by the Meeus–Jones–Butcher method). It moves **no** holiday off a weekend.                   |
| Seed copy       | `scripts/seedDemoPrimaryLogic.mjs:97–144`                                                                                             | A copy of the same rules, kept in step by `seedDemoPrimaryRoster.test.ts`.                                                                                                            |
| Year wizard     | `academic-calendar/AcademicYearWizard.tsx`, `WizardSteps.tsx` (`HolidaysStep`), `lib/academicCalendarLogic.ts` (`initialHolidaysFor`) | Step 4 lists the holidays inside the year. The admin ticks or unticks each one and can edit a date. Ticked ones are saved.                                                            |
| Storage         | `institutions/{id}/nonSchoolDays` (`NonSchoolDayDocument`, `src/types/institution.ts:156`)                                            | One doc per day off: `type` single or range, `reason`, `source` (`public_holiday` or `institution_specific`), `isActive`, `academicYearId`.                                           |
| Writes          | `src/lib/academicCalendarSave.ts`                                                                                                     | `createAcademicYear`, `saveDraftYear`, `addNonSchoolDay` (always `institution_specific`), `toggleNonSchoolDay`.                                                                       |
| Management      | `academic-calendar/ManagementView.tsx`, `NonSchoolDaysSection.tsx`                                                                    | Lists public holidays and other dates. The only action is Deactivate or Activate.                                                                                                     |
| Reads           | `src/hooks/useInstitutionAcademicCalendar.ts`                                                                                         | Loads the active days with react-query, persisted to sessionStorage and to the encrypted offline copies for staff. Custom mode splits them per time block in `nonSchoolDaysByTermId`. |
| School-day rule | `src/lib/attendanceCalendar.ts`                                                                                                       | `isSchoolDay` (a school weekday and not a non-school day) and `countExpectedSessions`.                                                                                                |

### 1.2 What is wrong today

**Dates:**

- **D-1:** No weekend rules. Labour Day is not moved from a Saturday or Sunday. New Year's Day, Emancipation Day and Independence Day are not moved from a Sunday. When Christmas falls on a Sunday, 26 and 27 December are not both holidays.
  - So Monday 25 May 2026 and Monday 24 May 2027 count as school days.
- **D-2:** Time-zone bug. `holidays.ts` returns local-midnight `Date`s, and `academicCalendarLogic.toISO` reads them with `toISOString()`, which is UTC.
  - East of UTC every holiday lands a day early (1 August becomes 31 July). Jamaica, at UTC−5, is not affected today, but a browser set to another time zone is.
- **D-3:** "Today" comes from UTC in `academicCalendarSave.ts` (lines 126, 222, 316), the calendar hook, `ManagementView` and `useOverdueRegisterCount`. After 7 pm in Jamaica that is tomorrow.
- **D-4:** The names "National Heroes Day" and "National Labour Day" lack the apostrophe the law uses ("National Heroes' Day").

**Set-up:**

- **S-1:** `createAcademicYear` writes holidays one `addDoc` at a time, **before** the year's batch. A failure part-way leaves holidays pointing at a year that does not exist.
- **S-2:** `createNextYearDraft` makes a bare draft year, with no terms and no holidays. "Confirm and Activate" in `DraftYearConfirmation.tsx` can activate it that way.
- **S-3:** When a draft is edited again, a holiday the admin unticked earlier is gone and cannot be brought back.
- **S-4:** After set-up, a holiday can only be switched off. It cannot be edited, deleted, or added again as a public holiday (`addNonSchoolDay` always writes `institution_specific`).
- **S-5:** The list in `NonSchoolDaysSection` is not sorted.

**Custom Calendar:**

- **C-1:** Time blocks get no holidays. `CustomTimeBlockWizard.tsx` says holidays can be added "later from the management view", but `ManagementView` is never shown in custom mode, and no screen can add a non-school day to a block.

**Calendars:**

- **V-1:** The month calendars (`MiniCalendar`, `CalendarCard`, react-calendar) do not mark holidays.
- **V-2:** The dashboard week calendar (`src/components/BigCalender.tsx`, react-big-calendar + moment) does not mark holidays. It also:
  - shows only the current week, with the date row hidden;
  - opens live listeners;
  - carries dead code.
- **V-3:** The general register greys a holiday column with no reason given, so the meaning is carried by colour alone. The subject register silently leaves the date out.
- **V-4:** `useOverdueRegisterCount` counts weekends and holidays as overdue registers, and returns 0 in custom mode.
- **V-5:** `attendanceGridsheet.ts` ignores non-school days. A register taken on a date later made a holiday still shows its marks while the rate leaves the day out, so a rate can pass 100%.

**Docs:**

- `USER_GUIDE.md` §2.11 describes a calendar view on the Academic Calendar page that does not exist.
- `ATTENDANCE_REGISTER_SPEC.md` §2.4 says a draft year's holidays are recomputed, which the code does not do.
- `ATTENDANCE_REGISTER_SPEC.md` §10.1 holds a verbatim copy of `holidays.ts`.

## 2. Decisions (owner, 2026-12-05)

| #   | Decision                                                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | **Holidays stay stored per school, and are filled in automatically.** The `nonSchoolDays` docs stay the one source every client reads, including the mobile app on the same Firebase project. They are filled from one shared rule module when a year, a draft or a time block is created, and by a **Refresh public holidays** action. No new collection. |
| H2  | **Gazette changes are made per school.** Institution admins add, edit, switch off or delete holidays for their own school. There is no platform-wide holiday list.                                                                                                                                                                                         |
| H3  | **Custom Calendar gets holidays.** Creating a time block offers the public holidays inside its dates as a reviewed list, like the year wizard. Each block gets the same non-school-days manager.                                                                                                                                                           |
| H4  | **Replace the dashboard week calendar** (react-big-calendar) with the Schedule page's week grid, which already shows holidays. Remove `react-big-calendar` and `moment`.                                                                                                                                                                                   |
| H5  | **Stale attendance percentages: prompt, don't rebuild.** A holiday change inside a term that already has attendance shows a notice with a link to Rebuild Summaries. Nothing rebuilds by itself.                                                                                                                                                           |
| H6  | **A holiday on a date with saved registers: warn, but allow.** The registers stay stored. The summary grid hides that day's marks, so rates cannot pass 100%.                                                                                                                                                                                              |
| H7  | **Related fixes in scope:** the date-safety fixes (D-2, D-3), the set-up fixes (S-1 to S-5), the overdue-register count (V-4), and field checks in `firestore.rules` for non-school days (a rules deploy).                                                                                                                                                 |
| H8  | **Several pull requests**, this spec first (section 13).                                                                                                                                                                                                                                                                                                   |

## 3. Terminology (also for code comments)

| Term               | Meaning                                                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public holiday** | A day named in the Holidays (Public General) Act or appointed by the Minister's notice. Stored with `source: 'public_holiday'`.                 |
| **Statutory date** | The date the Act names before any weekend rule, for example 23 May for Labour Day.                                                              |
| **Observed date**  | The day off actually taken, after the weekend rule, for example Monday 25 May 2026. It is the date stored and counted.                          |
| **Non-school day** | Any stored day off: a public holiday or a school's own closure (`institution_specific`).                                                        |
| **Scope**          | What a non-school day belongs to: an academic year in standard mode, or a time block (its year doc) in custom mode. Stored as `academicYearId`. |
| **Refresh**        | Recomputing a scope's public holidays from the rules and adding the missing ones, without touching any holiday an admin edited.                 |

Use "public holiday" in the UI, never "bank holiday" or "stat holiday". "Non-school day" stays the name of the wider list.

## 4. The holiday rules

### 4.1 The law

The ten holidays and their weekend rules come from the Schedule to Jamaica's **Holidays (Public General) Act**. The Minister may also appoint a day by notice in the _Gazette_.

The official text is at [laws.moj.gov.jm](https://laws.moj.gov.jm/library/statute/the-holidays-public-general-act/download). It could not be fetched when this spec was written (certificate error), so the rules below come from these sources and must be checked against the Schedule before PR A merges:

- [Gleaner, "When a public holiday falls on a Saturday" (2020)](https://jamaica-gleaner.com/article/news/20200112/legal-scoop-when-public-holiday-falls-saturday);
- [Observer, Boxing Day observed on Monday 27 December 2021](https://jamaicaobserver.com/2021/12/13/boxing-day-to-be-observed-on-monday-december-27);
- [JIS, "Monday, December 27 is a Public Holiday"](https://jis.gov.jm/monday-december-27-is-a-public-holiday-2/);
- [Observer, "Monday, August 8 is a normal work day" (2022)](https://jamaicaobserver.com/2022/08/05/monday-august-8-is-a-normal-work-day-says-labour-ministry);
- [OfficeHolidays, Jamaica](https://www.officeholidays.com/countries/jamaica);
- [PwC Jamaica office calendar](https://www.pwc.com/jm/en/about-us/calendar.html).

| Key                | Name                 | Statutory date                                   | Weekend rule                              |
| ------------------ | -------------------- | ------------------------------------------------ | ----------------------------------------- |
| `new_year`         | New Year's Day       | 1 January                                        | Sunday → following Monday                 |
| `ash_wednesday`    | Ash Wednesday        | Easter Sunday − 46 days (4 February to 10 March) | always a Wednesday                        |
| `good_friday`      | Good Friday          | Easter Sunday − 2 days                           | always a Friday                           |
| `easter_monday`    | Easter Monday        | Easter Sunday + 1 day                            | always a Monday                           |
| `labour_day`       | National Labour Day  | 23 May                                           | **Saturday or Sunday** → following Monday |
| `emancipation_day` | Emancipation Day     | 1 August                                         | Sunday → following Monday                 |
| `independence_day` | Independence Day     | 6 August                                         | Sunday → following Monday                 |
| `heroes_day`       | National Heroes' Day | third Monday in October                          | always a Monday                           |
| `christmas`        | Christmas Day        | 25 December                                      | see below                                 |
| `boxing_day`       | Boxing Day           | 26 December                                      | see below                                 |

**Saturdays:** apart from Labour Day, a holiday that falls on a Saturday stays on the Saturday. Nothing moves it to the Friday or the Monday.

**Christmas and Boxing Day:**

- **Christmas on a Sunday:** 26 **and** 27 December are holidays. They are stored as Christmas Day (observed) on Monday 26 and Boxing Day (observed) on Tuesday 27. The 2022 notices described it that way.
- **Christmas on a Saturday:** Boxing Day falls on Sunday 26 and the Act does not move it. In 2021 the Minister added Monday 27 December by notice. The rules **don't** add that day. The holiday manager instead shows a hint on such years: "Boxing Day falls on a Sunday this year. If the Minister appoints Monday 27 December, add it here." (section 7.4).
- **Otherwise:** Christmas on 25 December and Boxing Day on 26 December, Saturday included.

### 4.2 Expected dates (the test table)

The observed date is in bold where a rule moved it.

| Year | New Year                  | Ash Wed | Good Fri | Easter Mon | Labour Day                  | Emancipation              | Independence              | Heroes' | Christmas                   | Boxing Day                             |
| ---- | ------------------------- | ------- | -------- | ---------- | --------------------------- | ------------------------- | ------------------------- | ------- | --------------------------- | -------------------------------------- |
| 2026 | Thu 1 Jan                 | 18 Feb  | 3 Apr    | 6 Apr      | Sat 23 May → **Mon 25 May** | **Sat 1 Aug** (stays)     | Thu 6 Aug                 | 19 Oct  | Fri 25 Dec                  | **Sat 26 Dec** (stays)                 |
| 2027 | Fri 1 Jan                 | 10 Feb  | 26 Mar   | 29 Mar     | Sun 23 May → **Mon 24 May** | Sun 1 Aug → **Mon 2 Aug** | Fri 6 Aug                 | 18 Oct  | Sat 25 Dec                  | Sun 26 Dec (hint: Monday 27 by notice) |
| 2028 | **Sat 1 Jan** (stays)     | 1 Mar   | 14 Apr   | 17 Apr     | Tue 23 May                  | Tue 1 Aug                 | Sun 6 Aug → **Mon 7 Aug** | 16 Oct  | Mon 25 Dec                  | Tue 26 Dec                             |
| 2029 | Mon 1 Jan                 | 14 Feb  | 30 Mar   | 2 Apr      | Wed 23 May                  | Wed 1 Aug                 | Mon 6 Aug                 | 15 Oct  | Tue 25 Dec                  | Wed 26 Dec                             |
| 2030 | Tue 1 Jan                 | 6 Mar   | 19 Apr   | 22 Apr     | Thu 23 May                  | Thu 1 Aug                 | Tue 6 Aug                 | 21 Oct  | Wed 25 Dec                  | Thu 26 Dec                             |
| 2031 | Wed 1 Jan                 | 26 Feb  | 11 Apr   | 14 Apr     | Fri 23 May                  | Fri 1 Aug                 | Wed 6 Aug                 | 20 Oct  | Thu 25 Dec                  | Fri 26 Dec                             |
| 2032 | Thu 1 Jan                 | 11 Feb  | 26 Mar   | 29 Mar     | Sun 23 May → **Mon 24 May** | Sun 1 Aug → **Mon 2 Aug** | Fri 6 Aug                 | 18 Oct  | Sat 25 Dec                  | Sun 26 Dec (hint)                      |
| 2033 | **Sat 1 Jan** (stays)     | 2 Mar   | 15 Apr   | 18 Apr     | Mon 23 May                  | Mon 1 Aug                 | **Sat 6 Aug** (stays)     | 17 Oct  | Sun 25 Dec → **Mon 26 Dec** | → **Tue 27 Dec**                       |
| 2034 | Sun 1 Jan → **Mon 2 Jan** | …       | …        | …          | …                           | …                         | …                         | …       | …                           | …                                      |

PR A's unit tests pin every cell of this table. The 2034 row checks only the Sunday New Year rule.

### 4.3 What the rules don't decide

- **Gazette notices.** The Minister can add a day (2021) or confirm the dates each year. The app can't know these, so admins enter them (H2, section 7).
- **School-only closures** (a sports day, a storm) stay `institution_specific`, as today.
- **Other countries.** The rule table has room for a country key, but only Jamaica ships (section 15).

## 5. Firebase impact

| Item        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collections | **None new.** Holidays stay in `institutions/{id}/nonSchoolDays`.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Doc shape   | Three optional fields are added to `NonSchoolDayDocument` (section 6.2). Old docs without them keep working.                                                                                                                                                                                                                                                                                                                                                                                                            |
| Doc ids     | New public-holiday docs get a fixed id, `ph_{academicYearId}_{key}` (with `_2` for the second Christmas-on-Sunday day). Refresh can then add only what is missing, with no duplicates. Existing auto-id docs are left as they are and matched by date and name.                                                                                                                                                                                                                                                         |
| Rules       | The nested `nonSchoolDays` match gains field checks (section 6.4). The legacy flat `nonSchoolDays` match is removed if nothing reads it. **Rules deploy before the app** (PR B).                                                                                                                                                                                                                                                                                                                                        |
| Indexes     | **None.** Every query is equality-only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Reads       | No new listener. Holidays arrive in the calendar hook's existing cached query (10-minute stale time, persisted to sessionStorage, offline copies for staff). Replacing the week calendar (H4) **removes** its live `onSnapshot` listeners, one per teacher or class. `ManagementView`'s extra listener becomes a one-off read that is refetched after each save. The custom-mode query, today `isActive == true` across every year, is limited to the active blocks' year ids (`in`, 30 at a time) so it stops growing. |
| Writes      | About ten docs per year or block per school, written once in the same batch as the year or block. Refresh writes only missing docs.                                                                                                                                                                                                                                                                                                                                                                                     |
| Rebuilds    | Stay a manual admin action (H5): a rebuild reads a term's registers, so it must never run by itself.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| H6 check    | Before saving a holiday on a past or present date, one `getDocs` with `limit(1)` checks whether any register exists for that date. That is one read, only when an admin saves.                                                                                                                                                                                                                                                                                                                                          |

**Verdict:** well inside the Spark plan. The net effect on reads is a small saving.

## 6. Data and rules

### 6.1 One rule module

**`src/lib/publicHolidays.ts`** replaces `src/lib/holidays.ts`. It is pure and has no Firebase imports.

```ts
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
  name: string; // "National Labour Day", or "National Labour Day (observed)" when moved
  statutoryDate: string; // YYYY-MM-DD
  observedDate: string; // YYYY-MM-DD, the day off
  moved: boolean;
}

/** Jamaica's public holidays observed in a calendar year (section 4). */
export function publicHolidaysFor(year: number): PublicHoliday[];
/** The observed holidays between two dates, inclusive, across calendar years. */
export function publicHolidaysBetween(
  startIso: string,
  endIso: string,
): PublicHoliday[];
/** True in a year when Christmas is a Saturday, so Boxing Day falls on a Sunday (the section 4.1 hint). */
export function boxingDayOnSunday(year: number): boolean;
```

- **Dates are ISO strings built from numbers in UTC.** There is no `new Date()` with local time and no `toISOString()` on a local date, which fixes D-2.
- **The rule table is data:** `{ key, name, rule }`, where `rule` is `fixed(month, day, movesFrom)`, `easter(offset)` or `nthWeekday(month, weekday, n)`. One function handles Christmas and Boxing Day.
- **`scripts/seedDemoPrimaryLogic.mjs`** keeps its own copy, because Node scripts can't import TypeScript. The parity test is extended to compare observed dates for 2026 to 2034.

**`src/lib/isoDate.ts`:** the one set of date helpers, all on `YYYY-MM-DD` strings:

- `todayIso()` in **local** time (fixes D-3);
- `addDaysIso`, `weekdayOfIso`, `mondayOfIso`, `isoFromParts`, `inRangeIso`.

Existing helpers move onto it a file at a time (section 12).

**`src/lib/nonSchoolDays.ts`:**

- `indexNonSchoolDays(days)` returns `(iso) => { reason, source, holidayKey } | null`. It expands ranges once and skips inactive docs.
- It replaces the four range checks: `attendanceCalendar.isNonSchoolDay`, `scheduleCalendar.rangeOf`, `useClassTimetable.nonSchoolRange` and the inline check in `lessonPlanDates.ts`.

### 6.2 Doc shape

```ts
export type NonSchoolDayDocument = {
  // unchanged: institutionId, academicYearId, type, date?, startDate?, endDate?, reason, source, isActive, createdAt
  holidayKey?: HolidayKey; // public holidays from the rules; absent on ones an admin added by hand
  statutoryDate?: string; // only when the observed date differs
  editedByAdmin?: boolean; // set when an admin changes the date or name; Refresh never touches these
};
```

- Public holidays are always `type: 'single'`.
- `reason` holds the holiday's name, as today, so older clients and the mobile app keep showing it.

### 6.3 Writes (`src/lib/academicCalendarSave.ts`)

| Function                                  | Change                                                                                                                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createAcademicYear`                      | Writes the reviewed holidays **in the same batch** as the year and terms, with fixed ids (fixes S-1).                                                                           |
| `saveDraftYear`                           | Keeps delete-and-recreate. Unticked holidays are kept as `isActive: false` docs instead of being dropped, so they can be ticked again (fixes S-3).                              |
| `createNextYearDraft`                     | Fills the draft's holidays from `publicHolidaysBetween`, all ticked, plus the default terms (fixes S-2).                                                                        |
| `createTimeBlock`                         | Takes the reviewed holidays and writes them in the block's batch (H3).                                                                                                          |
| `refreshPublicHolidays(scope)` **(new)**  | Computes the scope's holidays and creates any that are missing, by fixed id or by a date-and-name match. It never changes docs with `editedByAdmin`, and returns what it added. |
| `updateNonSchoolDay(id, patch)` **(new)** | Edits the date, name or range and sets `editedByAdmin` on public holidays.                                                                                                      |
| `deleteNonSchoolDay(id)` **(new)**        | Deletes after a confirm dialog.                                                                                                                                                 |
| `addNonSchoolDay`                         | Gains a "This is a public holiday" choice (`source: 'public_holiday'`, no `holidayKey`), for gazette days (fixes S-4).                                                          |

Every write invalidates the same cache prefixes as today.

### 6.4 Rules (`firestore.rules`, nested `nonSchoolDays`)

Create and update also check:

- `source` is `public_holiday` or `institution_specific`;
- `type` is `single` with a `date`, or `range` with `startDate` and `endDate`;
- dates match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`;
- `reason` is a string of 1 to 100 characters;
- `isActive` is a bool;
- the optional fields are the right types: `holidayKey` a string of 32 or fewer, `statutoryDate` a date string, `editedByAdmin` a bool;
- no keys outside the allowed set (`keys().hasOnly`).

Read and delete are unchanged: anyone in the school reads; `institution_admin` writes and deletes; the super admin reads through the collection-group rule.

**Deploy order:** rules first, then the app. Today's app already writes only allowed fields, so the new rules don't break it.

## 7. Set-up and management

### 7.1 Standard mode: year wizard

- Step 4 ("Public holidays") lists `publicHolidaysBetween(yearStart, yearEnd)`, sorted by date.
- A moved holiday shows both dates: "National Labour Day (observed) Mon 25 May 2026, statutory date Sat 23 May".
- Each row keeps its tick box and date edit. The "review every row" rule stays.
- A new **Add a holiday** row covers a gazette day.
- On a Christmas-on-Saturday year, the section 4.1 hint shows under Boxing Day.
- The holiday step is one shared component (`HolidayReviewList`), used by the year wizard and the time-block wizard (section 7.3).

### 7.2 Standard mode: draft rollover

- A rolled-over draft now has its holidays and default terms (S-2).
- `DraftYearConfirmation` lists them, so "Confirm and Activate" never activates an empty year.
- The "Easter shifts each year" warning becomes a line of text naming that year's Easter dates.

### 7.3 Custom mode: time blocks (H3)

- `CustomTimeBlockWizard` and `QuickTimeBlockModal` gain the holiday step: the public holidays inside the block's dates, all ticked, reviewed the same way.
- The "add later" text is replaced.
- `CustomTimeBlocksSummaryView` gains a **Days off** button per block that opens the manager (section 7.4) for that block's `academicYearId`.
- Overlapping blocks each hold their own copy of a holiday. That is harmless, because every check asks "is any active non-school day on this date".
- A block's dates can't be edited today (`EditTimeBlockDaysModal` changes its session days only). If date editing is added later, it must offer a refresh for the new range.

### 7.4 The non-school-days manager

`NonSchoolDaysSection` becomes the manager for one scope (a year or a block), shown in `ManagementView` and from each custom block.

- **One list, sorted by date** (fixes S-5), with a filter: All, Public holidays, School closures.
- Each row shows the date (and range), the name, the source, an "Observed" or "Edited" tag, and Active or Off.
- **Row actions:** Edit, Turn off or Turn on, Delete. Only the institution admin sees them; the spectator sees the list read-only.
- **Header actions:**
  - **Add a day off** (school closure or public holiday);
  - **Refresh public holidays**, which reports what it added: "Added 2 holidays: …", or "Nothing to add".
- **Christmas-on-Saturday hint** (section 4.1) on years that have one.
- **H5 notice:** after a change that touches a term with saved attendance, a notice reads "Attendance percentages for Term 2 now count different days. Rebuild them in Rebuild Summaries." with a link. It stays until dismissed for that term.
- **H6 warning:** saving a holiday on a date that has saved registers asks first: "Registers were taken on Mon 25 May 2026. They will be kept but stop counting. Make it a holiday?" with Cancel and Make it a holiday.
- **Empty state:** "No days off yet. Refresh public holidays to add this year's."

## 8. How each calendar shows holidays

**One marker, everywhere:**

- the word "Holiday", or the holiday's name where there's room;
- a small icon (lucide `PartyPopper` or `Flag`, `aria-hidden`);
- a tint that is never the only signal;
- the full name in the accessible name.

Labels come from one helper, `nonSchoolLabel(entry)` in `lib/nonSchoolDays.ts`, so every calendar uses the same words: "Public holiday: National Labour Day (observed)" or "School closed: Sports Day".

| Calendar                                                                                               | Who sees it                                               | Change                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule page (`ScheduleWeekGrid`, `ScheduleDayChips`, `ScheduleDayList`)                              | everyone                                                  | Already names holidays. It adds the icon and "(observed)", and uses the shared label.                                                                                                                                                                                               |
| Month calendar: `MiniCalendar` (student, parent, senior teacher) and `CalendarCard` (admin, spectator) | everyone                                                  | **Merged into one `MonthCalendar`** with optional class-day marks. Holiday tiles get a class, the icon and sr-only text (", public holiday: …"). It gains a legend (Today, Class day, Holiday) and an **Upcoming days off** list below the calendar: the next three, as plain text. |
| Dashboard week calendar (`BigCalender.tsx`)                                                            | regular and senior teachers, parents, teacher detail page | **Replaced** by the Schedule week grid in a compact dashboard mode (H4), with a link to the full Schedule page. Removes `react-big-calendar`, `moment`, their `.rbc-*` CSS in `index.css` and the dead code.                                                                        |
| General register header (`attendance/general/RegisterGrid.tsx`)                                        | admins, teachers                                          | A holiday column shows "Holiday" under the date, with the name in its accessible label and a `title`. Its cells stay disabled.                                                                                                                                                      |
| Subject register                                                                                       | teachers                                                  | A date dropped because it's a holiday appears in a line above the grid: "No lesson on Mon 25 May: National Labour Day (observed)".                                                                                                                                                  |
| Lesson-plan date warnings (`lessonPlanDates.ts`)                                                       | teachers, admins                                          | Already warns. Uses the shared label, and works in custom mode once blocks have holidays.                                                                                                                                                                                           |
| Academic Calendar page                                                                                 | admins, spectator                                         | The manager (section 7.4). It stays a list, not a grid.                                                                                                                                                                                                                             |
| Overdue-register count (`useOverdueRegisterCount`)                                                     | admin, spectator Home                                     | Counts only school days (`isSchoolDay`), and works in custom mode (V-4).                                                                                                                                                                                                            |
| Attendance summary grid (`attendanceGridsheet.ts`)                                                     | admins                                                    | Hides marks on active non-school days (H6, V-5) and shows the day as a holiday column.                                                                                                                                                                                              |
| Native date inputs (exams, assignments, results, gradebook, disciplinary)                              | staff                                                     | No change. A soft warning under the field when the picked date is a holiday is listed in BACKLOG (section 15).                                                                                                                                                                      |

## 9. Who can do what

| Role                            | Sees holidays                                                                           | Manages holidays                                                     |
| ------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| super_admin                     | Through the collection-group read; no dashboard calendar today                          | No (rules: `isAdmin()` is institution_admin only)                    |
| institution_admin               | Everywhere in section 8                                                                 | Yes: review, add, edit, turn off, delete, refresh, per year or block |
| spectator                       | Everywhere the admin does                                                               | Read-only list; no actions rendered                                  |
| senior_teacher, regular_teacher | Schedule, registers, lesson-plan warnings, month calendar (senior), dashboard week grid | No                                                                   |
| student                         | Schedule, month calendar, upcoming list                                                 | No                                                                   |
| parent                          | Schedule (per child), month calendar, dashboard week grid, upcoming list                | No                                                                   |

## 10. Accessibility and UX contract

- **Not by colour alone:** every holiday mark has text (visible or sr-only) and an icon, and tints meet 3:1 non-text contrast. Text meets 4.5:1 in light and dark mode; check the tint's dark-mode variant with the existing slate scale.
- **States stay distinct:** default, hover, focus-visible (the existing ring), today (`aria-current="date"`), selected, class day, holiday and disabled each look different. A holiday that is also today shows both.
- **Screen readers:**
  - month tiles read "Monday 25 May 2026, public holiday: National Labour Day (observed)";
  - register headers carry the name in `aria-label`;
  - the upcoming list is a plain `<ul>`;
  - the manager's notices use `role="status"`, and its errors use `role="alert"`.
- **Keyboard:** react-calendar tiles stay buttons with arrow navigation. Every manager action is a real button. The confirm dialogs use `DialogShell` (top layer, focus trapped and returned).
- **Loading, error and success:**
  - skeletons for the month calendar, the week grid and the manager list (the existing skeleton classes);
  - an error panel with **Try again** when the calendar query fails or times out;
  - a success toast after each save;
  - buttons disabled with "Saving…" while a write runs.
- **Motion:** nothing new animates. Any transition sits behind `motion-safe:` and the global `prefers-reduced-motion` rule.
- **Phones first:**
  - the manager list stacks to cards below `md`;
  - actions are 44 px targets;
  - the month calendar keeps its previous and next buttons;
  - swiping between months is added only for `(pointer: coarse)`, never as the only way.
- **Sizing:** text and spacing use rem units and Tailwind's responsive sizes (no fixed pixel fonts), so the calendars scale from the narrowest phone to wide monitors and TVs. The month grid caps its width and centres on very wide screens.
- **Without JavaScript:** the app needs JavaScript. `index.html` already has a `<noscript>` notice (pinned by `noscriptNotice.test.ts`); no change.

## 11. Pre-existing logic this touches

| Area                    | Files                                                                                          | What must stay true                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| School-day rule         | `attendanceCalendar.ts`                                                                        | `isSchoolDay` and `countExpectedSessions` give the same results for the same stored docs. Only the range check moves to `nonSchoolDays.ts`.   |
| Attendance rates        | `attendanceSummaryUtils.ts`, `outboxSender.ts`, the rebuild page, `importAttendanceRebuild.ts` | Rates change only when stored holidays change; the rebuild page brings old summaries in line (H5).                                            |
| Report cards            | `generateReportCard.ts`                                                                        | Reads `totalExpectedSessions` from the summary; no change.                                                                                    |
| Registers               | `generalAttendanceLogic.ts`, `subjectAttendanceLogic.ts`, the scope hooks                      | Holiday cells stay locked. Offline prefetch (`todaysRegisters.ts`) still ignores holidays on purpose.                                         |
| Schedule and next class | `lib/schedule/*`, `nextClass.ts`, `useClassTimetable.ts`, `useClassDays.ts`                    | Same days off, shared label.                                                                                                                  |
| Lesson plans            | `lessonPlanDates.ts`, `usePlanTiming.ts`                                                       | Same warnings; now present in custom mode.                                                                                                    |
| Offline                 | `workingCopyReads.ts`, `queryPersistence.ts`                                                   | `nonSchoolDays` stays on the persisted allow-list; the query key changes only in custom mode (year ids), so the offline copy is rebuilt once. |
| Seeds                   | `seedDemoPrimaryLogic.mjs`, `seed-bulk-institution.mjs`                                        | The demo seed writes observed dates with fixed ids; the bulk seed still writes none.                                                          |
| Tours                   | `calendarTourTargets.test.ts`, Schedule tour                                                   | No tour target is removed. The dashboard tours that point at the week calendar move to the new grid's id (PR D).                              |

## 12. Code cohesion and clean-up

**Done as part of the PRs:**

- one rule module, one date-helper module, one non-school-day index and one label helper (section 6.1);
- the duplicates move onto them, a file at a time:
  - seven or more `toISO`, `isoOf` and `isoDate` helpers;
  - three `addDays` versions;
  - the weekday-of and Monday-of helpers;
  - four range checks;
- `MiniCalendar` and `CalendarCard` merge into `MonthCalendar`;
- the two `WeekNavigator.tsx` copies (general and subject registers) merge into one;
- `useSchedulePage.ts` and `usePlanTiming.ts` share one `calendarInputFrom` call through a small hook;
- `BigCalender.tsx`, `moment`, `react-big-calendar` and their CSS are deleted (PR D);
- `EventCalendar.tsx` (mock data, senior teacher only) is replaced by the upcoming-days list.

**Lazy loading:**

- `react-calendar` and its CSS move out of the global `index.css` into the `MonthCalendar` chunk;
- the week grid already loads with the dashboard page, and loses `moment`;
- `bundleBoundaries.test.ts` keeps react-calendar out of the first page load, and drops the react-big-calendar and moment entries once they're removed.

**Comments:** each new module opens with a short header saying what it owns and what it doesn't. `publicHolidays.ts` names the Act and section 4 of this spec.

**Logged, not fixed here:**

- `TermForm.tsx:46` creates terms with no `academicYearId`;
- the super admin has no holiday view;
- see section 15.

## 13. Pull requests

| PR                             | Contents                                                                                                                                                                                                                                                                                        | Bump  | Deploy                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------- |
| Docs                           | This spec, plus a BACKLOG entry for its deferred items.                                                                                                                                                                                                                                         | none  | none                                                  |
| **A: rules and dates**         | `publicHolidays.ts` replaces `holidays.ts`; `isoDate.ts` and `nonSchoolDays.ts`; D-2, D-3 and D-4 fixed; the existing helpers move onto the new modules; the test table (section 4.2); the seed parity test extended; the wizard shows observed dates.                                          | patch | none                                                  |
| **B: set-up and management**   | Rules field checks; doc fields and fixed ids; atomic writes; draft holidays; Refresh, Edit, Delete and Add-as-public-holiday; the shared `HolidayReviewList`; the custom block holiday step and per-block manager; the H5 notice and H6 warning; the custom-mode query limited to active years. | minor | `firebase deploy --only firestore:rules` before merge |
| **C: calendars show holidays** | `MonthCalendar` with the marker, legend and upcoming list; register header labels; the subject-register note; the overdue count; the gridsheet fix; the shared label on Schedule and lesson plans; react-calendar CSS moved out of `index.css`.                                                 | minor | none                                                  |
| **D: week calendar**           | The compact Schedule week grid on the teacher and parent dashboards and the teacher detail page; `BigCalender.tsx`, `EventCalendar.tsx`, `moment`, `react-big-calendar` and the `.rbc-*` CSS removed; tours moved.                                                                              | minor | none                                                  |

Each PR follows CONTRIBUTING.md: signed commits, `SMS-<n> | <Kind>: <Title>`, the version bump agreed with the owner, and CHANGELOG bullets.

**Existing schools after PR B:** their stored holidays are not changed automatically. The first time an admin opens the manager, a notice says: "Public holidays can now move to Monday when they fall on a weekend. Refresh public holidays to add any that are missing." Refresh adds the observed Mondays, such as Mon 24 May 2027. It doesn't remove the old Saturday or Sunday docs, which are harmless because those days are not school days.

## 14. Test plan

**Unit (Vitest):**

- **`publicHolidays.test.ts`:**
  - every cell of the section 4.2 table, 2026 to 2034;
  - Easter for known years;
  - Ash Wednesday always between 4 February and 10 March for 1900 to 2100;
  - `publicHolidaysBetween` across a September-to-July year;
  - `boxingDayOnSunday`.
- **`isoDate.test.ts`:**
  - `todayIso()` at 23:30 local is still today;
  - the helpers never shift a day, tested with a mocked time zone, east and west of UTC.
- **`nonSchoolDays.test.ts`:** singles, ranges, inactive docs skipped, overlapping scopes, labels.
- **`academicCalendarSave` tests:**
  - atomic batch contents;
  - fixed ids;
  - refresh adds only the missing holidays and skips `editedByAdmin`;
  - draft rollover has holidays and terms.
- **Regression:**
  - `attendanceCalendar` (`countExpectedSessions` with an observed Monday);
  - the overdue count on a weekend and a holiday;
  - the gridsheet hiding marks on a holiday.
- **Seed parity:** the app's rules and the seed's copy give the same observed dates for 2026 to 2034.
- **Rules (`npm run test:rules`, the Firestore emulator):**
  - a valid public-holiday doc is accepted;
  - a bad `source`, a bad date format, a 101-character `reason` or an unknown key is rejected;
  - a teacher can't write.

**e2e against production** (owner's OK, only the specs named):

- the Academic Calendar manager: refresh, add, edit, turn off and delete, using a QA institution scope that is cleaned up afterwards;
- `32-schedule-week` (holiday shown);
- the month calendar's holiday tile and upcoming list for a student;
- the register's holiday header;
- in PR D, the teacher and parent dashboards' week grid.

**By hand on the Vercel preview:**

- a screen reader on a holiday tile and a register header;
- dark mode contrast;
- a phone in portrait;
- reduced motion.

## 15. BACKLOG (deferred by decision)

- **Platform-wide holiday list for gazette notices** (H2 chose per school).
- **Other countries' holidays** (a country key on the institution).
- **A holiday warning on every date input** (exams, assignments, results, gradebook, disciplinary).
- **Automatic summary rebuilds after a holiday change** (H5 chose a prompt).
- **A super-admin holiday view across schools.**
- **Terms created by `TermForm` without an academic year.**

## 16. Documentation to update

| Doc                                                          | Change                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/attendance/ATTENDANCE_REGISTER_SPEC.md`                | §2.4 (draft holidays), §2.6 (observed rules: point here), §10.1 (remove the copy of `holidays.ts`, point to `publicHolidays.ts`), §12.2 (multi-country stays deferred). Dated notes.                                          |
| `docs/attendance/ATTENDANCE_REGISTER_IMPLEMENTATION_PLAN.md` | Lines 161 and 405: dated notes.                                                                                                                                                                                               |
| `docs/attendance/ATTENDANCE_SUMMARY_REGISTER_SPEC.md`        | A holiday column hides marks (H6).                                                                                                                                                                                            |
| `docs/miscellaneous-specs/CUSTOM_CALENDAR_MODE_SPEC.md`      | Blocks get holidays and a manager (H3).                                                                                                                                                                                       |
| `docs/miscellaneous-specs/SCHEDULE_PAGE_REDESIGN_SPEC.md`    | D7: the dashboards now use the week grid (H4).                                                                                                                                                                                |
| `docs/miscellaneous-specs/BIGCALENDAR_AND_SKELETON_SPEC.md`  | Top note: replaced in PR D.                                                                                                                                                                                                   |
| `docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md`      | L5 warnings now work in custom mode.                                                                                                                                                                                          |
| `docs/guides/USER_GUIDE.md`                                  | §2.11 rewritten (the manager, Refresh, gazette days, custom blocks); the student and parent sections (lines 885 and 985) describe the holiday tiles and upcoming list; the teacher dashboard sections describe the week grid. |
| `docs/BACKLOG.md`                                            | Line 191 (replace react-big-calendar) closed in PR D; section 15 items added.                                                                                                                                                 |
| `docs/ISSUES_AND_GAPS.md`                                    | Dated notes where it describes holidays and the mini calendars.                                                                                                                                                               |
| `docs/seed/DEMO_PRIMARY_SCHOOL_SEED.md`                      | Observed dates and fixed ids.                                                                                                                                                                                                 |
| `CHANGELOG.md`                                               | Bullets per PR, plain words.                                                                                                                                                                                                  |
| In-code comments                                             | Module headers (section 12); the rules block explains each field check.                                                                                                                                                       |
