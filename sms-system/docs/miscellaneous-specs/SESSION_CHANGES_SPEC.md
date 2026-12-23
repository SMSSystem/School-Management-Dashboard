# Session Changes and Time Block Dates: Spec

> **Status (2026-12-23): draft, not built.** Written against app v2.122.0 (`e625c6e2`). The owner made decisions SC1–SC16 (section 2) on 2026-12-23, prompted by a request from a custom-calendar school.
> **Review 2026-12-23:**
>
> - the case is described without naming the school, its subjects or its blocks;
> - corrected the overdue count (today's registers only), the admin rule helper and the termless-year rule (SC14);
> - document ids now carry prefixes like the registers' (`sc_`, `se_`), and the subject-end doc has its own key set;
> - added decisions SC17–SC20 (reason visibility, the 120-day limit, past dates, undo);
> - added the new-date limits, undo and edit, transactions, the audit entry's target, the rules budget, school and subject deletion, the mobile app, and a daily read estimate.
>
> **Scope of this document:** how a single session of a subject is postponed, cancelled or added; how a time block's dates are edited; how the app repairs blocks whose dates disagree; who may do what; how every page that shows or counts sessions follows; the rules, the Audit Log, the Firebase cost, accessibility and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

A teacher who is also an institution admin postponed the last three sessions of a weekly subject into the next calendar year, and asked the app to support it. It can't today:

- a subject's dates come only from its weekly pattern (or its list of custom dates);
- every page stops at the time block's end date: the subject register, the Schedule page, Home's next class and calendar marks, and the overdue-register count;
- there is no record of one session being moved, cancelled or added.

### 1.1 The case

| Item           | Shape                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Calendar mode  | `custom` (time blocks)                                                                                                    |
| Subject        | one class, weekly on one day, one timetable slot (a two-hour evening session)                                             |
| Registers      | saved for every session up to the postponement                                                                            |
| Moved sessions | the last three: no register, so the register shows three empty columns (the overdue count covers only today, section 1.2) |
| Its time block | shared with four other one-subject classes                                                                                |
| Block dates    | the year doc and the term doc end on different days (section 1.3); one of the three sessions falls between the two ends   |

Extending the block would keep all five classes meeting into the new year. So the fix is per subject, with block-date editing as a separate tool.

### 1.2 What the app does today

| Piece                     | File                                                                                              | What it does                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Register session days     | `src/lib/subjectAttendanceLogic.ts` (`isSubjectSessionDay`, `sessionDatesOf`, `dayOffSessionsOf`) | A date is a session if it is a school day of the block, not a day off, and matches the subject's weekly days, fortnight or custom dates. |
| Register ids              | `src/lib/attendanceRegisters.ts` (`subjectRegisterId`)                                            | `sa_{subjectId}_{classId}_{date}`: one subject register per class per date.                                                              |
| School days               | `src/lib/attendanceCalendar.ts`                                                                   | `isSchoolDay`, `isFortnightlySessionDay`, `countExpectedSessions` (general registers).                                                   |
| Overdue count             | `src/lib/overdueRegisterLogic.ts`                                                                 | **Today's** unsaved general and subject registers (subject ones from 15:00), per class scope (custom mode: the class's own block).       |
| Offline prefetch          | `src/lib/offline/todaysRegisters.ts` (`meetsOn`)                                                  | A looser copy of the session rule: no holidays, no fortnight.                                                                            |
| Schedule page             | `src/lib/schedule/weekSchedule.ts`, `scheduleCalendar.ts`                                         | Builds the week from **timetable slots** (weekly days and times), clamped to the term's dates, minus days off.                           |
| Home next class, calendar | `src/lib/nextClass.ts` (`upcomingClasses`, `classDatesInRange`)                                   | The same slot rules again, in two near-identical loops.                                                                                  |
| Subject register page     | `src/scenes/(dashboard)/attendance/subject/index.tsx` (552 lines)                                 | Read-only outside the term's dates (`isReadOnly`).                                                                                       |
| Subject register rules    | `firestore.rules`, nested `subjectAttendance`                                                     | Write: `isAdmin()` (institution admin) or a `regular_teacher` in the subject's `teacherIds`.                                             |
| Time block create         | `src/lib/academicCalendarSave.ts` `createTimeBlock`                                               | One `academicYears` doc + one `terms` doc, both `active`, plus reviewed public holidays.                                                 |
| Time block edit           | `EditTimeBlockDaysModal.tsx`, `updateSessionDays`                                                 | Session (week) days only. **No way to change a block's dates.**                                                                          |
| Term edit                 | `src/components/forms/TermForm.tsx`, `src/lib/termEditSave.ts`                                    | Edits a term's dates and moves its assignments (SUBMISSION_FILES_SPEC.md S24, S25). Never touches the block's year doc.                  |
| Assignment dates          | `src/lib/assignmentDates.ts`; `firestore.rules` `termEndMatchesTerm`                              | `termEndAt` must equal the end of the assignment's term.                                                                                 |
| Audit Log                 | `src/lib/auditLog.ts`, `auditEvents.ts`, `auditEntry.ts`; `firestore.rules` `audit_log`           | Allow-listed event types per role; Academic category of 17 types; every entry has a target (`targetUid`, `targetName`).                  |
| School deletion           | `scripts/deleteInstitutionLogic.mjs` `INSTITUTION_TREE`                                           | Lists every collection a school owns; a test fails when `firestore.rules` has one it doesn't list.                                       |

