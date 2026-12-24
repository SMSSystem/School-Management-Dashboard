# Public Holidays: Spec

> **Status (2026-12-11): A1 to C2 merged; D built.** This spec merged as SMS-074 (#163) on 2026-12-08. The owner made decisions H1–H8 (section 2) on 2026-12-05 and H9–H11 on 2026-12-09. Four code pull requests follow (section 13).
> **Base:** written against app v2.82.1 and reviewed against v2.86.0 on 2026-12-09. No holiday, calendar or date file changed between those versions. Where this spec says "today", it means the app as of v2.86.0.
> **Review 2026-12-09:**
>
> - added decisions H9–H11;
> - corrected the doc ids (no `_2`, calendar year added) and the legacy-doc match (by date, not name);
> - the H6 check is two reads, not one;
> - completed the lists of "today" sites, range checks, date helpers, consumers and date inputs;
> - filled in the 2034 row;
> - added the mobile app section (6.5), the rules field set and the H11 notice field;
> - moved the BACKLOG entries, which the docs pull request did not add, into PR A.
> - later the same day, while planning PR A: PR A split into A1 and A2 (section 13), and "today" set to Jamaica's clock (section 6.1).
- A1 merged as SMS-080 (#169, v2.86.1). A2 built the same day (section 13): `nonSchoolLabel` moved to PR C, and `holidayKey` joins the index in PR B, when the field exists.
> - A2 merged as SMS-081 (#170, v2.86.2). **PR B split** (owner, 2026-12-10) into B1 (built 2026-12-10) and B2; the legacy top-level `nonSchoolDays` rules match stays until the mobile developer confirms (BACKLOG); the production field check is the committed read-only `scripts/non-school-days-report.mjs`.
> - B1 merged as SMS-086 (#175, v2.88.0) on 2026-12-10, with its rules deployed. **PR B2 split** (owner, 2026-12-10) into B2a (built 2026-12-10: the review list, the draft read-back and custom blocks; no rules change) and B2b (H5, H6 and H11). The H11 type check in the rules is skipped (section 6.4); the custom block manager opens in a dialog; tour steps wait for a later tours PR (BACKLOG). B2a merged as SMS-087 (#176, v2.89.0) on 2026-12-10. **B2b** (owner, 2026-12-10): Refresh is checked for registers too (its additions on past dates); the H5 check reads general registers only, one `limit(1)` read per term, because summaries are rebuilt from them alone; the notice also shows on the Rebuild Summaries page, which clears every marked term after a finished rebuild. B2b merged as SMS-088 (#177, v2.90.0) on 2026-12-10. **PR C split** (owner, 2026-12-10) into C1 (the shared label, one `MonthCalendar`, Schedule and lesson-plan words, the CSS move) and C2 (register headers, the subject-register note, the overdue count with custom meeting patterns, the gridsheet). Icons: `PartyPopper` for public holidays and `DoorClosed` for school closures; two tints; the key lists both kinds; the upcoming list shows both.
>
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
- **D-3:** "Today" comes from UTC (`new Date().toISOString()`), so after 7 pm in Jamaica it is tomorrow. The sites found on 2026-12-09:
  - `new Date().toISOString().slice(0, 10)` or the same through a variable: `academicCalendarSave.ts` (lines 126, 222, 316), `useInstitutionAcademicCalendar.ts`, `ManagementView.tsx`, `useOverdueRegisterCount.ts`, `academic-calendar/index.tsx`, `useMyAttendance.ts`, `senior-teacher/index.tsx`;
  - `toISO(new Date())` with a UTC `toISO`: the general and subject attendance pages, `QuickTimeBlockModal.tsx`, `AttendanceChart.tsx`, `AttendanceScopeModal.tsx`, `PlanReflection.tsx`, `lesson-plans/outdated/index.tsx`, `prefetchRegisters.ts`.
  - PR A1 searched again before it started (`toISOString()` near `slice(0, 10)` or `split('T')`), because the list may grow.
- **D-4:** The names "National Heroes Day" and "National Labour Day" lack the apostrophe the law uses ("National Heroes' Day").

**Set-up:**

- **S-1:** `createAcademicYear` writes holidays one `addDoc` at a time, **before** the year's batch. A failure part-way leaves holidays pointing at a year that does not exist.
- **S-2:** `createNextYearDraft` makes a bare draft year, with no terms and no holidays (`nextYearDraftFor` in `academicCalendarLogic.ts` builds only the year doc). "Confirm and Activate" in `DraftYearConfirmation.tsx` can activate it that way. `ATTENDANCE_REGISTER_SPEC.md` §2.4 and the implementation plan say the draft gets holidays; the code never did.
- **S-3:** When a draft is edited again, a holiday the admin unticked earlier is gone and cannot be brought back.
- **S-4:** After set-up, a holiday can only be switched off. It cannot be edited, deleted, or added again as a public holiday (`addNonSchoolDay` always writes `institution_specific`).
- **S-5:** The list in `NonSchoolDaysSection` is not sorted. It shows Firestore's document-id order, which is effectively random for auto ids.
- **S-6:** Holiday docs have two id schemes: the app uses auto ids, and the demo seed uses `nsd_{date}` (`seedDemoPrimaryLogic.mjs`). Neither lets Refresh tell which holiday a doc is.

**Custom Calendar:**

- **C-1** (fixed in PR B2a, v2.89.0): Time blocks get no holidays. `CustomTimeBlockWizard.tsx` says holidays can be added "later from the management view", but `ManagementView` is never shown in custom mode, and no screen can add a non-school day to a block.

**Calendars:**

- **V-1:** The month calendars (`MiniCalendar`, `CalendarCard`, react-calendar) do not mark holidays.
- **V-2:** The dashboard week calendar (`src/components/BigCalender.tsx`, react-big-calendar + moment) does not mark holidays. It also:
  - shows only the current week, with the date row hidden;
  - opens live listeners;
  - carries dead code.

  Fixed in PR D (2026-12-11): the dashboards show the Schedule week grid (`schedule/DashboardWeek.tsx`).
- **V-3:** The general register greys a holiday column with no reason given, so the meaning is carried by colour alone. The subject register silently leaves the date out.
- **V-4:** `useOverdueRegisterCount` reads neither `schoolWeekDays` nor the non-school days, so it counts weekends and holidays as overdue registers. It returns 0 in custom mode, because it stops when there is no `activeTerm`, and custom mode never has one.
- **V-5:** `attendanceGridsheet.ts` takes no non-school-day input at all. A register taken on a date later made a holiday still shows its marks while the rate leaves the day out, so a rate can pass 100%. The fix has to pass the days in from the caller.

**Found while building PR A1 (2026-12-09):**

- `AttendanceScopeModal` (the attendance PDF's "Current week") mixed the device's weekday with a UTC date, so after 7 pm in Jamaica the week started on Tuesday.
- `prefetchRegisters.ts` (offline register copies) also took "today" and its week from UTC.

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
| H9  | (2026-12-09) **Holidays filled in from the rules are turned off or edited, never deleted.** Delete is only for days an admin added by hand. Refresh finds a turned-off holiday and leaves it off, so a holiday the school doesn't take never comes back by itself.                                                                                         |
| H10 | (2026-12-09) **Refresh tidies old weekend entries.** When it adds an observed weekday (for example Mon 25 May 2026), it turns off the school's old entry on the statutory weekend date (Sat 23 May), unless an admin edited that entry, and its report says what it turned off. Nothing is deleted.                                                        |
| H11 | (2026-12-09) **The H5 rebuild notice is dismissed for the whole school.** The flag lives on the term (or the time block's term) doc, so every admin sees the same state (section 7.4).                                                                                                                                                                     |

## 3. Terminology (also for code comments)

| Term               | Meaning                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public holiday** | A day named in the Holidays (Public General) Act or appointed by the Minister's notice. Stored with `source: 'public_holiday'`.                                                                   |
| **Statutory date** | The date the Act names before any weekend rule, for example 23 May for Labour Day.                                                                                                                |
| **Observed date**  | The day off actually taken, after the weekend rule, for example Monday 25 May 2026. It is the date stored and counted.                                                                            |
| **Non-school day** | Any stored day off: a public holiday or a school's own closure (`institution_specific`).                                                                                                          |
| **Scope**          | What a non-school day belongs to: an academic year in standard mode, or a time block (its year doc) in custom mode. Stored as `academicYearId`.                                                   |
| **Refresh**        | Recomputing a scope's public holidays from the rules, adding the missing ones and turning off old weekend entries they replace (H10), without touching any holiday an admin edited or turned off. |
| **Turn off**       | Setting `isActive: false`. The day stops counting but stays in the list and can be turned on again. The only way to remove a holiday from the rules (H9).                                         |

Since session changes PR SC-B1, a time block made shorter keeps its holidays from the rules stored outside its new dates (H9): they stop counting there, and count again if the block grows back over them (SESSION_CHANGES_SPEC.md 6.1). Days an admin added may be deleted with the date change. Since SC-B2, deleting a custom time block's term deletes its year doc and every day off of that year, holidays from the rules included, in one batch: the rules allow a holiday from the rules to go only when its year is gone after the same write (SESSION_CHANGES_SPEC.md SC24), so H9 holds while the year exists.

Use "public holiday" in the UI, never "bank holiday" or "stat holiday". "Non-school day" stays the name of the wider list.

## 4. The holiday rules

### 4.1 The law

The ten holidays and their weekend rules come from the Schedule to Jamaica's **Holidays (Public General) Act**. The Minister may also appoint a day by notice in the _Gazette_.

The official text is at [laws.moj.gov.jm](https://laws.moj.gov.jm/library/statute/the-holidays-public-general-act/download). It could not be fetched when this spec was written, nor again on 2026-12-09 (certificate error, on both the download and the page). The rules below therefore come from these sources. **Before PR A1 merges, the owner checks them against the Schedule in a browser.**

- [Gleaner, "When a public holiday falls on a Saturday" (2020)](https://jamaica-gleaner.com/article/news/20200112/legal-scoop-when-public-holiday-falls-saturday);
- [Observer, Boxing Day observed on Monday 27 December 2021](https://jamaicaobserver.com/2021/12/13/boxing-day-to-be-observed-on-monday-december-27);
- [JIS, "Monday, December 27 is a Public Holiday"](https://jis.gov.jm/monday-december-27-is-a-public-holiday-2/);
- [Observer, "Monday, August 8 is a normal work day" (2022)](https://jamaicaobserver.com/2022/08/05/monday-august-8-is-a-normal-work-day-says-labour-ministry);
- [OfficeHolidays, Jamaica](https://www.officeholidays.com/countries/jamaica);
- [PwC Jamaica office calendar](https://www.pwc.com/jm/en/about-us/calendar.html);
- [Gleaner commentary, 31 July 2026](https://jamaica-gleaner.com/index%2Ephp/article/commentary/20260731/kristen-gyles-weekend-holiday): Emancipation Day 2026 (a Saturday) is taken on the Saturday, and no day was added;
- [timeanddate, Labour Day in Jamaica](https://www.timeanddate.com/holidays/jamaica/labour-day): 2026 observed on Monday 25 May.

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
| 2034 | Sun 1 Jan → **Mon 2 Jan** | 22 Feb  | 7 Apr    | 10 Apr     | Tue 23 May                  | Tue 1 Aug                 | Sun 6 Aug → **Mon 7 Aug** | 16 Oct  | Mon 25 Dec                  | Tue 26 Dec                             |

PR A1's unit tests pin every cell of this table. The dates were recomputed independently on 2026-12-09 and all match.

### 4.3 What the rules don't decide

- **Gazette notices.** The Minister can add a day (2021) or confirm the dates each year. The app can't know these, so admins enter them (H2, section 7).
- **School-only closures** (a sports day, a storm) stay `institution_specific`, as today.
- **Other countries.** The rule table has room for a country key, but only Jamaica ships (section 15).

## 5. Firebase impact

| Item        | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Collections | **None new.** Holidays stay in `institutions/{id}/nonSchoolDays`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Doc shape   | Three optional fields are added to `NonSchoolDayDocument` (section 6.2). Old docs without them keep working.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Doc ids     | New public-holiday docs get a fixed id, `ph_{academicYearId}_{yyyy}_{key}`, where `yyyy` is the calendar year of the statutory date. The year keeps two holidays of the same key apart in a scope longer than 12 months. Christmas-on-Sunday needs no suffix, because its two days are `christmas` and `boxing_day`. Refresh can then add only what is missing, with no duplicates. Existing docs (auto ids, and the demo seed's `nsd_{date}`) are left as they are. They are matched by `source: 'public_holiday'` plus the observed or statutory date, **not by name**, because D-4 renames "National Heroes Day". |
| Rules       | The nested `nonSchoolDays` match gains field checks (section 6.4). The term doc's H11 flag needs no new rule. The legacy flat `match /nonSchoolDays/{dayId}` (about line 924, commented "Still authoritative") is removed: nothing in `src` or `scripts` reads it, but first confirm the mobile app doesn't either (section 6.5). **Rules deploy before the app** (PR B).                                                                                                                                                                                                                                            |
| Indexes     | **None.** Every query is equality-only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Reads       | No new listener. Holidays arrive in the calendar hook's existing cached query (10-minute stale time, persisted to sessionStorage, offline copies for staff). Replacing the week calendar (H4) **removes** its live `onSnapshot` listeners, one per teacher or class. `ManagementView`'s extra listener becomes a one-off read that is refetched after each save. The custom-mode query, today `isActive == true` across every year, is limited to the active blocks' year ids (`in`, 30 at a time) so it stops growing.                                                                                              |
| Writes      | About ten docs per year or block per school, written once in the same batch as the year or block. Refresh writes only missing docs, plus one update per old weekend entry it turns off (H10).                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Rebuilds    | Stay a manual admin action (H5): a rebuild reads a term's registers, so it must never run by itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| H6 check    | Before saving a holiday on a past or present date, two `getDocs` with `limit(1)` check whether a register exists for that date: `generalAttendance` where `date ==` and `subjectAttendance` where `sessionDate ==`. Every register writer sets `submittedAt`, so a register that exists is a submitted one and the check reads existence alone. Future dates are not read, and an edit asks only about the dates it adds (B2b). That is up to two reads, only when an admin saves, with no composite index (single-field equality). A range is checked once per date in it, capped at 31 days.                                                                                                                                            |
| H11 flag    | One write per marked term, in the same batch as the holiday change, only when the change touches a term with general registers; one write when an admin dismisses the notice; one batch after a finished rebuild on Rebuild Summaries, which clears every marked term. An edit that keeps a day's dates (a new name only) marks nothing (B2b). |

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

- `todayIso()` on **Jamaica's** clock (UTC−5, no daylight saving), whatever the device's time zone (fixes D-3). The owner chose this on 2026-12-09 over device-local time: it keeps "today" in step with the register windows and overdue checks, which already use Jamaica's clock (`attendanceWindows.ts`, `subjectAttendanceLogic.ts`). A country setting can change it if a school outside Jamaica ever joins;
- `addDaysIso`, `weekdayOfIso`, `mondayOfIso`, `isoFromParts`, `inRangeIso`.

Existing helpers move onto it a file at a time (section 12). The twelve found on 2026-12-09:

- `toISO` ×4: `AttendanceChart.tsx`, `AttendanceScopeModal.tsx`, `academicCalendarLogic.ts`, `generalAttendanceLogic.ts`, all UTC;
- `isoOf` in `lessonPlanOutdated.ts` (UTC); `isoDate` in `nextClass.ts` (the only local-time one); `toIsoDate` in `dateValue.ts`;
- `addDays` ×3: `holidays.ts`, `generalAttendanceLogic.ts`, `schedule/weekSchedule.ts`;
- `getWeekStart` in `generalAttendanceLogic.ts` and `mondayOf` in `weekSchedule.ts`.

Status after A2 (v2.86.2):

- moved onto `isoDate.ts`: the copies in `AttendanceChart.tsx`, `academicCalendarLogic.ts` and `schedule/weekSchedule.ts`, and the noon-UTC weekday copies (`AttendanceScopeModal.tsx` and `holidays.ts` went in A1);
- kept as thin adapters: `toISO`, `getWeekStart` and `addDays` in `generalAttendanceLogic.ts`, because the register pages hold their week as a `Date` (BACKLOG, "Hold the register week as an ISO date string");
- kept on purpose: `nextClass.isoDate` (reads a Date's local fields, which the Schedule's Jamaica wall clock relies on), `dateValue.toIsoDate` (parses several stored types) and `lessonPlanOutdated.isoOf` (converts instants);
- added: `isIsoDateString`, so a badly stored date is skipped rather than throwing in the helpers.

The seed `.mjs` files keep their own copies.

**`src/lib/nonSchoolDays.ts`:**

- **Built in A2:** `nonSchoolRangeOf(doc)`, `nonSchoolReasonOn(iso, ranges)` and `indexNonSchoolDays(days)`. The index returns the covering range (`start`, `end`, `reason`); `source` and `holidayKey` join it in PR B, when the fields exist. **C1** replaced `nonSchoolReasonOn` with `nonSchoolRangeOn` (the whole covering range, so callers get its kind) and added `nonSchoolLabel`, `nonSchoolLabelInline`, `activeDaysOff` and `upcomingDaysOff`.
- `indexNonSchoolDays(days)` returns `(iso) => { reason, source, holidayKey } | null`. It expands ranges once and **skips inactive docs**. A test pins the skipping, because H9 and H10 make turned-off docs common.
- It replaces the five range checks:
  - `attendanceCalendar.isNonSchoolDay`;
  - `scheduleCalendar.rangeOf`;
  - `useClassTimetable.nonSchoolRange`;
  - `nextClass.ts` (`inRange`);
  - the inline check in `lessonPlanDates.ts`.

  Two of them, `useClassTimetable` and `nextClass`, didn't check `isActive` before A2. They were safe only because the calendar hook loads active days alone; since A2 every check uses the one rule (`isActive === true`).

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

| Function                                  | Change                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createAcademicYear`                      | Writes the reviewed holidays **in the same batch** as the year and terms, with fixed ids (fixes S-1).                                                                                                                                                                                                                                                                     |
| `saveDraftYear`                           | Keeps delete-and-recreate. Unticked holidays are kept as `isActive: false` docs instead of being dropped, so they can be ticked again (fixes S-3).                                                                                                                                                                                                                        |
| `createNextYearDraft`                     | Fills the draft's holidays from `publicHolidaysBetween`, all ticked, plus the default terms (fixes S-2).                                                                                                                                                                                                                                                                  |
| `createTimeBlock`                         | Takes the reviewed holidays and writes them in the block's batch (H3).                                                                                                                                                                                                                                                                                                    |
| `refreshPublicHolidays(scope)` **(new)**  | Computes the scope's holidays and creates any that are missing. A holiday counts as present when a doc has its fixed id, or (for older docs) when a `public_holiday` doc sits on its observed or statutory date, active or not (H9). It turns off old weekend entries (H10). It never changes docs with `editedByAdmin`. It returns what it added and what it turned off. |
| `updateNonSchoolDay(id, patch)` **(new)** | Edits the date, name or range and sets `editedByAdmin` on public holidays.                                                                                                                                                                                                                                                                                                |
| `deleteNonSchoolDay(id)` **(new)**        | Deletes after a confirm dialog, **only for days added by hand** (no `holidayKey`). Rule-filled holidays are turned off instead (H9).                                                                                                                                                                                                                                      |
| `addNonSchoolDay`                         | Gains a "This is a public holiday" choice (`source: 'public_holiday'`, no `holidayKey`), for gazette days (fixes S-4).                                                                                                                                                                                                                                                    |

Every write invalidates the same cache prefixes as today.

### 6.4 Rules (`firestore.rules`, nested `nonSchoolDays`)

Create and update also check:

- `source` is `public_holiday` or `institution_specific`;
- `type` is `single` with a `date`, or `range` with `startDate` and `endDate`;
- dates match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`;
- `reason` is a string of 1 to 100 characters;
- `isActive` is a bool;
- the optional fields are the right types: `holidayKey` a string of 32 or fewer, `statutoryDate` a date string, `editedByAdmin` a bool;
- no keys outside the allowed set (`keys().hasOnly`). The set is exactly what the app writes today, plus the three new fields:

  `institutionId, academicYearId, type, date, startDate, endDate, reason, source, isActive, createdAt, holidayKey, statutoryDate, editedByAdmin`

  Any field PR B adds, such as an `updatedAt`, must be named here too.

Delete is allowed only when the doc has no `holidayKey` (H9), so the rule backs up the UI. Read is unchanged: anyone in the school reads, and the super admin reads through the collection-group rule. Only `institution_admin` writes.

**The term doc (H11):** the flag is `holidayRebuildPending` (bool) on `institutions/{id}/terms/{termId}`. A time block has its own term doc too (`createTimeBlock`), so custom mode works the same way. Today's nested `terms` rule already lets an admin update any field, so **no new rule is needed**. The optional type check (`holidayRebuildPending is bool`) is skipped (owner, 2026-12-10): the app only ever writes `true` or `false`.

**Existing docs:** update rules check the whole doc after the change. So a legacy or seeded doc carrying a field outside the set would block even a Turn off. Before the deploy, PR B runs a read-only check of the production `nonSchoolDays` docs: every field name in use, and the longest `reason`. Any stray field is added to the set or cleaned up first.

**Deploy order:** rules first, then the app. Today's app writes only allowed fields (the add form already caps `reason` at 100), so the new rules don't break it.

**Tests:** `rules-tests/nonSchoolDays.rules.test.ts` (PR B1) covers these checks on the emulator.

### 6.5 The mobile app

The mobile app (Flutter, separate repository, same Firebase project) reads the whole `institutions/{id}/nonSchoolDays` collection (internal handoff docs, `DATA_MODEL.md` and `BUSINESS_RULES.md`). After PR B:

- **It must ignore `isActive: false`.** Turned-off docs become common: unticked holidays (S-3), turned-off ones (H9) and old weekend entries (H10).
- **New optional fields and ids are harmless.** It should treat `reason` as the display name, which is unchanged, and must not rely on doc ids.
- **Observed names end in "(observed)".**
- **Before PR B merges,** the owner sends the mobile developer a short note covering the above. They also confirm the app doesn't read the legacy top-level `nonSchoolDays` collection, which loses its rules match.

## 7. Set-up and management

### 7.1 Standard mode: year wizard

- Step 4 ("Public holidays") lists `publicHolidaysBetween(yearStart, yearEnd)`, sorted by date.
- A moved holiday shows both dates: "National Labour Day (observed) Mon 25 May 2026, statutory date Sat 23 May".
- Each row keeps its tick box and date edit. The "review every row" rule stays.
- A new **Add a holiday** row covers a gazette day.
- On a Christmas-on-Saturday year, the section 4.1 hint shows under Boxing Day.
- The holiday step is one shared component (`HolidayReviewList`), used by the year wizard and the time-block wizard (section 7.3).
- When the dates change, the list is built again from the rules, and Gazette or hand-added days still inside the new dates are kept as they were (B2a, `regenerateHolidayRows`).

### 7.2 Standard mode: draft rollover

- A rolled-over draft now has its holidays and default terms (S-2).
- `DraftYearConfirmation` lists them, so "Confirm and Activate" never activates an empty year.
- The "Easter shifts each year" warning becomes a line of text naming that year's Easter dates.

### 7.3 Custom mode: time blocks (H3)

- `CustomTimeBlockWizard` and `QuickTimeBlockModal` gain the holiday step: the public holidays inside the block's dates, all ticked, reviewed the same way.
- The "add later" text is replaced.
- `CustomTimeBlocksSummaryView` gains a **Days off** button per block that opens the manager (section 7.4) for that block's `academicYearId`.
- Changing a block's dates in the form lists its holidays again, keeping Gazette days added that still fall inside them (as in 7.1).
- Overlapping blocks each hold their own copy of a holiday. That is harmless, because every check asks "is any active non-school day on this date".
- A block's dates can't be edited today (`EditTimeBlockDaysModal` changes its session days only). If date editing is added later, it must offer a refresh for the new range.

### 7.4 The non-school-days manager

`NonSchoolDaysSection` becomes the manager for one scope (a year or a block), shown in `ManagementView` and from each custom block.

- **One list, sorted by date** (fixes S-5), with a filter: All, Public holidays, School closures.
- Each row shows the date (and range), the name, the source, an "Observed" or "Edited" tag, and Active or Off.
- **Row actions:** Edit and Turn off or Turn on for every row. **Delete** appears only on days an admin added by hand; a holiday from the rules has no Delete (H9). Only the institution admin sees the actions; the spectator sees the list read-only.
- **Turned-off rows stay in the list,** greyed with "Off" as text, so a holiday the school doesn't take can be turned back on.
- **Header actions:**
  - **Add a day off** (school closure or public holiday);
  - **Refresh public holidays**, which reports what it changed: "Added 2 holidays: … Turned off 1 old weekend entry: National Labour Day, Sat 23 May 2026." or "Nothing to add".
- **Christmas-on-Saturday hint** (section 4.1) on years that have one.
- **H5 notice:** after a change that touches a term with saved attendance, a notice reads "Attendance percentages for Term 2 now count different days. Rebuild them in Rebuild Summaries." with a link.
  - The change's batch sets `holidayRebuildPending: true` on that term doc (H11).
  - The notice shows to every admin while the flag is true. **Dismiss** sets it false, and so does a finished rebuild of that term on the Rebuild Summaries page.
  - "Touches a term with saved attendance" (B2b): the term overlaps the change's old or new dates and has a general register (`generalAttendance` where `termId ==`, `limit(1)`). Subject registers don't count: summaries are rebuilt from general registers alone. A term already marked is not read again.
  - The Rebuild Summaries page lists the marked terms too, and a finished rebuild clears all of them.
- **H6 warning:** saving a holiday on a date that has saved registers asks first: "Registers were taken on Mon 25 May 2026. They will be kept but stop counting. Make it a holiday?" with Cancel and Make it a holiday.
  - It runs for changes that make a holiday: Add, Edit, Turn on and Refresh's additions (B2b). Cancel leaves the form open. Future dates are not read.
- **Empty state:** "No days off yet. Refresh public holidays to add this year's."

## 8. How each calendar shows holidays

**One marker, everywhere:**

- the word "Holiday", or the holiday's name where there's room;
- a small icon, `aria-hidden`: lucide `PartyPopper` for a public holiday, `DoorClosed` for a school closure (owner, 2026-12-10; `components/DayOffIcon.tsx`);
- a tint that is never the only signal: rose for a public holiday, slate for a closure, with a 3 px bar along the tile's bottom and the icon at 5:1 or more in light and dark mode (C1);
- the full name in the accessible name.

The month calendar's key reads Today, Class day (student and parent), Public holiday and School closed, each with its mark; **Upcoming days off** lists the next three days off of either kind, each once even when overlapping time blocks hold their own copy (C1).

Labels come from one helper, `nonSchoolLabel(range)` in `lib/nonSchoolDays.ts` (added in PR C1; it adds "(observed)" for a moved holiday whose stored name lacks it), so every calendar uses the same words: "Public holiday: National Labour Day (observed)" or "School closed: Sports Day".

| Calendar                                                                                                                                                                                          | Who sees it                                               | Change                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule page (`ScheduleWeekGrid`, `ScheduleDayChips`, `ScheduleDayList`)                                                                                                                         | everyone                                                  | Already names holidays. It adds the icon and "(observed)", and uses the shared label.                                                                                                                                                                                               |
| Month calendar: `MiniCalendar` (student, parent, senior teacher) and `CalendarCard` (admin, spectator)                                                                                            | everyone                                                  | **Merged into one `MonthCalendar`** with optional class-day marks. Holiday tiles get a class, the icon and sr-only text (", public holiday: …"). It gains a legend (Today, Class day, Public holiday, School closed) and an **Upcoming days off** list below the calendar: the next three, as plain text. |
| Dashboard week calendar (`BigCalender.tsx`)                                                                                                                                                       | regular and senior teachers, parents, teacher detail page | **Replaced** by the Schedule week grid in a compact dashboard mode (H4), with a link to the full Schedule page. Removes `react-big-calendar`, `moment`, their `.rbc-*` CSS in `index.css` and the dead code.                                                                        |
| General register header (`attendance/general/RegisterGrid.tsx`)                                                                                                                                   | admins, teachers                                          | A holiday column shows "Holiday" under the date ("Closed" for a closure, each with its icon; C2), with the name in its accessible label and a `title`. Its cells stay disabled.                                                                                                                                                      |
| Subject register                                                                                                                                                                                  | teachers                                                  | A date dropped because it's a holiday appears in a line above the grid, with the day-off icon: "No lesson on Mon May 25. Public holiday: National Labour Day (observed)." (C2, `DayOffSessionsNote`).                                                                                                                                                  |
| Lesson-plan date warnings (`lessonPlanDates.ts`)                                                                                                                                                  | teachers, admins                                          | Already warns. Uses the shared label, and works in custom mode once blocks have holidays.                                                                                                                                                                                           |
| Academic Calendar page                                                                                                                                                                            | admins, spectator                                         | The manager (section 7.4). It stays a list, not a grid.                                                                                                                                                                                                                             |
| Overdue-register count (`useOverdueRegisterCount`)                                                                                                                                                | admin, spectator Home                                     | Counts only school days (`isSchoolDay`), follows each subject's meeting pattern (`isSubjectSessionDay`), and works in custom mode, each class on its own time block (V-4; C2, `lib/overdueRegisterLogic.ts`). It reads once the calendar has loaded. The senior teacher's Home banner follows the same rule for the homeroom class (`isRegisterDay`) and reads nothing on a day off.                                                                                                                                                                                                            |
| Attendance summary grid (`attendanceGridsheet.ts`)                                                                                                                                                | admins                                                    | Hides marks on active non-school days (H6, V-5). The page passes the term's year's days off in (`useTermDaysOff`, the calendar hook's query). A day off with saved registers is one holiday column with the icon and "H"; the PDF, CSV and XLSX show "H" on every day off with the key "H = public holiday or school closed" (C2).                                                                                                                             |
| Native date inputs (exams incl. the online exam `datetime-local` fields, assignments, results, gradebook column dialogs, disciplinary, lesson-plan scope dates, `TermForm`; birth dates excluded) | staff                                                     | No change. A soft warning under the field when the picked date is a holiday is listed in BACKLOG (section 15).                                                                                                                                                                      |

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

| Area                    | Files                                                                                             | What must stay true                                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| School-day rule         | `attendanceCalendar.ts`                                                                           | `isSchoolDay` and `countExpectedSessions` give the same results for the same stored docs. Only the range check moves to `nonSchoolDays.ts`.                                                                                                                    |
| Attendance rates        | `attendanceSummaryUtils.ts`, `outboxSender.ts`, the rebuild page, `importAttendanceRebuild.ts`    | Rates change only when stored holidays change; the rebuild page brings old summaries in line (H5) and clears the H11 flag. The rebuild page reads every non-school doc, active or not, and relies on `isSchoolDay` to skip inactive ones; that must stay true. |
| Register scopes         | `useGeneralAttendanceScope.ts`, `useSubjectAttendanceScope.ts`, `outboxStore.ts`                  | Same days off, through the shared index.                                                                                                                                                                                                                       |
| Institution deletion    | `deleteInstitutionLogic.mjs`                                                                      | Still deletes the `nonSchoolDays` subcollection, whatever the doc ids.                                                                                                                                                                                         |
| Report cards            | `generateReportCard.ts`                                                                           | Reads `totalExpectedSessions` from the summary; no change.                                                                                                                                                                                                     |
| Registers               | `generalAttendanceLogic.ts`, `subjectAttendanceLogic.ts`, the scope hooks                         | Holiday cells stay locked. Offline prefetch (`todaysRegisters.ts`) still ignores holidays on purpose.                                                                                                                                                          |
| Schedule and next class | `lib/schedule/*`, `useSchedulePage.ts`, `nextClass.ts`, `useClassTimetable.ts`, `useClassDays.ts` | Same days off, shared label. Turned-off docs are skipped (the shared index).                                                                                                                                                                                   |
| Lesson plans            | `lessonPlanDates.ts`, `usePlanTiming.ts`                                                          | Same warnings; now present in custom mode.                                                                                                                                                                                                                     |
| Internal e2e            | `internal/regarding-frontend/prod-bundle-e2e/nonschoolday-live.spec.ts` (git-ignored)             | Check it still passes, or update it, after PR B.                                                                                                                                                                                                               |
| Offline                 | `workingCopyReads.ts`, `queryPersistence.ts`                                                      | `nonSchoolDays` stays on the persisted allow-list; the query key changes only in custom mode (year ids), so the offline copy is rebuilt once.                                                                                                                  |
| Seeds                   | `seedDemoPrimaryLogic.mjs`, `seed-bulk-institution.mjs`                                           | The demo seed moves from `nsd_{date}` ids to the `ph_` ids and writes observed dates; the bulk seed still writes none.                                                                                                                                         |
| Tours                   | `calendarTourTargets.test.ts`, Schedule tour                                                      | No tour target is removed. No dashboard tour pointed at the week calendar (checked in PR D), so none moved.                                                                                                                                               |

## 12. Code cohesion and clean-up

**Done as part of the PRs:**

- one rule module, one date-helper module, one non-school-day index and one label helper (section 6.1);
- the duplicates move onto them, a file at a time:
  - the twelve date helpers listed in section 6.1;
  - the five range checks;
- `MiniCalendar` and `CalendarCard` merge into `MonthCalendar` (done in C1);
- the two `WeekNavigator.tsx` copies (general and subject registers) merge into one. Done in A2 as `components/attendance/WeekNavigator.tsx`: they differed only in a fragment wrapper and comments, so no prop was needed;
- `useSchedulePage.ts` and `usePlanTiming.ts` share one `calendarInputFrom` call through a small hook;
- `BigCalender.tsx`, `moment`, `react-big-calendar` and their CSS are deleted (PR D);
- `EventCalendar.tsx` (mock data, senior teacher only) is replaced by the upcoming-days list.

**Lazy loading:**

- `react-calendar` and its CSS move out of the global `index.css` into the `MonthCalendar` chunk (done in C1: `components/monthCalendar.css`);
- the week grid already loads with the dashboard page, and loses `moment`;
- `bundleBoundaries.test.ts` keeps react-calendar out of the first page load, and drops the react-big-calendar and moment entries once they're removed.

**Comments:** each new module opens with a short header saying what it owns and what it doesn't. `publicHolidays.ts` names the Act and section 4 of this spec.

**Logged, not fixed here:**

- `TermForm.tsx:46` creates terms with no `academicYearId`;
- the super admin has no holiday view;
- see section 15.

## 13. Pull requests

| PR                             | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Bump  | Deploy                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------- |
| Docs (done)                    | This spec, merged as SMS-074 (#163). It did **not** add the BACKLOG entries for section 15; PR A1 does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | none  | none                                                  |
| **A1: rules, dates and today** | `publicHolidays.ts` replaces `holidays.ts`; `isoDate.ts`; D-2, D-3 and D-4 fixed (every "today" on Jamaica's clock, the register week included); the wizard shows observed and statutory dates and the Boxing Day hint; the test table (section 4.2); the seed's copy and its parity test for 2026 to 2034; a first `attendanceCalendar` test; the section 15 BACKLOG entries. Carries this spec's 2026-12-09 review. Before merge: the Act check (section 4.1).                                                                                                                                                                                                                                                                                                  | patch | none                                                  |
| **A2: one day-off check** (built 2026-12-09) | `nonSchoolDays.ts` (index; the label moves to PR C) replaces the five range checks and the Schedule's near-duplicate; the remaining date helpers move onto `isoDate.ts`; the two `WeekNavigator` copies merge. Also (owner, 2026-12-09): the Schedule side's device-clock "today" (`nextClass.ts`, `scheduleDay.ts`, `weekSchedule.ts`) moves onto Jamaica's clock through `useMinuteClock` and `jamaicaWallClock` (`BigCalender.tsx` waits for PR D), and so does `isOverdueDate`'s own −5 hours. A refactor: no count or date changes, and no screen changes on a device set to Jamaica time.                                                                                                                                                                                                                                                     | patch | none                                                  |
| **B1: rules, data and the manager** (built 2026-12-10) | Rules field checks and the H9 delete rule (an update also can't change `holidayKey`), with the first `nonSchoolDays` rules tests; doc fields and fixed ids (`publicHolidayDocs.ts`); atomic set-up (S-1); unticked draft holidays kept off (S-3); the rollover draft with its terms and holidays (S-2), listed on the confirmation page with the year's Easter dates; Refresh (with H10, planner in `holidayRefresh.ts`), Edit, Turn off, Delete for hand-added days and Add-as-public-holiday, in the rebuilt manager (`nonSchoolDaysSave.ts`), which reads once instead of listening; the demo seed on `ph_` ids; `scripts/non-school-days-report.mjs`. | minor | `firebase deploy --only firestore:rules` before merge |
| **B2a: review list and custom blocks** (built 2026-12-10) | The shared `HolidayReviewList` (`useHolidayReview` holds its state) with its Add a holiday row, in the year wizard and both time-block forms; a draft read back keeps every public holiday (Gazette ranges and turned-off Gazette days included) and every closure at its own doc id; `createTimeBlock` writes the reviewed holidays in the block's batch at the block's `ph_` ids; a **Days off** button per block opens the manager in a dialog (read-only for a spectator); the custom-mode query reads only the active blocks' days (`in`, 30 at a time, `isActive` checked on the client, no index). No rules change. **Ship before May 2027** (owner, 2026-12-09): until Refresh, years saved before A1 count Mon 24 May 2027 (Labour Day observed) as a school day. | minor | none |
| **B2b: rebuild notice and register warning** (built 2026-12-10) | The H5 notice with the H11 flag (`holidayRebuildPending` on the term, set in the change's batch, cleared by Dismiss and by a finished rebuild on Rebuild Summaries), and the H6 warning (two `limit(1)` reads per date, ranges capped at 31 days). Before merge: the note to the mobile developer (section 6.5), unless sent earlier. | minor | none |
| **C1: labels and the month calendar** (built 2026-12-10) | `nonSchoolLabel` and the day-off kind; `DayOffIcon`; one `MonthCalendar` (marks, key, Upcoming days off) on the admin, spectator, student, parent and senior-teacher dashboards, replacing `MiniCalendar` and `CalendarCard`, with its days from the cached calendar query (`useDaysOff`, no new read); the shared label and icon on the Schedule and in lesson-plan date warnings; the react-calendar CSS moved from `index.css` to `components/monthCalendar.css`. Review fixes (2026-12-10): dark-mode today and selected-day text, the icon in the tile's corner so rows keep one height, other-month dates keep their grey, and one colon in the Schedule's day-off words ("No school on Monday 25 May. Public holiday: …"). | minor | none |
| **C2: registers, overdue count and gridsheet** (built 2026-12-11) | Register header labels; the subject-register note; the overdue count (school days only, custom mode, and subjects with a custom meeting pattern through `isSubjectSessionDay`); the gridsheet hides marks on days off. As built (owner, 2026-12-11): the general register header says "Holiday" (party popper) or "Closed" (closed door), with the full label in its `aria-label` and `title`; the subject register lists each lesson a day off takes away (`dayOffSessionsOf`, `DayOffSessionsNote`); the overdue count lives in `lib/overdueRegisterLogic.ts`, and in custom mode each class follows its own time block (`class.termId`), classes outside every active block not counted; the gridsheet reads the term's own year's days off (`useTermDaysOff`, same query key as the calendar hook), keeps a Table B column only for a day off with saved registers, and shows "H" with the key line "H = public holiday or school closed" in the PDF, CSV and XLSX. | minor | none |
| **D: week calendar** (built 2026-12-11) | The compact Schedule week grid on the teacher and parent dashboards and the teacher detail page; `BigCalender.tsx`, `EventCalendar.tsx`, `moment`, `react-big-calendar` and the `.rbc-*` CSS removed; tours moved. As built (owner, 2026-12-11): `schedule/DashboardWeek.tsx` shows the week the Schedule page opens on, read-only, with an "Open Schedule" link (phones: the day chips and day list); a teacher's week uses `useWeekTimetable` and a child's `useClassTimetable`, both cached, so the live listeners are gone; the senior teacher's Events card is removed and the month calendar takes the full row; on the teacher detail page, admins and spectators get a link to that teacher's Schedule. No dashboard tour pointed at the old calendar, so no tour moved. Review fixes (2026-12-11): a child's week reads the terms covering the shown week when no term is active (`childTermOverride`), so in a break a parent sees next term's first week as a teacher does; a parent whose child has no class, or who has no linked children, gets the Schedule page's message (`childEmptyText`); e2e spec 32 checks the dashboard week.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | minor | none                                                  |

Each PR follows CONTRIBUTING.md: signed commits, `SMS-<n> | <Kind>: <Title>`, the version bump agreed with the owner, and CHANGELOG bullets.

**How Refresh reads a stored holiday (B1):** a holiday is there when a doc has its fixed id, on or off, or an older `public_holiday` single day sits on its observed date. For a holiday a weekend rule moved, an older entry on the statutory date is turned off (H10) and the Monday added; if that entry was edited by an admin, nothing is added or turned off. A known edge: in a year when Christmas is a Sunday, an older doc on Monday 26 December named "Boxing Day" counts as Christmas Day (observed), so its name may be wrong until an admin edits it.

**Existing schools after PR B:** their stored holidays are not changed automatically. The first time an admin opens the manager, a notice says: "Public holidays can now move to Monday when they fall on a weekend. Refresh public holidays to add any that are missing." Refresh adds the observed Mondays, such as Mon 24 May 2027. It turns off the old Saturday or Sunday entry for the same holiday (H10), so the holiday shows once in the manager, the month calendar and the upcoming list. It deletes nothing and leaves entries an admin edited. Existing docs whose names lack the apostrophe ("National Heroes Day") are matched by date, so they aren't duplicated. Their name changes only if an admin edits them.

## 14. Test plan

**Unit (Vitest):**

- **`publicHolidays.test.ts`:**
  - every cell of the section 4.2 table, 2026 to 2034;
  - Easter for known years;
  - Ash Wednesday always between 4 February and 10 March for 1900 to 2100;
  - `publicHolidaysBetween` across a September-to-July year;
  - `boxingDayOnSunday`.
- **`isoDate.test.ts`:**
  - `todayIso()` at 19:30 and 23:30 Jamaica time is still today, on any device time zone;
  - the helpers never shift a day, tested with a mocked time zone, east and west of UTC.
- **`nonSchoolDays.test.ts`:** singles, ranges, inactive docs skipped, overlapping scopes, labels.
- **`academicCalendarSave` tests:**
  - atomic batch contents;
  - fixed ids, including the calendar year;
  - refresh adds only the missing holidays and skips `editedByAdmin`;
  - refresh treats a turned-off holiday as present (H9);
  - refresh matches an old "National Heroes Day" doc by date, with no duplicate;
  - refresh turns off the old weekend entry and reports it (H10);
  - delete is refused for a doc with a `holidayKey`;
  - a holiday change in a term with attendance sets `holidayRebuildPending` (H11);
  - draft rollover has holidays and terms.
- **Regression:**
  - `attendanceCalendar` (`countExpectedSessions` with an observed Monday);
  - the overdue count on a weekend and a holiday;
  - the gridsheet hiding marks on a holiday.
- **Seed parity:** the app's rules and the seed's copy give the same observed dates for 2026 to 2034.
- **Rules (`npm run test:rules`, the Firestore emulator):**
  - a valid public-holiday doc is accepted;
  - a bad `source`, a bad date format, a 101-character `reason` or an unknown key is rejected;
  - turning off a doc (update of `isActive` only) is accepted;
  - deleting a doc with a `holidayKey` is rejected, and one without is accepted;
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

| Doc                                                          | Change                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/attendance/ATTENDANCE_REGISTER_SPEC.md`                | §2.4 (draft holidays), §2.6 (observed rules: point here), §10.1 (remove the copy of `holidays.ts`, point to `publicHolidays.ts`), §12.2 (multi-country stays deferred). Dated notes.                                                                                                                                                                                                                                                  |
| `docs/attendance/ATTENDANCE_REGISTER_IMPLEMENTATION_PLAN.md` | Lines 161 and 405: dated notes.                                                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/attendance/ATTENDANCE_SUMMARY_REGISTER_SPEC.md`        | A holiday column hides marks (H6).                                                                                                                                                                                                                                                                                                                                                                                                    |
| `docs/miscellaneous-specs/CUSTOM_CALENDAR_MODE_SPEC.md`      | Blocks get holidays and a manager (H3).                                                                                                                                                                                                                                                                                                                                                                                               |
| `docs/miscellaneous-specs/SCHEDULE_PAGE_REDESIGN_SPEC.md`    | D7: the dashboards now use the week grid (H4).                                                                                                                                                                                                                                                                                                                                                                                        |
| `docs/miscellaneous-specs/BIGCALENDAR_AND_SKELETON_SPEC.md`  | Top note: replaced in PR D.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md`      | L5 warnings now work in custom mode.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `docs/guides/USER_GUIDE.md`                                  | §2.11 rewritten (the manager, Refresh, turn off versus delete, gazette days, custom blocks). It currently tells admins to "click the relevant date on the calendar", and there is no such calendar. The student and parent mini-calendar bullets ("holidays and closures are not marked", about lines 889 and 991 on 2026-12-09) describe the holiday tiles and upcoming list. The teacher dashboard sections describe the week grid. |
| `docs/BACKLOG.md`                                            | Section 15 items added in PR A1. The entry "The dashboards' week calendars on the new Schedule grid" is closed in PR D.                                                                                                                                                                                                                                                                                                               |
| `internal/regarding-mobile-app/` (git-ignored)               | `DATA_MODEL.md` and `BUSINESS_RULES.md`: ignore `isActive: false`, the new fields, "(observed)" names (section 6.5). The owner forwards the change to the mobile developer.                                                                                                                                                                                                                                                           |
| `docs/ISSUES_AND_GAPS.md`                                    | Dated notes where it describes holidays and the mini calendars.                                                                                                                                                                                                                                                                                                                                                                       |
| `docs/seed/DEMO_PRIMARY_SCHOOL_SEED.md`                      | Observed dates and the `ph_` ids (replacing `nsd_{date}`).                                                                                                                                                                                                                                                                                                                                                                            |
| `CHANGELOG.md`                                               | Bullets per PR, plain words.                                                                                                                                                                                                                                                                                                                                                                                                          |
| In-code comments                                             | Module headers (section 12); the rules block explains each field check.                                                                                                                                                                                                                                                                                                                                                               |