### 1.3 Problems found on the way

- **Block dates drift.** A custom block is a year doc plus a term doc (CUSTOM_CALENDAR_MODE_SPEC.md section 2). TermForm edits the term only, so the two disagree; in production most of one school's blocks do. Registers, the Schedule and Home use the **term's** dates; Days off and the holiday review use the **year's**.
- **A block with no term.** A year doc can exist without its term (a half-finished create). `activeTimeBlocks` skips it, so it is invisible but still `active`.
- **Blocks never finish.** Custom blocks stay `active` after their end date.
- **Three session engines** (registers, offline prefetch, slots) that already disagree on holidays and fortnights.
- **Two sources of truth for "when"**: a subject's `sessionDayOfWeek` and its timetable slots' `days` can differ, and nothing warns.

## 2. Decisions (owner, 2026-12-23)

| #    | Decision                                                                                                                                                                                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC1  | **Both pieces:** session changes per subject (postpone, cancel, add), and editing a time block's dates.                                                                                                                                                                    |
| SC2  | **Who changes sessions:** institution admins and super admins for any subject; regular and senior teachers for subjects they teach (`subjects.teacherIds`). Students, parents and spectators only see changes. This is wider than the subject-register rule (section 5.3). |
| SC3  | **The original date stays visible:** "Postponed · moved to 12 Jan", and the new date shows "Moved from 1 Dec".                                                                                                                                                             |
| SC4  | **A postponed session may have no date yet:** "Postponed · new date TBD". TBD is marked up so screen readers say "to be determined" (section 9.3).                                                                                                                         |
| SC5  | **TBD reminder in the app only:** a Home banner and a count on the subject register, for the subject's teachers and the school's admins, until every TBD session has a date. No email.                                                                                     |
| SC6  | **Both calendar modes.** Any school can change sessions inside the term. Only a **custom time block** may run past its end date, and only for the subject whose session moved.                                                                                             |
| SC7  | **Assignments** of a subject may be due up to its last session, when that runs past the block's end.                                                                                                                                                                       |
| SC8  | **Storage:** a collection, `institutions/{institutionId}/sessionChanges`, one document per changed session.                                                                                                                                                                |
| SC9  | **Online only.** Session changes are not queued in the offline outbox. Registers keep working offline as today.                                                                                                                                                            |
| SC10 | **Audit Log** records every session change, undo and block-date edit.                                                                                                                                                                                                      |
| SC11 | **Block dates that disagree are fixed in the app:** a "Dates differ" notice on the block card shows both ranges, with the term's dates preselected as recommended; the admin picks.                                                                                        |
| SC12 | **Who sees "Dates differ":** institution admins act on it; spectators see it read-only; teachers see a short note on the subject register.                                                                                                                                 |
| SC13 | **A repair script as well:** `scripts/check-time-block-dates.mjs`, dry run by default; `--apply` uses the term's dates unless `--use-year=<termId>` names a block; `--institution-id` limits it.                                                                           |
| SC14 | **A year with no term** is deleted only when no class, timetable slot or register points to it. Its days off don't count as use: they are deleted with it. Otherwise it is reported.                                                                                       |
| SC15 | **The script stays** as a monthly checker (scripts README, RECURRING_TASKS). It runs against production only on the owner's word.                                                                                                                                          |
| SC16 | **TBD wording:** "Postponed · new date TBD" on cards; "TBD (to be determined)" spelled out once in the dialog.                                                                                                                                                             |
| SC17 | **The reason is visible** to everyone who sees the session, students and parents included. The field's hint says: "Students and parents can see this. Don't include personal details."                                                                                     |
| SC18 | **At most 120 days past the block's end** for a moved or added session (custom mode), enforced by the rules for every role.                                                                                                                                                |
| SC19 | **Past sessions can be changed** while they have no saved register (the motivating case), anywhere in the block.                                                                                                                                                           |
| SC20 | **Undo:** deleting a change brings the session back, while its date has no register; it is audited like any change.                                                                                                                                                        |

## 3. Terminology (also for code comments)

| Term                | Meaning                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Timetable**       | The recurring weekly pattern: `timetable_slots` (SCHEDULE_PAGE_REDESIGN_SPEC.md D1).                                      |
| **Schedule**        | The dated view built from the timetable, days off and session changes.                                                    |
| **Session**         | One meeting of one subject with one class on one date (every slot of that subject and class that day).                    |
| **Session pattern** | The dates a subject's frequency gives (weekly days, fortnight or custom dates), inside the block's dates, minus days off. |
| **Session change**  | A stored exception to the pattern: **postponed** (to a date, or TBD), **cancelled**, or **added**.                        |
| **Original date**   | The pattern date a postponement or cancellation takes away.                                                               |
| **New date**        | Where a postponed or added session is; `null` while TBD.                                                                  |
| **TBD**             | "To be determined": a postponed session with no new date yet.                                                             |
| **Block dates**     | A time block's start and end (its year doc and term doc together).                                                        |
| **Runs past**       | A subject whose moved or added session falls after its block's end (custom mode only).                                    |
| **Subject end**     | The later of the block's end and the subject's latest session: the end its register, Schedule and assignments use.        |

UI words: "Postpone", "Cancel session", "Add a session", "Change session", "Undo change". Never "reschedule" in buttons (it hides whether a date is set), never "delete session".

## 4. The session engine

One pure module, `src/lib/sessions/` (no Firebase import, so node tests and the offline code can use it):

```ts
type SessionChange = {
  id: string;
  subjectId: string;
  classId: string;
  termId: string;
  kind: "postponed" | "cancelled" | "added";
  originalDate?: string; // postponed, cancelled
  newDate: string | null; // postponed (null = TBD), added
  startTime?: string; // "HH:MM"; default: the slot's
  duration?: number; // minutes; default: the slot's
  reason: string;
};

/** The subject's sessions for one class between two dates: the pattern, minus moved-away and cancelled dates, plus moved-to and added dates. */
sessionDatesFor(subject, classId, calendar, changes, from, to): SessionDate[];

/** The later of the block's end and the latest moved-to or added date (custom mode); the block's end otherwise. */
subjectEnd(blockEnd, changes, calendarMode): string;

/** Postponed sessions with no date yet. */
tbdSessions(changes): SessionChange[];
```

Each `SessionDate` carries `{ date, origin: "pattern" | "moved" | "added", change?: SessionChange }`, so the screens can say "Moved from 1 Dec".

Rules of the engine:

- Pattern dates come from today's `isSubjectSessionDay` (moved into the module), so fortnights and custom dates behave as now.
- A **moved-to** or **added** date counts even on a day that isn't one of the block's week days, Sunday included (an evening make-up on another day is normal). It is **not** checked against days off: the dialog warns instead (section 9.1).
- Past the block's end, days off are unknown, so the dialog checks the public holiday rules (`publicHolidaysFor()`, `src/lib/publicHolidays.ts`).
- A change whose original date is no longer in the pattern (the subject's days were edited later) is kept, shown as "no longer matches the timetable", and ignored by counts.
- Docs of kind `end` (section 5.2) and changes for a subject or class that no longer exists are skipped.
- Dates are Jamaica's (`src/lib/isoDate.ts`).

The engine replaces, behind the same tests:

- `isSubjectSessionDay`, `sessionDatesOf` and `dayOffSessionsOf` callers (register, overdue count, `academicCalendarSave.ts`);
- `meetsOn` in the offline prefetch, which becomes exact (holidays and fortnights included): a bug fix;
- the date loop shared by `upcomingClasses` and `classDatesInRange` (one generator, two thin wrappers).

## 5. Data and rules

### 5.1 Collection

`institutions/{institutionId}/sessionChanges/{id}`, with fixed ids shaped like the registers' (`sa_…`), so rules can check an id against its fields (Firestore's own ids contain no underscore):

- postponed or cancelled: `sc_{subjectId}_{classId}_{originalDate}`, so one session can't be changed twice;
- added: `sc_{subjectId}_{classId}_add_{newDate}`. Its date is fixed by the id: moving an added session deletes it and creates another in one transaction.

| Field                                     | Type                                        | Notes                                 |
| ----------------------------------------- | ------------------------------------------- | ------------------------------------- |
| `institutionId`                           | string                                      | matches the path                      |
| `subjectId`, `classId`                    | string                                      | never change; match the id            |
| `termId`                                  | string                                      | the class's term (block)              |
| `kind`                                    | `postponed`/`cancelled`/`added`             | never changes                         |
| `originalDate`                            | ISO date                                    | postponed, cancelled; never changes   |
| `newDate`                                 | ISO date or `null`                          | postponed (`null` = TBD), added       |
| `startTime`, `duration`                   | `"HH:MM"` (15-minute steps), minutes 15–480 | optional                              |
| `reason`                                  | string, 1–200 characters                    | required; visible to the class (SC17) |
| `createdBy`, `createdByName`, `createdAt` | uid, string, timestamp                      | set on create                         |
| `updatedBy`, `updatedAt`                  | uid, timestamp                              | every write                           |

### 5.2 Subject end (for assignments)

Rules can't query, so a subject's latest session past its block's end is kept in one more fixed doc in the same collection: `se_{subjectId}_{termId}`, with exactly `{ institutionId, kind: "end", subjectId, termId, endDate, updatedBy, updatedAt }`. Only custom mode writes it, and only when a session runs past the block's end.

- Every change, edit or undo that moves the subject's latest date rewrites it in the same transaction (deleted when nothing runs past any more).
- **It never moves back past an assignment.** If a smaller end would leave an assignment of that subject and term due after it, the dialog lists those assignments and refuses to save until they are moved (the same rule as shrinking block dates, section 6.1).

### 5.3 Rules (`firestore.rules`, nested match)

- **Read:** signed in and in the school (students and parents see the Schedule).
- **Create, update, delete:** in the school, and either `isAdminOrAbove()` or `isTeacher()` with `request.auth.uid in get(.../subjects/{subjectId}).data.teacherIds`. Subject registers allow only `isAdmin()` and regular teachers; SC2 deliberately allows senior teachers in `teacherIds` and super admins here.
- **Shape (`sc_` docs):** `keys().hasOnly([...])`; ISO dates; `kind` in the list; `newDate` null only for `postponed`; `reason` string of 1–200; `startTime` matches `^([01][0-9]|2[0-3]):(00|15|30|45)$`; `duration` 15–480; `createdBy == request.auth.uid` on create; `subjectId`, `classId`, `kind`, `originalDate` unchanged on update; the id matches the fields.
- **Date limit (SC6, SC18):** `newDate` is at most the term's `endDate` in standard mode, and at most 120 days after it in custom mode (one `get` of the term, one of the institution for `calendarMode`; dates compared as `timestamp.date(...)` plus `duration.value(120, 'd')`).
- **Shape (`se_` docs):** their own key list; `endDate` after the term's end and within the 120 days.
- **Assignments (SC7):** `termEndMatchesTerm` also accepts the end of the subject's `se_` doc (one more `get`, only when the term's end doesn't match).
- **Not in rules:** "no change on a date with a saved register" and "a new date can't already be a session of that subject and class" (the register id holds one per date). The app checks both with `limit(1)` reads and the loaded changes before saving (as PUBLIC_HOLIDAYS_SPEC.md H6 does). A determined teacher could skip them; the Audit Log shows it.
- **Budget:** a save is one transaction of up to three writes (change, `se_` doc, audit entry). The rules read the user doc, the subject, the term and the institution, and for an assignment the `se_` doc: about five distinct documents, under the 20-call limit for batches and transactions.
- **Size:** the deployed copy is comment-stripped (`rules-build/firestore.rules`, about 172 KB of the 256 KB limit). The new block adds a few KB; check the stripped size in each PR that changes rules.

No composite index: pages read `where('termId', 'in', [...])` (at most 30 terms) and sort in memory.

### 5.4 Saving

Every save runs in a Firestore transaction that reads the change doc (and the `se_` doc), so two editors can't overwrite each other unseen; the loser gets "This session was changed by someone else. Reload to see it." Session changes need a connection (SC9): offline, the dialog says so and Save is disabled.

### 5.5 Audit Log

| Event                   | Who                 | Label                     | Target               | Detail (max 300)                                                        |
| ----------------------- | ------------------- | ------------------------- | -------------------- | ----------------------------------------------------------------------- |
| `session_change`        | admins and teachers | "Session changed"         | class id, class name | "Subject A: 1 Dec 2026 postponed to 12 Jan 2027. Reason: …"; "… undone" |
| `time_block_dates_edit` | admins              | "Time block dates edited" | term id, block name  | "Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026"                        |

Every entry has the nine keys of `AUDIT_ENTRY_KEYS` (`src/lib/auditEntry.ts`). Both events join `AuditEventType`, `AUDIT_EVENT_LABELS`, `ACADEMIC_EVENT_TYPES` (17 → 19, under Firestore's 30-value `in` limit), the rules' allow-lists (admin branch both; teacher branch `session_change`) and the drift guard test. The entry is written in the same transaction as the change (AUDIT_LOG_ACCOUNT_ACTIONS_SPEC.md 7.5 style). The detail is cut to 300 characters, reason last.

## 6. Time block dates

### 6.1 Edit dates (custom mode)

An **Edit dates** button on each block card (`CustomTimeBlocksSummaryView.tsx`), beside "Edit session days" and "Days off". One shared save, `saveBlockDates()` in `academicCalendarSave.ts`:

1. **Plan:** `planTermEdit` (`termEditSave.ts`) lists the assignments the new dates affect; one `limit(1)` read each for general and subject registers outside the new range; the session changes and days off outside it come from what the page already holds.
2. **Refuse** to shrink past a saved register, a session change or an `se_` end; **warn** about days off left outside (they stop counting) and offer to delete them.
3. **Extending** offers the public holidays in the added range for review (`BlockHolidays`, `useBlockHolidayReview`, as when a block is created).
4. **Write:** the assignments first (`applyTermEdit`), then one batch with the year doc, the term doc (same dates, `status` by `termStatusFor`), any reviewed holidays, `holidayRebuildPending: true` when general registers exist (PUBLIC_HOLIDAYS_SPEC.md H11), and the `time_block_dates_edit` audit entry.

TermForm, for a term that belongs to a custom block, calls the same save, so the pair can no longer drift.

### 6.2 "Dates differ" (SC11, SC12)

When a block's year and term dates disagree:

- **Admin:** a notice on the card: "This block's dates differ: 5 Oct–14 Dec (days off, holidays) and 5 Oct–18 Dec (registers, Schedule)." A choice of the two ranges, the term's preselected and labelled **Recommended**, and **Make them match**, which runs `saveBlockDates()` with the chosen range.
- **Spectator:** the same notice, no button.
- **Teacher:** a one-line note above the subject register: "Your time block's dates are being checked. Registers use 5 Oct–18 Dec."

### 6.3 Repair script (SC13–SC15)

`scripts/check-time-block-dates.mjs` with pure logic in `scripts/checkTimeBlockDatesLogic.mjs` (+ `.d.mts`), shaped like `sync-rtdb-members.mjs`:

- `--key`, `--project` (checked by `projectKeyOrExit` in `adminCli.mjs`), `--institution-id`, `--apply`, `--use-year=<termId>` (repeatable; a block is named by its term's id, as `activeTimeBlocks` keys it), `--help`.
- Reads only custom-mode schools' `academicYears` and `terms`. For a termless year: one `limit(1)` query each on `classes`, `timetable_slots`, `generalAttendance` and `subjectAttendance` by its ids (use), and its `nonSchoolDays` (to delete with it). Counts before reading, with a `--max-reads` guard (default 5,000).
- **Dry run** prints, per mismatch, both ranges and "would use: term" (or "year" when named); per termless year, "would delete (with N days off)" or "kept: in use by …". No names of people.
- `--apply` writes the chosen dates to both docs and deletes unused termless years with their days off. It does **not** move assignments: it lists any assignment whose `termEndAt` no longer matches, for the admin to fix in the app.
- Listed in `scripts/README.md`; a monthly row in `docs/maintenance/RECURRING_TASKS.md`.

## 7. Where each page changes

| Page or piece                     | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subject register                  | Week bounds and `isReadOnly` use the **subject end**; columns come from `sessionDatesFor`; moved and added columns show "Moved from 1 Dec" / "Added"; a postponed or cancelled date shows a muted column "Postponed · moved to 12 Jan" / "Cancelled", with no cells; **Change session** on each column header without a saved register, past dates included (SC19); a TBD count that links to the block's list. Past the block's end, only that subject's moved and added dates show. |
| Schedule page                     | Slots still give the times; `buildWeek` takes session changes: the original date shows a muted card ("Postponed · new date TBD"), the new date a normal card with "Moved from …". `clampWeek` and week arrows reach the subject end for staff and students of that class.                                                                                                                                                                                                             |
| Home (next class, calendar marks) | The shared generator includes moved and added sessions and drops postponed and cancelled ones.                                                                                                                                                                                                                                                                                                                                                                                        |
| Overdue count (today only)        | Today's postponed, cancelled or TBD session never counts; a session moved or added to today counts like any other.                                                                                                                                                                                                                                                                                                                                                                    |
| Offline prefetch                  | Reads today's registers from `sessionDatesFor` (exact).                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Lesson plans (L5)                 | A moved or added date is a session: no warning.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Assignments                       | The due-date limit for a subject is its subject end (SC7); the form says why when it is past the block's end.                                                                                                                                                                                                                                                                                                                                                                         |
| My Attendance by subject          | Unchanged: it counts saved registers.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| General registers, summaries      | Unchanged by session changes; a block-date edit flags a rebuild (6.1).                                                                                                                                                                                                                                                                                                                                                                                                                |
| Report cards, progress reports    | Unchanged; totals are as of when they are made.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Academic Calendar                 | Edit dates, Dates differ, and a **Session changes** list per block (admins: all; filter by subject; TBD first; Undo).                                                                                                                                                                                                                                                                                                                                                                 |
| Subject and class delete          | `deleteRecord.ts` deletes the subject's or class's session changes with it (Firestore doesn't cascade).                                                                                                                                                                                                                                                                                                                                                                               |
| School delete script              | `sessionChanges` joins `INSTITUTION_TREE` (`scripts/deleteInstitutionLogic.mjs`).                                                                                                                                                                                                                                                                                                                                                                                                     |

## 8. Who can do what

| Action                              | Super admin | Institution admin | Senior / regular teacher | Student, parent | Spectator |
| ----------------------------------- | ----------- | ----------------- | ------------------------ | --------------- | --------- |
| See session changes and reasons     | yes         | yes               | yes                      | own class(es)   | yes       |
| Postpone, cancel, add, edit or undo | any school  | own school        | own subjects             | no              | no        |
| See the TBD reminder                | no          | yes               | own subjects             | no              | no        |
| Session changes list per block      | yes         | yes               | no                       | no              | read-only |
| Edit block dates, Make them match   | yes         | yes               | no                       | no              | no        |
| "Dates differ" notice               | yes         | yes (acts)        | note on register         | no              | read-only |
| Repair script                       | owner only  | —                 | —                        | —               | —         |

## 9. UX and accessibility contract

### 9.1 The Change session dialog

Native `<dialog>` (DIALOGS_SPEC.md), loaded with `import()` only when opened. Steps, one screen:

1. **Which sessions:** the chosen date preselected; the subject's other remaining pattern dates as checkboxes, so several can be moved at once.
2. **What happens** (radio group): **Move to a date** (a date per session, time defaulting to the slot's, editable in 15-minute steps) · **Postpone, new date TBD** · **Cancel session** · (from an empty date) **Add a session**. An existing change also offers **Undo change**.
3. **Reason** (required, 200 characters, counter; hint from SC17).
4. **Save** / **Cancel**, with states: idle, checking (registers), saving, saved (focus returns to the column), error (message in `role="alert"`, nothing lost).

Prevention:

- a date with a saved register can't be chosen (disabled, with the reason);
- a new date that is already a session of the subject and class is refused;
- a new date on a day off or public holiday warns;
- a new date past the term's end in standard mode, or more than 120 days past it in custom mode, is refused (SC18);
- a change or undo that would leave an assignment due after the subject end lists it and is refused (5.2);
- offline, the dialog says it needs a connection and Save is disabled (SC9).

### 9.2 Visual states

Postponed and cancelled cards use the muted style with a `CalendarClock` / `CalendarX` icon and text, never colour alone; moved and added cards are normal with a small "Moved from …" line. Contrast checked in light and dark themes; hover, focus, active, selected and disabled states distinct; touch targets at least 44 px; reduced motion respected.

### 9.3 TBD markup (SC4, SC16)

<!-- prettier-ignore -->
```html
<abbr title="to be determined"><span aria-hidden="true">TBD</span><span class="sr-only">to be determined</span></abbr>
```

The `title` alone is not enough: VoiceOver ignores it, NVDA and JAWS read it only with a non-default setting, and keyboard and touch users can't open the tooltip ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/abbr); [Adrian Roselli, 2024](https://adrianroselli.com/2024/01/using-abbr-element-with-title-attribute.html); [PowerMapper tests](https://www.powermapper.com/tests/screen-readers/labelling/acronym-abbr-title/)). The visible "TBD" is hidden from screen readers and the full words are read instead; the `title` stays for mouse users (a reader set to announce titles may say the words twice, which is acceptable). The dialog also spells it out once. WCAG 3.1.4 (AAA) is met.

### 9.4 Every control

A visible label or `aria-label`, and a `title` (owner's design principles); keyboard order follows the reading order; the date inputs are native `<input type="date">`; the session list is a `<fieldset>` with a `<legend>`.

## 10. Free tier (Spark)

| Cost                   | Size                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reads                  | One `sessionChanges` query per page per user, cached 10 minutes (`REFERENCE_STALE_MS`; not persisted, since it holds names); each costs the docs returned, at least 1. |
| Writes                 | Per change: 1–2 docs + 1 audit entry. Block-date edit: a few docs + assignments moved (existing cost).                                                                 |
| Save checks            | 1–2 `limit(1)` reads per chosen date.                                                                                                                                  |
| Script                 | About 10 reads per custom-mode school per month.                                                                                                                       |
| Indexes, Storage, RTDB | None new.                                                                                                                                                              |

**Daily estimate:** a school of 300 users, each opening Home or the Schedule in about three separate 10-minute windows a day, with 5 changes in its terms: 300 × 3 × 5 ≈ 4,500 reads a day. That is the high end: a term with no changes costs 1 read a query. Spark allows 50,000 reads a day for the whole project; watch the usage page after SC-C ships.

## 11. Security

- Rules enforce school, role and subject; the doc id ties a change to one session (ASVS V4).
- Field allow-list, formats, lengths and the 120-day limit in rules and in the dialog (ASVS V5); the reason is plain text, rendered escaped, and visible to the class (SC17), so the hint warns against personal details.
- A teacher could postpone missed sessions to tidy the register. Changes can't touch a date with a saved register, and the reason, the audit entry and the admin's list make every change visible.
- The `se_` doc can push a subject's assignment deadlines out by at most 120 days, and only through an audited change.
- The script needs the service-account key, refuses a key for another project and prints no personal data.

## 12. The mobile app

The Flutter app (same Firebase project) builds its own register dates. Until it is updated it shows postponed sessions on their old dates and not on the new ones. Nothing it does breaks: the register rules don't change, and a register it saves on any date still saves. Before SC-C merges, send a note (`NOTE_TO_MOBILE_DEV_SESSION_CHANGES.md`, internal) with the collection, ids, fields and engine rules.

## 13. Code cohesion and clean-up

- One session engine (section 4); delete the three copies it replaces.
- One date generator for `upcomingClasses` and `classDatesInRange`.
- One block-date save for the block card, "Make them match", TermForm and the script's logic (shared rules, separate writes).
- New UI in its own files under `src/scenes/(dashboard)/attendance/subject/` and `src/components/sessions/`, so `attendance/subject/index.tsx` stays under 600 lines.
- The dialog and the admin list load with `import()`.
- The Subject form warns when its days differ from its timetable slots' days.
- **BACKLOG:** "Finish a time block" (blocks never leave `active`); email reminders for TBD sessions; session changes in the offline outbox.
- **ISSUES_AND_GAPS:** block date drift and the termless block (until the script has run); blocks never finish.

## 14. Pull requests

| PR   | Content                                                                                                                                                                                        | Version             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Spec | This document                                                                                                                                                                                  | none                |
| SC-A | Session engine and the shared date generator, tests. No visible change except the offline prefetch, which becomes exact (a fix).                                                               | patch               |
| SC-B | Block dates: `saveBlockDates`, Edit dates, Dates differ, TermForm routing, audit event, the repair script                                                                                      | minor; deploy rules |
| SC-C | Session changes: collection, rules, `se_` doc, dialog with undo, register and Schedule and Home, overdue, prefetch, audit event, `INSTITUTION_TREE`, subject and class delete, the mobile note | minor; deploy rules |
| SC-D | TBD reminder, admin list, assignment limit (SC7), lesson-plan L5, tours and user guide                                                                                                         | minor; deploy rules |

Rules deploy before the app in every PR that changes them.

## 15. Test plan

- **Unit (Vitest):** the engine in a table (weekly, fortnightly, custom; move later, earlier, twice; TBD; cancel; add on a non-week day and on a Sunday; past the block's end; pattern edited after a move; orphan and `end` docs skipped); `subjectEnd`; the date limits; the script's planning (termless year with and without use); audit detail length.
- **Property tests** (a dev dependency such as `fast-check`, owner's OK needed): no duplicate dates; no moved-from date in the result; every moved-to date in it; adding then removing a change gives back the pattern.
- **Mutation tests** (a dev tool such as Stryker on `src/lib/sessions/`, owner's OK needed) to show the tests catch changed logic.
- **Rules (emulator):** teacher of the subject (regular and senior) / other teacher / student / parent / spectator / other school; bad fields, long reason, id mismatch, changed original date; 120 and 121 days past the end; standard mode past the term; the `se_` doc and the assignment path; both audit events by role.
- **Drift tests:** `INSTITUTION_TREE` against the rules (existing test); the audit allow-list guard.
- **E2E** (one new spec, `37-session-changes.spec.ts`, against production only on the owner's word): postpone a QA session to a date and to TBD, see it on the register and Schedule, undo, cancel, clean up.
- **Manual:** keyboard only, NVDA and VoiceOver on the TBD text, phone and tablet widths (DevTools device toolbar), dark mode.

## 16. Documentation to update

- **This spec:** status as PRs land.
- CUSTOM_CALENDAR_MODE_SPEC.md (status note, section 2 pair kept in step), SCHEDULE_PAGE_REDESIGN_SPEC.md, PUBLIC_HOLIDAYS_SPEC.md (moved dates and days off), OFFLINE_ATTENDANCE_SPEC.md (exact prefetch, online-only changes), AUDIT_LOG_ACCOUNT_ACTIONS_SPEC.md (two events), LESSON_PLANS_FEATURE_SPEC.md (L5), SUBMISSION_FILES_SPEC.md (due-date limit).
- `docs/firebase/firebase-rules.md`, `docs/guides/USER_GUIDE.md`, `docs/ISSUES_AND_GAPS.md`, `docs/BACKLOG.md`, `scripts/README.md`, `docs/maintenance/RECURRING_TASKS.md`, and the data inventory in `docs/compliance/LEGAL_AND_PRIVACY_COMPLIANCE.md` (section 3.3: `reason`, `createdByName`).
- Internal (git-ignored): DATA_MODEL.md, the mobile note (section 12), the SQLite brainstorm's read-store list.
- In-code comments: the engine's header (what counts as a session), the rules block, `saveBlockDates`.
