# Session Changes and Time Block Dates: Spec

> **Status (2026-12-25): spec merged (SMS-143); SC-A merged (SMS-144, v2.122.1); SC-B1 merged (SMS-145, v2.123.0); SC-B2 merged (SMS-146, v2.124.0); SC-B3 merged (SMS-147, v2.124.1); SC-C split into C1, C2 and C3; SC-C1 merged (SMS-148, v2.124.3); SC-C2 merged (SMS-150, v2.125.0); SC-C3 split into C3a and C3b; SC-C3a merged (SMS-151, v2.126.0); SC-C3b merged (SMS-152, v2.127.0); SC-D split into D1–D4; SC-D1 merged (SMS-153, v2.128.0); SC-D2 merged (SMS-154, v2.129.0); SC-D3 merged (SMS-155, v2.130.0); SC-D4 merged (SMS-156, v2.131.0). Spec complete; follow-ups built in SMS-157, not merged.** Written against app v2.122.0 (`e625c6e2`). The owner made decisions SC1–SC29 (section 2) on 2026-12-23, prompted by a request from a custom-calendar school. The review history is in section 17.
>
> **Scope of this document:** how a single session of a subject is postponed, cancelled or added; how a time block's dates are edited; how the app repairs blocks whose dates disagree; who may do what; how every page that shows or counts sessions follows; the rules, the Audit Log, the Firebase cost, accessibility and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

A teacher who is also an institution admin postponed the last three sessions of a weekly subject into the next calendar year, and asked the app to support it. It can't today:

- a subject's dates come only from its weekly pattern (or its list of custom dates);
- every page stops at the time block's end date: the subject register, the Schedule page, Home's next class and calendar marks, and the overdue-register count;
- there is no record of one session being moved, cancelled or added.

### 1.1 The case

| Item           | Shape                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calendar mode  | `custom` (time blocks)                                                                                                                               |
| Subject        | one class, weekly on one day, one timetable slot (a two-hour evening session)                                                                        |
| Registers      | saved for every session up to the postponement                                                                                                       |
| Moved sessions | the last three: no register, so the register shows three empty columns tagged **Overdue** (the overdue count on Home covers only today, section 1.2) |
| Its time block | shared with four other one-subject classes                                                                                                           |
| Block dates    | the year doc and the term doc end on different days (section 1.3); one of the three sessions falls between the two ends                              |

Extending the block would keep all five classes meeting into the new year. So the fix is per subject, with block-date editing as a separate tool.

### 1.2 What the app does today

| Piece                     | File                                                                                                 | What it does                                                                                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Register session days     | `src/lib/subjectAttendanceLogic.ts` (`isSubjectSessionDay`, `sessionDatesOf`, `dayOffSessionsOf`)    | A date is a session if it is a school day of the block, not a day off, and matches the subject's weekly days, fortnight or custom dates.                                                                                                       |
| Register ids              | `src/lib/attendanceRegisters.ts` (`subjectRegisterId`)                                               | `sa_{subjectId}_{classId}_{date}`: one subject register per class per date.                                                                                                                                                                    |
| School days               | `src/lib/attendanceCalendar.ts`                                                                      | `isSchoolDay`, `isFortnightlySessionDay`, `countExpectedSessions` (general registers).                                                                                                                                                         |
| Overdue count             | `src/lib/overdueRegisterLogic.ts`                                                                    | **Today's** unsaved general and subject registers (subject ones from 15:00), per class scope (custom mode: the class's own block).                                                                                                             |
| Register "Overdue" tag    | `attendance/subject/RegisterGrid.tsx` (`isOverdueDate`)                                              | Tags every **past** session column without a saved register "Overdue" (today from 15:00).                                                                                                                                                      |
| Offline prefetch          | `src/lib/offline/todaysRegisters.ts` (`meetsOn`)                                                     | A looser copy of the session rule: no holidays, no fortnight.                                                                                                                                                                                  |
| Schedule page             | `src/lib/schedule/weekSchedule.ts`, `scheduleCalendar.ts`                                            | Builds the week from **timetable slots** (weekly days and times), clamped to the term's dates, minus days off. Sunday never shows; Saturday only when the term meets then or a slot uses it (`weekDays`).                                      |
| Term delete               | Terms list (`list/terms`), `src/lib/deleteRecord.ts`                                                 | Deletes the term doc only (and its group sets). In custom mode the block's year doc and its days off stay behind.                                                                                                                              |
| Term create               | Terms list, `TermForm.tsx`                                                                           | `addDoc` with name, dates and status, no `academicYearId`. In custom mode the term joins no block (`activeTimeBlocks` pairs a year with the term whose `academicYearId` is its id).                                                            |
| Dashboard week            | `src/scenes/(dashboard)/schedule/DashboardWeek.tsx`                                                  | The week on the teacher and parent dashboards and the teacher profile, from `buildWeek` and `activeTerms` (`scheduleDay.ts`).                                                                                                                  |
| Lesson-plan date warning  | `src/lib/lessonPlanDates.ts` (`dateWarnings`)                                                        | Warns when a plan's date isn't one of its slots' days in the term (LESSON_PLANS_FEATURE_SPEC.md L5).                                                                                                                                           |
| Query cache               | `src/lib/queryPersistence.ts` (`PERSISTABLE_QUERY_ROOTS`)                                            | Only reference data on the allow-list is kept across reloads; anything holding names stays in memory.                                                                                                                                          |
| Home next class, calendar | `src/lib/nextClass.ts` (`upcomingClasses`, `classDatesInRange`)                                      | The same slot rules again, in two near-identical loops.                                                                                                                                                                                        |
| Subject register page     | `src/scenes/(dashboard)/attendance/subject/index.tsx` (552 lines)                                    | Read-only outside the term's dates (`isReadOnly`).                                                                                                                                                                                             |
| Subject register rules    | `firestore.rules`, nested `subjectAttendance`                                                        | Write: `isAdmin()` (institution admin) or a `regular_teacher` in the subject's `teacherIds`.                                                                                                                                                   |
| Time block create         | `src/lib/academicCalendarSave.ts` `createTimeBlock`                                                  | One `academicYears` doc + one `terms` doc, both `active`, plus reviewed public holidays.                                                                                                                                                       |
| Time block edit           | `EditTimeBlockDaysModal.tsx`, `updateSessionDays`                                                    | Session (week) days only. **No way to change a block's dates.**                                                                                                                                                                                |
| Term edit                 | `src/components/forms/TermForm.tsx`, `src/lib/termEditSave.ts`                                       | Edits a term's dates and moves its assignments (SUBMISSION_FILES_SPEC.md S24, S25). Never touches the block's year doc.                                                                                                                        |
| Assignment dates          | `src/lib/assignmentDates.ts`; `firestore.rules` `termEndMatchesTerm`                                 | `termEndAt` must equal the end of the assignment's term.                                                                                                                                                                                       |
| Academic Calendar access  | `src/routes/academicRoutes.tsx`, `sidebarNav.ts`; `firestore.rules` `academicYears`, `nonSchoolDays` | The page is for institution admins and spectators only. Only `isAdmin()` writes years and days off; a day off from the holiday rules (`holidayKey`) can't be deleted (PUBLIC_HOLIDAYS_SPEC.md H9).                                             |
| Audit Log                 | `src/lib/auditLog.ts`, `auditEvents.ts`, `auditEntry.ts`; `firestore.rules` `audit_log`              | Allow-listed event types per role; Academic category of 17 types; every entry has a target (`targetUid`, `targetName`).                                                                                                                        |
| Term and year links       | `src/types/attendance.ts`, `institution.ts`; `studentDetailSave.ts`                                  | `termId` is on classes, timetable slots, assignments, exams, lesson plans, results, feedback comments, gradebooks, report cards, progress reports and disciplinary actions (corrected in SC-B2; this row first named only the first three). `academicYearId` is on general and subject registers, `attendanceSummaries`, `studentActivities`, `studentResponsibilities`, `reportCardComments` and `enrollmentRegistrations`. |
| Register indexes          | `firestore.indexes.json`                                                                             | General registers: `classId` + `date`. Subject registers: `subjectId` + `classId` + `sessionDate` (their date field). None on `termId` or `academicYearId` with a date.                                                                        |
| School deletion           | `scripts/deleteInstitutionLogic.mjs` `INSTITUTION_TREE`                                              | Lists every collection a school owns; a test fails when `firestore.rules` has one it doesn't list.                                                                                                                                             |

Since SC-A (2026-12-24), the register session days and the offline prefetch's rule live in `src/lib/sessions/` (`isSubjectSessionDay`, `mayMeetOn`, `sessionDatesFor`, `dayOffSessionsFor`), and the subject register page is 549 lines.

### 1.3 Problems found on the way

- **Block dates drift.** A custom block is a year doc plus a term doc (CUSTOM_CALENDAR_MODE_SPEC.md section 2). TermForm edits the term only, so the two disagree; in production most of one school's blocks do. Registers, the Schedule and Home use the **term's** dates; Days off and the holiday review use the **year's**.
- **A block with no term.** A year doc can exist without its term. `createTimeBlock` writes both in one batch, so the likely source is the Terms list's Delete, which removes only the term (section 1.2). `activeTimeBlocks` skips the year, so it is invisible but still `active`.
- **A term with no year.** In custom mode the Terms list's Create makes a term outside every block (section 1.2).
- **Blocks never finish.** Custom blocks stay `active` after their end date.
- **Three session engines** (registers, offline prefetch, slots) that already disagree on holidays and fortnights.
- **Two sources of truth for "when"**: a subject's `sessionDayOfWeek` and its timetable slots' `days` can differ, and nothing warns.

## 2. Decisions (owner, 2026-12-23)

| #    | Decision                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SC1  | **Both pieces:** session changes per subject (postpone, cancel, add), and editing a time block's dates.                                                                                                                                                                                                                                                                                         |
| SC2  | **Who changes sessions:** institution admins and super admins for any subject; regular and senior teachers for subjects they teach (`subjects.teacherIds`). Students, parents and spectators only see changes. This is wider than the subject-register rule (section 5.3).                                                                                                                      |
| SC3  | **The original date stays visible:** "Postponed · moved to 12 Jan", and the new date shows "Moved from 1 Dec".                                                                                                                                                                                                                                                                                  |
| SC4  | **A postponed session may have no date yet:** "Postponed · new date TBD". TBD is marked up so screen readers say "to be determined" (section 9.3).                                                                                                                                                                                                                                              |
| SC5  | **TBD reminder in the app only:** a Home banner and a count on the subject register, for the subject's teachers and the school's admins, until every TBD session has a date. No email.                                                                                                                                                                                                          |
| SC6  | **Both calendar modes.** Any school can change sessions inside the term. Only a **custom time block** may run past its end date, and only for the subject whose session moved.                                                                                                                                                                                                                  |
| SC7  | **Assignments** of a subject may be due up to its last session, when that runs past the block's end.                                                                                                                                                                                                                                                                                            |
| SC8  | **Storage:** a collection, `institutions/{institutionId}/sessionChanges`, one document per changed session.                                                                                                                                                                                                                                                                                     |
| SC9  | **Online only.** Session changes are not queued in the offline outbox. Registers keep working offline as today.                                                                                                                                                                                                                                                                                 |
| SC10 | **Audit Log** records every session change, undo and block-date edit.                                                                                                                                                                                                                                                                                                                           |
| SC11 | **Block dates that disagree are fixed in the app:** a "Dates differ" notice on the block card shows both ranges, with the term's dates preselected as recommended; the admin picks.                                                                                                                                                                                                             |
| SC12 | **Who sees "Dates differ":** institution admins act on it; spectators see it read-only; teachers see a short note on the subject register.                                                                                                                                                                                                                                                      |
| SC13 | **A repair script as well:** `scripts/check-time-block-dates.mjs`, dry run by default; `--apply` uses the term's dates unless `--use-year=<termId>` names a block; `--institution-id` limits it.                                                                                                                                                                                                |
| SC14 | **A year with no term** is deleted only when nothing carrying its `academicYearId` points to it (registers, summaries, report card data, registrations; section 1.2). Its days off don't count as use: they are deleted with it. Otherwise it is reported.                                                                                                                                      |
| SC15 | **The script stays** as a monthly checker (scripts README, RECURRING_TASKS). It runs against production only on the owner's word.                                                                                                                                                                                                                                                               |
| SC16 | **TBD wording:** "Postponed · new date TBD" on cards; "TBD (to be determined)" spelled out once in the dialog.                                                                                                                                                                                                                                                                                  |
| SC17 | **The reason is visible** to everyone who sees the session, students and parents included. The field's hint says: "Students and parents can see this. Don't include personal details."                                                                                                                                                                                                          |
| SC18 | **At most 120 days past the block's end** for a moved or added session (custom mode), enforced by the rules for every role.                                                                                                                                                                                                                                                                     |
| SC19 | **Past sessions can be changed** while they have no saved register (the motivating case), anywhere in the block.                                                                                                                                                                                                                                                                                |
| SC20 | **Undo:** deleting a change brings the session back, while neither its original nor its new date has a saved register; it is audited like any change.                                                                                                                                                                                                                                           |
| SC21 | **Deleting a custom block's term** from the Terms list also deletes the block's year doc, its days off and the term's session changes in the same save, so no termless year is left. Only an unused block can be deleted (SC27).                                                                                                                                                                |
| SC22 | **Postponed and cancelled can switch:** a postponed change can become cancelled, and back, as an update of the same doc; audited. An added session stays added.                                                                                                                                                                                                                                 |
| SC23 | **A change locks once its new date has a saved register:** no edit, undo or cancel until an institution admin deletes that register (only `isAdmin()` may delete subject registers).                                                                                                                                                                                                            |
| SC24 | **A holiday from the rules may be deleted only with its year:** the `nonSchoolDays` delete rule also allows a `holidayKey` day when `existsAfter()` shows its `academicYearId` year gone in the same save. H9 still holds while the year exists.                                                                                                                                                |
| SC25 | **Block tools stay with institution admins:** Edit dates, Dates differ, the per-block list and the custom-mode term delete (SC21), as the Academic Calendar and its rules are today. Super admins keep session changes; the repair script is run by the owner with the service-account key (section 8). Super admins' term Edit and Delete in custom mode are hidden (both write the year doc). |
| SC26 | **No term Create in custom mode:** the Terms list hides Create and says to add a time block on the Academic Calendar. Edit stays for institution admins (through `saveBlockDates`). The repair script reports terms with no year.                                                                                                                                                               |
| SC27 | **Only an unused block can be deleted:** before SC21's delete, one count read each on the 11 `termId` collections by the term and the 7 `academicYearId` collections by the year (section 1.2; `src/lib/blockUse.ts`). If anything points to the block, the dialog lists what (by kind and count, no names) and refuses. A year that holds several terms (from before the school chose custom mode) is shared, so its term is deleted alone, as in standard mode.                                                                           |
| SC28 | **Grade-entry tracking:** a due date after the term's end counts in the term's last period (`gradeEntryTracking.ts`, `gradeTrackingPeriods.ts`). The period labels and dates don't change.                                                                                                                                                                                                      |
| SC29 | **A class moved to another term loses its session changes:** the Class form warns "This class has N session changes in its old term; saving deletes them.", and the save deletes them and their `se_` docs (SC-C3b). Since SC-D1 the save also puts that class's assignments of the old term back on the old term's end.                                                                                                       |

Since SMS-157 (owner, 2026-12-25), SC19 holds only while a block's window is open: once today is past its latest session date (120 days after a time block's end), the app stops offering Add a session, Change session and Undo for it. The rules keep SC19 as written. See section 17, "Follow-ups (SMS-157)".

## 3. Terminology (also for code comments)

| Term                | Meaning                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Timetable**       | The recurring weekly pattern: `timetable_slots` (SCHEDULE_PAGE_REDESIGN_SPEC.md D1).                                              |
| **Schedule**        | The dated view built from the timetable, days off and session changes.                                                            |
| **Session**         | One meeting of one subject with one class on one date (every slot of that subject and class that day).                            |
| **Session pattern** | The dates a subject's frequency gives (weekly days, fortnight or custom dates), inside the block's dates, minus days off.         |
| **Session change**  | A stored exception to the pattern: **postponed** (to a date, or TBD), **cancelled**, or **added**.                                |
| **Original date**   | The pattern date a postponement or cancellation takes away.                                                                       |
| **New date**        | Where a postponed or added session is; `null` while TBD.                                                                          |
| **TBD**             | "To be determined": a postponed session with no new date yet.                                                                     |
| **Standard mode**   | `calendarMode: "academic_year"`: years that hold terms. **Custom mode** is `calendarMode: "custom"` (time blocks).                |
| **Block dates**     | A time block's start and end (its year doc and term doc together).                                                                |
| **Runs past**       | A subject whose moved or added session falls after its block's end (custom mode only).                                            |
| **Subject end**     | For one class, the later of the block's end and the subject's latest session: the end its register, Schedule and assignments use. |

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
  originalDate?: string; // postponed, cancelled; absent for added
  newDate: string | null; // postponed (null = TBD), added; null for cancelled
  startTime?: string; // "HH:MM"; absent: see "Times" below
  duration?: number; // minutes; set together with startTime
  reason: string;
};

/** The subject's sessions for one class between two dates: the pattern, minus moved-away and cancelled dates, plus moved-to and added dates. */
sessionDatesFor(subject, classId, calendar, changes, from, to): SessionDate[];

/** The later of the block's end and the latest moved-to or added date among the changes passed (custom mode); the block's end otherwise. */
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
- Docs of kind `end` (section 5.2), changes for a subject or class that no longer exists or are no longer linked (the class left the subject's `classIds`; the admin list shows them with Delete), and changes whose `termId` isn't the class's current term (SC29, until they are deleted) are skipped.
- **Times:** a moved session without `startTime` keeps the original day's slots (their times and count, so a day of two slots stays two meetings). An added session without `startTime` uses the subject's earliest slot of the week. A set `startTime` and `duration` replace these with one meeting. When the subject and class have no slot at all, the dialog requires a time.
- `subjectEnd` counts every change it is given, so its caller (SC-C) passes only the changes `sessionDatesFor` applies; a postponement whose original date left the pattern must not extend the subject's end.
- Dates are Jamaica's (`src/lib/isoDate.ts`).

The engine replaces, behind the same tests:

- `isSubjectSessionDay`, `sessionDatesOf` and `dayOffSessionsOf` callers (register, overdue count, `academicCalendarSave.ts`);
- `meetsOn` in the offline prefetch, which becomes the engine's `mayMeetOn`: the same calendar-free rule (weekly days or custom dates), so the prefetch reads no calendar. Being exact would cost more reads than the extra register it saves (owner, 2026-12-24);
- the date loop shared by `upcomingClasses` and `classDatesInRange` (one generator, two thin wrappers).

## 5. Data and rules

### 5.1 Collection

`institutions/{institutionId}/sessionChanges/{id}`, with fixed ids shaped like the registers' (`sa_…`), so rules can check an id against its fields (Firestore's own ids contain no underscore):

- postponed or cancelled: `sc_{subjectId}_{classId}_{originalDate}`, so one session can't be changed twice;
- added: `sc_{subjectId}_{classId}_add_{newDate}`. Its date is fixed by the id: moving an added session deletes it and creates another in one transaction.

| Field                                     | Type                                        | Notes                                                 |
| ----------------------------------------- | ------------------------------------------- | ----------------------------------------------------- |
| `institutionId`                           | string                                      | matches the path                                      |
| `subjectId`, `classId`                    | string                                      | never change; match the id                            |
| `termId`                                  | string                                      | the class's term (block)                              |
| `kind`                                    | `postponed`/`cancelled`/`added`             | only postponed ↔ cancelled (SC22)                     |
| `originalDate`                            | ISO date                                    | postponed, cancelled; never changes                   |
| `newDate`                                 | ISO date or `null`                          | postponed (`null` = TBD), added; `null` for cancelled |
| `startTime`, `duration`                   | `"HH:MM"` (15-minute steps), minutes 15–480 | optional; both or neither (section 4)                 |
| `reason`                                  | string, 1–200 characters                    | required; visible to the class (SC17)                 |
| `createdBy`, `createdByName`, `createdAt` | uid, string, timestamp                      | set on create                                         |
| `updatedBy`, `updatedAt`                  | uid, timestamp                              | every write                                           |

### 5.2 Subject end (for assignments)

Rules can't query, so a subject's latest session past its block's end is kept in one more fixed doc in the same collection, per class, since assignments carry `subjectId`, `classId` and `termId`: `se_{subjectId}_{classId}_{termId}`, with exactly `{ institutionId, kind: "end", subjectId, classId, termId, endDate, changeId, updatedBy, updatedAt }`, where `changeId` names the change whose new date is `endDate`. Only custom mode writes it, and only when a session runs past the block's end. Another class of the same subject keeps the block's end.

- Every change, edit or undo that moves the subject's latest date rewrites it in the same transaction (deleted when nothing runs past any more).
- **The class's assignments follow it.** A run-past assignment's `termEndAt` is the end of the `se_` doc's `endDate` (`jamaicaEndOfDay`); it caps the closing date (S23) and sets when submission files are removed (`fileRemoval.ts`). Whenever the class's subject end moves, the save rewrites `termEndAt` (and the closing time) on that class's assignments for the subject and term, planned like `termEditPlan` (`subjectEndAssignmentPlan` in `assignmentDates.ts`). **Since SC-D1** this runs in small batches right after the session transaction, not inside it: each assignment write's rules may read its gradebook column, and a several-session save has no room in its 20 documents. An admin's save moves all of the class's assignments for the subject; a teacher's moves their own (the read rules show a teacher only their own), and a co-teacher's takes the new end when next saved, as the form uses the subject end. A failed batch leaves the old end and the dialog says to open and save those assignments. A block-date edit keeps a run-past assignment on its subject end while that still runs past the new end. Without this, a later edit would match neither end and be refused, and files would go at the old end. Submissions already handed in keep their `filesDeleteAt`, as with a term edit today.
- **It never moves back past an assignment.** If a smaller end would leave an assignment of that subject, class and term due or closing after it, the dialog lists those assignments and refuses to save until they are moved (the same rule as shrinking block dates, section 6.1). A teacher's save checks only the teacher's own assignments.

### 5.3 Rules (`firestore.rules`, nested match)

- **Read:** signed in and in the school. Students and parents get the school's changes and the app shows only their own classes, as registers and timetable slots already do (the "own class(es)" in section 8 is the app's filter).
- **Create, update, delete:** in the school, and either `isAdminOrAbove()` or `isTeacher()` with `request.auth.uid in get(.../subjects/{subjectId}).data.teacherIds`. Subject registers allow only `isAdmin()` and regular teachers; SC2 deliberately allows senior teachers in `teacherIds` and super admins here.
- **Shape (`sc_` docs):** `keys().hasOnly([...])`; ISO dates; `kind` in the list; `originalDate` present exactly when `kind` isn't `added`; `newDate` an ISO date for `added`, a date or null for `postponed`, null for `cancelled`; `reason` string of 1–200; `startTime` matches `^([01][0-9]|2[0-3]):(00|15|30|45)$`; `duration` 15–480; both or neither; `createdBy == request.auth.uid` on create; `subjectId`, `classId`, `termId`, `originalDate` unchanged on update, and `kind` only between `postponed` and `cancelled` (SC22); the id matches the fields; `termId` equals the class's `termId` on create and update (one `get` of the class), so no one can borrow another block's end for the date limit. A delete is also allowed, without the register checks, when the class's `termId` is no longer the doc's (SC29), and by an admin when the subject, class or term it hangs off is gone (`!existsAfter`), so deleting one of those takes its changes even when a moved session has a saved register (SC-C1), or when the class was taken off a class-scoped subject (`classScope == 'class'` and the class not in `classIds`; the block's Session changes list, SC-D2). A subject without those fields, or a school-wide one, counts as covering every class. Each such delete reads up to three docs, so the app sends them in batches of six, after the record's own batch; an `se_` delete is checked first and reads nothing more for an admin.
- **Saved registers (SC19, SC23):** the register ids are fixed (`sa_{subjectId}_{classId}_{date}`), so the rules check them with `exists()`, no query: a write is refused when the register of the original date exists, and an update or delete is refused when the register of the stored `newDate` exists. The nested `subjectAttendance` read rule already parses the same id.
- **Date limit (SC6, SC18):** `newDate` is never before the term's `startDate`; it is at most the term's `endDate` in standard mode, and at most 120 days after it in custom mode (one `get` of the term, one of the institution for `calendarMode`). The dates are ISO strings: turn them into timestamps the way `jamaicaEndOfDay` does and compare with `duration.value(120, 'd')`.
- **Shape (`se_` docs):** their own key list; the id matches `subjectId`, `classId`, `termId`; `endDate` after the term's end and within the 120 days.
- **The `se_` doc can't stand alone:** on create and update, `getAfter()` of `sessionChanges/{changeId}` must exist, with the same `subjectId`, `classId` and `termId`, and `newDate == endDate`. So no one can extend assignment deadlines without a real, audited change. An `sc_` update or delete is refused while `getAfter()` of the class's `se_` doc still names it with a date it no longer has: the same save must rewrite or delete the `se_` doc.
- **Assignments (SC7, SC-D1):** `termEndMatchesTerm` also accepts the end of the assignment's `se_{subjectId}_{classId}_{termId}` doc, read with `getAfter()` (one more call, only when the term's end doesn't match).
- **A lone `se_` delete (SC-D1):** allowed only once nothing it names runs past the end after the save (`subjectEndGone`): the term's end has reached the doc's end (a block-date save; checked first, so that save reads only the term), or its change is gone, cancelled, without a date, or on a date the term's end reaches. The clean-ups (`sessionCleanUp`) still delete it when its class moved term or its subject, class or term is gone. Assignment writes add no other documents to the 20-document count: the term and the `se_` doc are already counted. Admins editing an existing assignment already skip this check.
- **Not in rules:** "a new date can't already be a session of that subject and class" (it depends on the pattern). The app checks it against the pattern and the loaded changes before saving, with no reads. A determined teacher could skip it; the Audit Log shows it.
- **Budget:** a save of one session is one transaction of up to three writes (change, `se_` doc, audit entry), or four when an added session moves (delete and create), plus one per assignment of the class when its subject end moves (5.2). The rules read the user doc, the subject, the class, the term, the institution and the `se_` doc (6 shared), one or two registers per session, and the change the `se_` doc names (1). The limit is 20 distinct documents for a whole transaction, so a save of several sessions (section 9.1) takes **at most 6**: 6 + 2 × 6 + 1 = 19. Each single write also has its own limit of 10 calls: an `sc_` write uses about 8 (user, subject, class, term, institution, two registers, the `se_` doc), the `se_`, assignment and audit writes fewer ([Firestore quotas](https://firebase.google.com/docs/firestore/quotas#security_rules)). Each session gets its own change doc and audit entry.
- **Size:** Firebase refuses rules over 256 KB of source or 256,000 bytes compiled. The deployed copy (`rules-build/firestore.rules`) has no comments and short internal names, and the build stops above 161,000 bytes of it, about 250,000 compiled. Measured: SC-C1's rules compile to about 223,100 bytes with short names (259,207 without). Check the build's size line in each PR that changes rules (`docs/firebase/firebase-rules.md`, "Measuring the compiled size").

No composite index: pages read `where('termId', 'in', [...])` (at most 30 terms) and sort in memory.

### 5.4 Saving

Every save runs in a Firestore transaction that reads the change doc, the `se_` doc and the registers the rules check (by id, so a register saved a moment earlier is seen), so two editors can't overwrite each other unseen. Transactions can't query, so the class's assignments (5.2) are read just before it and written inside it. The loser of a race gets "This session was changed by someone else. Reload to see it." Session changes need a connection (SC9): offline, the dialog says so and Save is disabled.

### 5.5 Audit Log

| Event                   | Who                 | Label                     | Target               | Detail (max 300)                                                        |
| ----------------------- | ------------------- | ------------------------- | -------------------- | ----------------------------------------------------------------------- |
| `session_change`        | admins and teachers | "Session changed"         | class id, class name | "Subject A: 1 Dec 2026 postponed to 12 Jan 2027. Reason: …"; "… undone"; a leftover deleted from the block's list (SC-D2): "… Deleted: its class moved to another term" |
| `time_block_dates_edit` | admins              | "Time block dates edited" | term id, block name  | "Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026"                        |

Every entry has the nine keys of `AUDIT_ENTRY_KEYS` (`src/lib/auditEntry.ts`). Both events join `AuditEventType`, `AUDIT_EVENT_LABELS`, `ACADEMIC_EVENT_TYPES` (17 → 19, under Firestore's 30-value `in` limit), the rules' allow-lists (admin branch both; teacher branch `session_change`) and the drift guard test. The entry is written in the same transaction as the change (AUDIT_LOG_ACCOUNT_ACTIONS_SPEC.md 7.5 style). The detail is cut to 300 characters, reason last.

## 6. Time block dates

### 6.1 Edit dates (custom mode)

An **Edit dates** button on each block card (`CustomTimeBlocksSummaryView.tsx`), beside "Edit session days" and "Days off". One shared save, `saveBlockDates()` in `src/lib/blockDatesSave.ts` (its own file, as `academicCalendarSave.ts` is near the line limit), with the pure rules in `src/lib/blockDates.ts`:

1. **Plan:** `planTermEdit` (`termEditSave.ts`) lists the assignments the new dates affect; for each class of the block, one `limit(1)` read for general registers (`classId` + `date`) and one per subject (`subjectId` + `classId` + `sessionDate`) on each side outside the new range, on the existing indexes (section 1.2), so no new index; the session changes and days off outside it come from what the page already holds.
2. **Refuse** to shrink past a saved register or a session change (an `se_` end needs no check of its own: its date is a change's new date); **warn** about days off left outside (they stop counting) and offer to delete the ones an admin added. Holidays from the rules can't be deleted (H9), so they stay stored and count again if the block grows back over them (owner, 2026-12-24). Since SC-C1 the save reads the term's changes with one query (`sessionDocsWhere`) and passes them to `blockDatesRefusals`.
3. **Extending** offers the public holidays in the added range for review (`BlockHolidays`, `useBlockHolidayReview`, as when a block is created).
4. **Write:** the assignments first (`applyTermEdit`), then one batch with the year doc, the term doc (same dates, `status` by `termStatusFor`), any reviewed holidays, `holidayRebuildPending: true` when general registers exist (H11 of the public holidays spec), and the `time_block_dates_edit` audit entry.
5. **Clean up (from SC-C1):** the same batch deletes any subject-end doc (`se_…`) the new end reaches or passes, since those sessions no longer run past. Since SC-D1 the save's assignment plan gives the assignments that carried its end the new block end, and keeps each assignment whose class's subject end still runs past the new end on that subject end (section 5.2).

A shrink is also refused when it would leave a moved session more than 120 days past the new end (SC18).

Only institution admins edit block dates (SC25).

TermForm, for a term that belongs to a custom block, calls the same save, so the pair can no longer drift (SC-B1, for institution admins). It can't list public holidays, so dates that add days to the block's year are refused with a line that sends the admin to Edit dates; a rename or shorter dates save. For a block's term the form shows "A time block's status follows its dates." in place of the Status choice, as the save sets the status. In custom mode the Terms list offers Edit to institution admins only and no Create (SC25, SC26; from SC-B2).

In standard mode TermForm keeps `useTermDateSave`, with the same refusal added (from SC-C): a term's dates can't shrink past a session change's original or new date (the list says which subject and class). Standard mode has no `se_` docs.

### 6.2 "Dates differ" (SC11, SC12)

When a block's year and term dates disagree:

- **Admin:** a notice on the card: "This block's dates differ: 5 Oct–14 Dec 2026 (days off, holidays) and 5 Oct–18 Dec 2026 (registers, Schedule)." A choice of the two ranges, the term's preselected and labelled **Recommended**, and **Make them match**, which opens Edit dates filled with the chosen range, so the same checks, holiday review and days-off choices apply before `saveBlockDates()`.
- **Spectator:** the same notice, no button.
- **Teacher:** a one-line note above the subject register: "Your time block's dates are being checked. Registers use 5 Oct–18 Dec 2026."

### 6.3 Repair script (SC13–SC15)

`scripts/check-time-block-dates.mjs` with pure logic in `scripts/checkTimeBlockDatesLogic.mjs` (+ `.d.mts`), shaped like `sync-rtdb-members.mjs`:

- `--key`, `--project` (checked by `projectKeyOrExit` in `adminCli.mjs`), `--institution-id`, `--apply`, `--use-year=<termId>` (repeatable; a block is named by its term's id, as `activeTimeBlocks` keys it; an id that names no block stops the run before anything is written), `--max-reads`, `--help`.
- Reads only custom-mode schools' `academicYears` and `terms`. For a termless year: one `limit(1)` query each on the `academicYearId` collections (section 1.2) by its id (use; classes and slots carry only a term id, so they can't point to it), and its `nonSchoolDays` (to delete with it). Counts before reading, with a `--max-reads` guard (default 5,000).
- **Dry run** prints, per mismatch, both ranges and "would use: term" (or "year" when named) or "needs the app: …"; per termless year, "would delete (with N days off)" or "kept: in use by …"; per year that holds several terms (from before the school chose custom mode), "fix in the app"; per term with no year (or a missing one), "term outside every block: fix in the app" (report only, SC26). No names of people.
- `--apply` writes the chosen dates to the doc that differs (the year with the term's dates, or the term with the year's dates and its status), with a `time_block_dates_edit` Audit Log entry by "Admin Script", and deletes unused termless years with their days off (no Audit Log event exists for that; the run log keeps the ids). These go to "needs the app" instead (the owner's choice, 2026-12-24):
  - a match that makes the year longer: Make them match lists the public holidays of the added days, and the holiday rules live in the app's TypeScript;
  - with `--use-year`, a saved register in a day the term loses (one `limit(1)` query per class of the block, per lost span and per subject, as `findRegistersOutside`);
  - with `--use-year`, a term whose end moves while it has assignments (one count read): Edit dates moves them, so no `termEndAt` is left mismatched;
  - from SC-C, a session change or `se_` end outside the new dates.
- A pair where either doc lacks an ISO start or end date is reported "needs the app: a date is missing" and never written.
- **The public registration list:** `registration_directory/{id}.openTimeBlocks` offers every active year as a programme, and the app refreshes it when an admin opens Institution Profile (`RegistrationDirectoryToggle.tsx`) and, since SMS-157, drops a deleted block from it (`registrationDirectorySync.ts`), so a re-dated year stays listed as it was until then (the rules' `exists()` refuses a registration for a deleted year). After its own fixes the script compares the list with the school's active years (one read) and, with `--apply`, rewrites only `openTimeBlocks`, `updatedAt` and `updatedBy`; when no time block stays open it reports "needs the app" instead, as the app leaves the list then too.
- The date helpers repeat `src/lib/blockDates.ts` and `termStatusFor` in plain JavaScript; `checkTimeBlockDates.test.ts` keeps them in step, and `YEAR_USE_COLLECTIONS` equal to the year kinds of `BLOCK_USE_KINDS`.
- Listed in `scripts/README.md`; a monthly row in `docs/maintenance/RECURRING_TASKS.md`.

## 7. Where each page changes

| Page or piece                     | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subject register                  | Week bounds and `isReadOnly` use the **subject end**; columns come from `sessionDatesFor`; moved and added columns show "Moved from 1 Dec" / "Added"; a postponed or cancelled date shows a muted column "Postponed · moved to 12 Jan" / "Cancelled", with no cells and never tagged "Overdue" (`isOverdueDate` takes the changes); **Change session** on each column header without a saved register, past dates included (SC19), and not on a moved or added column whose register is saved (SC23); an **Add a session** button above the grid (section 9.1); a TBD count that opens a panel on the register listing that subject and class's TBD sessions, each with **Change session** (teachers can't open the Academic Calendar). Past the block's end, only that subject's moved and added dates show. |
| Schedule page                     | Slots still give the times; `buildWeek` takes session changes: the original date shows a muted card ("Postponed · new date TBD"), the new date a normal card with "Moved from …". `clampWeek` and week arrows reach the subject end for staff and students of that class. `weekDays` also shows Sunday, or a Saturday the term doesn't meet on, in a week with a moved or added session that day.                                                                                                                                                                                                                                                                                                                                                                                                             |
| Home (next class, calendar marks) | The shared generator includes moved and added sessions and drops postponed and cancelled ones. The dashboard week (`DashboardWeek.tsx`: teacher and parent dashboards, teacher profile) follows the Schedule page through `buildWeek`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Home TBD banner (SC5)             | Institution admins, regular and senior teachers (their own subjects): "N sessions are waiting for a new date" with up to five links ("Maths · 1A · postponed from 5 Oct 2026") to the Subject Register at that subject, class and week, then "and N more" (SC-D2). Only sessions in terms the register can open now, without leftovers; nothing while there are none. No Dismiss. |
| Overdue count (today only)        | Today's postponed, cancelled or TBD session never counts; a session moved or added to today counts like any other.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Offline prefetch                  | Picks today's registers with `mayMeetOn` (no calendar read, SC-A); from SC-C it also reads a register a session was moved or added to today.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Offline registers                 | A register queued offline and sent after its date was postponed or cancelled still saves (the register rules don't read session changes). The register shows that column with "Saved after this session was changed", and the admin list flags the change to undo or keep.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Lesson plans (L5)                 | `dateWarnings` (`lessonPlanDates.ts`) takes the changes: a moved or added date is a session, so neither "outside the block" nor "doesn't meet on this day" warns; a postponed or cancelled date warns. `lessonPlanOutdated.ts` doesn't flag "term ended" for a run-past subject until its subject end. Built in SC-D3: the editor reads the term's changes (the register's cache) for the plan's subject and chosen classes; a moved or added date is still checked for days off; a postponed or cancelled date warns once per class, naming it ("1A's session on this date was moved to 19 Jan 2027."; TBD spelled out as "to be determined"), with no button to swap the date; a plan with several classes waits for the latest of their subject ends.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Assignments                       | The due-date limit for a subject is its subject end (SC7); the form says why when it is past the block's end. `termEndAt` follows the subject end (5.2). Built in SC-D1: the form reads the class's `se_` doc and says "This subject's sessions for this class run to …, past the block's end, so it may be due up to then." Known gap: once the block's end date has passed the form no longer offers its term, so a new assignment can't be created for a run-past subject (ISSUES_AND_GAPS item 100; BACKLOG.md "Create assignments after a block's end").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Grade-entry tracking              | A due date after the term's end counts in the last period (SC28). Built in SC-D3: the last period's filter has no end date (any date after the term), while its label and shown dates stay; results already belong to the term, so nothing from another term comes in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| My Attendance by subject          | Unchanged: it counts saved registers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| General registers, summaries      | Unchanged by session changes; a block-date edit flags a rebuild (6.1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Report cards, progress reports    | Unchanged; totals are as of when they are made.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Academic Calendar                 | Edit dates, Dates differ, and a **Session changes** button per block that opens its list (SC-D2; nothing is read until it's pressed): institution admins and spectators; TBD first, then by date; a Subject filter; each row says what happened, the reason and who, and opens the Subject Register at that subject, class and week (Change session and Undo live there). A change that no longer applies (its class moved term, its subject or class is gone, or its class was taken off the subject) says why and, for an institution admin, has Delete instead, which also deletes its `se_` doc and writes a `session_change` entry. For admins, a postponed or cancelled row whose original date later got a saved register says "Saved after this session was changed" (registers aren't readable by spectators). |
| Subject, class and term delete   | `deleteRecord.ts` deletes the record (a subject with its enrollments) in one batch, then its session changes in batches of six (Firestore doesn't cascade; each clean-up delete's rules read up to three docs, and a batch may read 20). A standard term delete takes its changes too (SC-C1). |
| Class term change (SC29)          | `ClassForm.tsx` counts the class's session changes in its old term and warns before saving. After the class doc is saved, follow-up batches delete those changes and their `se_` docs (the rules then see the new term) and (SC-D1) put the class's old-term assignments that end past the old term's end back on it (`classTermAssignments.ts`, found by their stored end, so saving again finishes the job). If the clean-up stops part-way, the leftovers show nowhere: the engine, the overdue count, Home and the Schedule keep only the changes of the class's current term, and the admin list (SC-D2) shows them with Delete.                                                                                                                                                                                                                                                                                                                                                                                          |
| Term delete (custom mode)         | SC21: `deleteRecord.ts` deletes the block's year doc, its days off (rule holidays too, SC24) and the term's session changes with the term, in one batch, and only when the block is unused (SC27: the dialog lists what still uses it). Institution admins only; the Terms list hides Edit and Delete from super admins in custom mode (SC25). No audit entry, as for a term delete today. The term's session changes go after the block's batch, in batches of six. In standard mode, and for a custom-mode term whose year holds other terms (one count read of the year's terms), the term goes alone with its changes.                                                                                                                                                                                                                                                                                                                                                           |
| School delete script              | `sessionChanges` joins `INSTITUTION_TREE` (`scripts/deleteInstitutionLogic.mjs`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## 8. Who can do what

| Action                              | Super admin | Institution admin | Senior / regular teacher | Student, parent | Spectator |
| ----------------------------------- | ----------- | ----------------- | ------------------------ | --------------- | --------- |
| See session changes and reasons     | yes         | yes               | yes                      | own class(es)   | yes       |
| Postpone, cancel, add, edit or undo | any school  | own school        | own subjects             | no              | no        |
| See the TBD reminder                | no          | yes               | own subjects             | no              | no        |
| TBD panel on the subject register   | yes         | yes               | own subjects             | no              | no        |
| Open the subject register           | yes         | yes               | regular: yes; senior: own subjects, view only (SC-C2) | no | view only |
| Session changes list per block      | no (SC25)   | yes               | no                       | no              | read-only |
| Edit block dates, Make them match   | no (SC25)   | yes               | no                       | no              | no        |
| Delete a custom block's term (SC21) | no (SC25)   | yes               | no                       | no              | no        |
| Edit a custom block's term (Terms)  | no (SC25)   | yes               | no                       | no              | no        |
| Create a term in custom mode        | no (SC26)   | no (SC26)         | no                       | no              | no        |
| "Dates differ" notice               | no (SC25)   | yes (acts)        | note on register         | no              | read-only |
| Repair script                       | owner only  | —                 | —                        | —               | —         |

## 9. UX and accessibility contract

### 9.1 The Change session dialog

Native `<dialog>` (DIALOGS_SPEC.md), loaded with `import()` only when opened. Steps, one screen:

1. **Which sessions:** the chosen date preselected; the subject's later pattern dates up to the block's end (after today, so none has a saved register) as checkboxes, so several can be moved at once, **at most 6** per save (the rules' limit, section 5.3). Once 6 are chosen, the other checkboxes are disabled, and the reason is shown.
2. **What happens** (radio group): **Move to a date** (a date per session; the time defaults as section 4 says and is editable in 15-minute steps) · **Postpone, new date TBD** · **Cancel session**. **Add a session** opens the same dialog from a button above the register, with a date picker, since the register shows only session dates; it always asks for a start time and length (owner, SC-C2), so it reads no timetable. An existing change also offers **Undo change**, and a postponed one can become cancelled, or back (SC22).
3. **Reason** (required, 200 characters, counter; hint from SC17).
4. **Save** / **Cancel**, with states: idle, checking (registers), saving, saved (focus returns to the column), error (message in `role="alert"`, nothing lost).

Prevention:

- a date with a saved register can't be chosen (disabled, with the reason);
- a change whose new date has a saved register can't be edited, undone or cancelled (SC23; the dialog says an admin must delete that register first);
- a new date that is already a session of the subject and class is refused;
- a new date on a day off or public holiday warns; the other way round, adding a day off on a date with a moved or added session warns in the Days off dialog and lists those sessions (as PUBLIC_HOLIDAYS_SPEC.md H6 warns about registers);
- a new date before the block's (term's) start, past the term's end in standard mode, or more than 120 days past it in custom mode, is refused (SC18);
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

| Cost                   | Size                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reads                  | One `sessionChanges` query per page per user, cached 10 minutes (`REFERENCE_STALE_MS`; kept off `PERSISTABLE_QUERY_ROOTS`, since it holds names); each costs the docs returned, at least 1. Students', parents' and a class's views read only their classes' changes (`classId in`); staff pages (the register, a teacher's week) read a term's (`termId in`). Home's next class and month marks share the class read with the Schedule and the parent's week (SC-C3b). SC-D1: a save that moves a subject end reads the class's assignments for the subject (a teacher's own only), and the assignment form reads the class's `se_` doc by id in custom mode, cached 10 minutes. Home and the Schedule also read each class's doc for its current term, only for the classes with changes in the shown terms: one read per class, cached 10 minutes and kept across reloads (`class` root, shared with the attendance term); none on a page without changes. SC-D3: the lesson-plan editor reads the term's changes (the same cached query); the lesson plans' outdated flag reads, in custom mode, the subject ends of blocks that ended in the last 120 days (no subject may run later), one query of two equality filters (`kind == "end"`, `termId in`, at most 30 blocks, no index) cached 10 minutes, and nothing when no block ended that recently; grade-entry tracking reads nothing new. SC-D2: Home's TBD banner (institution admins and teachers) runs one query of the school's postponed sessions without a date (`kind ==` and `newDate == null`, no index), cached 10 minutes, and shows only those in terms the register can open now (the active term or blocks, from the calendar Home already reads); a block's Session changes list reads the term's changes only when opened (the register's cache) and, for an admin, one register query per subject and class with a postponed or cancelled change (`sessionDate in`, on the existing `subjectId` + `classId` + `sessionDate` index), cached 10 minutes. The overdue count (admin and spectator Home, from 15:00) reads only today's changes (`originalDate ==` and `newDate ==` today), and the offline prefetch those moved to today, once a day per teacher. |
| Writes                 | Per change: 1–2 docs + 1 audit entry, plus one write per assignment of that class when its subject end moves (5.2). Block-date edit: a few docs + assignments moved (existing cost).        |
| Save checks            | 1–2 register reads by id per chosen date, inside the transaction.                                                                                                                           |
| Block checks           | Edit dates: 2–4 reads per class of the block, plus one `sessionChanges` query of the term at each Save (also for a standard term's dates). Term delete (SC27): about 19 count reads (18 kinds and the year's terms) when the dialog opens and again on Delete, plus 1 per day off. |
| Deletes                | A subject, class or term delete: one `sessionChanges` query (at least 1 read) and one write per change, in batches of six. A class moved to another term (SC29): one `classId ==` query when its Term changes in the form, one more at Save, then the same deletes, then one term read and one query of the class's old-term assignments (SC-D1). |
| Script                 | Monthly: 2 counts, the years and terms and 1 registration-list read per custom-mode school, 8 reads per termless year, and with `--use-year` the school's subjects and a few register queries per class. `--apply` writes 2 docs per fixed block, 1 per deleted year and day off, and 1 per out-of-date registration list. |
| Indexes, Storage, RTDB | None new.                                                                                                                                                                                   |

**Daily estimate:** a school of 300 users, each opening Home or the Schedule in about three separate 10-minute windows a day. Changes stay until undone, so they pile up over a term; at 100 in the term and about 5 per class: 270 students and parents × 3 × 5 ≈ 4,000 reads, plus 30 staff × 3 × 100 ≈ 9,000, about 13,000 a day. Read by term for everyone, the same school would cost about 90,000, which is why students and parents read by class (SC-C3a pre-PR review). A term with no changes costs 1 read a query. Spark allows 50,000 reads and 20,000 writes a day for the whole project. Writes stay small: a change is 2–3 writes plus that class's assignments when the subject end moves. Watch the usage page after SC-C ships.

## 11. Security

- Rules enforce school, role and subject; the doc id ties a change to one session (ASVS V4).
- Field allow-list, formats, lengths and the 120-day limit in rules and in the dialog (ASVS V5); the reason is plain text, rendered escaped, and visible to the class (SC17), so the hint warns against personal details.
- A teacher could postpone missed sessions to clear their "Overdue" tags. The rules refuse a change on a date with a saved register, and the reason, the audit entry and the admin's list make every change visible.
- The `se_` doc can push one class's assignment deadlines for a subject out by at most 120 days, and only through an audited change: the rules require the change it names to exist with that date (section 5.3).
- Deleting a block can't orphan registers, report card data or registrations (SC27).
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
- **BACKLOG:** "Finish a time block" (blocks never leave `active`); email reminders for TBD sessions; session changes in the offline outbox. Added in the spec PR.
- **ISSUES_AND_GAPS:** items 96–99: block date drift, the termless block and terms with no year (until the script has run and SC-B ships); blocks never finish. Added in the spec PR.

## 14. Pull requests

| PR    | Content                                                                                                                                                                                                                                                                       | Version             |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Spec  | This document                                                                                                                                                                                                                                                                 | none                |
| SC-A  | Session engine and the shared date generator, tests (with `fast-check` property tests). One visible fix: the subject register shows no session before the term's start or after its end. The offline prefetch shares `mayMeetOn` and reads no calendar.                       | patch               |
| SC-B1 | Block dates in the app: `saveBlockDates` (in `src/lib/blockDatesSave.ts`), Edit dates, Dates differ, TermForm routing, the `time_block_dates_edit` audit event                                                                                                                | minor; deploy rules |
| SC-B2 | Term delete in custom mode (SC21) with the rule-holiday delete rule (SC24) and the unused-block check (SC27); the Terms list in custom mode (SC25, SC26)                                                                                                                      | minor; deploy rules |
| SC-B3 | The repair script (SC13–SC15)                                                                                                                                                                                                                                                 | patch               |
| SC-C1 | Session changes, data: the collection and its rules with the `se_` doc, the `session_change` audit event (no writer yet), `INSTITUTION_TREE`, the subject, class and term deletes taking their changes, the block-date refusals with the real changes and the `se_` clean-up, the standard-mode term refusal | patch; deploy rules |
| SC-C2 | The Change session dialog with undo (the save and its planner) and the subject register (columns, Overdue tag, offline-register flag, TBD panel); senior teachers' register read; the user guide for the register | minor; deploy rules |
| SC-C3a | The Schedule page and the dashboards' week: postponed and cancelled lessons muted in place with the reason, moved and added ones on their new dates, a Saturday or Sunday column when one falls there, and weeks past the block's end; the mobile note | minor |
| SC-C3b | Home's next class and month marks, the overdue count, the offline prefetch, the class term change (SC29: the warning and the delete, and Home and the Schedule keep only each class's current term; the assignments' reset stays in SC-D) | minor |
| SC-D1 | Assignments follow the subject end (SC7): the assignments rule's `se_` end, the save's rewrite right after its transaction, the "never past an assignment" refusal, the form's limit and hint, block-date edits keeping run-past assignments, SC29's reset; a lone `se_` delete checks that its change no longer runs past the end (SC-C1 pre-PR review) | minor; deploy rules |
| SC-D2 | TBD reminder (SC5: Home banner), the Academic Calendar's per-block Session changes list (rows open the register; Delete only for leftovers), "Saved after this session was changed" flags; the clean-up rule also lets an admin delete a change whose class was taken off its subject; the register opens from a link | minor; deploy rules |
| SC-D3 | Grade-entry tracking (SC28), lesson-plan L5 and the outdated flag | minor |
| SC-D4 | Tours, and the user guide for what SC-C3 and SC-D add | minor |

Rules deploy before the app in every PR that changes them.

## 15. Test plan

- **Unit (Vitest):** the engine in a table (weekly, fortnightly, custom; move later, earlier, twice; TBD; cancel; add on a non-week day and on a Sunday; past the block's end; pattern edited after a move; orphan and `end` docs skipped; times kept from a two-slot day, from the earliest slot for an added session, and replaced by a set time); `subjectEnd`; the date limits; the script's planning (termless year with and without use); audit detail length; no "Overdue" tag on a postponed or cancelled column; `weekDays` with a Sunday session; deleting a custom block's term takes its year, days off and changes (SC21); a block extension deletes the `se_` docs it overtakes; the Terms list in custom mode (no Create; no Edit or Delete for super admins); the script reports a term with no year, skips a block whose chosen range would cut a register or change ("needs the app"), and keeps a termless year that a register or report card comment points to; a block in use is not deleted and the dialog lists what uses it (SC27); `dateWarnings` with a postponed and a moved date (no "outside" warning past the block's end); `outdatedReasons` for a run-past subject before and after its subject end; grade-entry tracking puts a due date after the term's end in the last period (SC28); a class term change deletes the old-term changes and `se_` docs and resets the assignments (SC29); a standard-mode term edit that would cut a change is refused; a change for a class no longer in the subject's `classIds` is skipped; the assignment plan when the subject end grows, shrinks and goes.
- **Property tests** (a dev dependency such as `fast-check`, owner's OK needed): no duplicate dates; no moved-from date in the result; every moved-to date in it; adding then removing a change gives back the pattern.
- **Mutation tests** (a dev tool such as Stryker on `src/lib/sessions/`, owner's OK needed) to show the tests catch changed logic.
- **Rules (emulator):** teacher of the subject (regular and senior) / other teacher / student / parent / spectator / other school; bad fields, long reason, id mismatch, changed original date; a cancelled change with a `newDate`; postponed ↔ cancelled allowed, added → cancelled refused; a saved register on the original date (refused) and on the new date (update and delete refused, SC23); 120 and 121 days past the end; a day before the term's start; standard mode past the term; a 6-session transaction allowed and a 7-session one refused by the 20-document limit; a `termId` that isn't the class's (refused); deleting a change after its class moved term (allowed, even with a register on the original date, SC29); an `se_` doc written alone, or naming a change with another date (refused); an `sc_` undo that leaves the `se_` doc naming it (refused); an assignment rewritten to the new `se_` end in the same transaction (allowed) and to an end that matches neither (refused); a rule holiday deleted with its year (allowed) and alone (refused, SC24); a super admin deleting a year (refused, SC25); the `se_` doc and the assignment path; both audit events by role.
- **Drift tests:** `INSTITUTION_TREE` against the rules (existing test); the audit allow-list guard.
- **E2E** (against production only on the owner's word): `37-session-changes.spec.ts` postpones a QA session to a date and to TBD on the register, undoes it, cancels, and cleans up; `38-schedule-session-changes.spec.ts` seeds a subject, a slot and two changes and checks a class's Schedule week (the greyed cancelled lesson with its reason, the moved one in a Saturday column), then removes them.
- **Manual:** keyboard only, NVDA and VoiceOver on the TBD text, phone and tablet widths (DevTools device toolbar), dark mode.

## 16. Documentation to update

- **This spec:** status as PRs land.
- CUSTOM_CALENDAR_MODE_SPEC.md (status note, section 2 pair kept in step, term delete takes the year: SC21), SCHEDULE_PAGE_REDESIGN_SPEC.md, PUBLIC_HOLIDAYS_SPEC.md (moved dates and days off; the H9 exception, SC24), OFFLINE_ATTENDANCE_SPEC.md (calendar-free prefetch since SC-A, online-only changes), AUDIT_LOG_ACCOUNT_ACTIONS_SPEC.md (two events), LESSON_PLANS_FEATURE_SPEC.md (L5, the outdated flag), SUBMISSION_FILES_SPEC.md (due-date limit; `termEndAt` and file removal follow the subject end), `docs/GRADE_ENTRY_TRACKING.md` (SC28).
- `docs/firebase/firebase-rules.md`, `docs/guides/USER_GUIDE.md`, `docs/ISSUES_AND_GAPS.md`, `docs/BACKLOG.md`, `scripts/README.md`, `docs/maintenance/RECURRING_TASKS.md`, and the data inventory in `docs/compliance/LEGAL_AND_PRIVACY_COMPLIANCE.md` (section 3.3: `reason`, `createdByName`).
- Internal (git-ignored): DATA_MODEL.md, the mobile note (section 12), the SQLite brainstorm's read-store list.
- In-code comments: the engine's header (what counts as a session), the rules block, `saveBlockDates`.

## 17. Review log

Each pass checked the spec against the code on `main` and recorded what it changed.

### First review (2026-12-23)

- the case is described without naming the school, its subjects or its blocks;
- corrected the overdue count (today's registers only), the admin rule helper and the termless-year rule (SC14);
- document ids now carry prefixes like the registers' (`sc_`, `se_`), and the subject-end doc has its own key set;
- added decisions SC17–SC20 (reason visibility, the 120-day limit, past dates, undo);
- added the new-date limits, undo and edit, transactions, the audit entry's target, the rules budget, school and subject deletion, the mobile app, and a daily read estimate.

### Second review (2026-12-23)

- the register tags every past unsaved session **Overdue** (`RegisterGrid.tsx`), so the moved sessions do show as overdue there;
- a block is created in one batch; the Terms list's Delete, which removes only the term, is the likely source of termless years (SC21);
- the rules now check the saved register themselves (fixed ids, `exists()`), and a change locks once its new date has a register (SC23);
- `newDate` is null for a cancelled session; postponed and cancelled can switch (SC22); the subject end is per class;
- Sunday (and an unused Saturday) on the Schedule page, offline registers sent after a change, and the query cache.

### Third review (2026-12-23)

- the rules refuse deleting a holiday from the rules (H9), so SC21 needs a rules exception (SC24);
- the Academic Calendar and the year and days-off rules are for institution admins only, so the block tools stay theirs (SC25);
- teachers can't open the Academic Calendar, so their TBD list lives on the register;
- a save of several sessions is capped by the rules' 20-document limit; a block extension removes `se_` docs it overtakes; a new date can't fall before the block's start.

### Fourth review (2026-12-23)

- the Terms list's Create makes a term with no year in custom mode, which joins no block: hidden there (SC26), and the script reports such terms;
- the super admin's Edit on the Terms list would fail on the year doc like Delete, so SC25 hides both;
- the week on the teacher and parent dashboards and the teacher profile (`DashboardWeek.tsx`) uses `buildWeek` too; the lesson-plan warning lives in `lessonPlanDates.ts`.

### Fifth review (2026-12-23)

- classes and timetable slots carry only a term id, so the termless-year check now looks at the records that carry `academicYearId` (SC14);
- deleting a custom block's term is refused while anything points to the block (SC27);
- the block-date check queries per class on the existing indexes (subject registers use `sessionDate`);
- the `se_` doc names the change it comes from, so it can't be written on its own; a save takes at most 7 sessions.

### Sixth review (2026-12-23)

- an assignment's `termEndAt` (closing-date cap, file deletion) must follow the subject end whenever it moves, in the same transaction, so the rules read the `se_` doc with `getAfter()`;
- grade-entry tracking counts a due date after the term's end in the term's last period (SC28);
- a run-past subject's lesson plans aren't flagged "term ended" before its subject end; L5's "outside the block" warning is skipped for moved and added dates.

### Seventh review (2026-12-23)

- repaired section 6.1 step 4, which Prettier had turned into broken emphasis, and split out the clean-up step;
- the rules check a change's `termId` against its class, so no one can borrow another block's end; the save cap drops to 6;
- the repair script's `--apply` skips a block whose range would cut a register or change; a shrink is refused past the 120 days;
- assignments are read just before the transaction (transactions can't query); the subject end is per class in the terminology; two more docs to update.

### Eighth review (2026-12-23)

- moved the review notes here from the status block;
- "Add a session" starts from a button with a date picker, since the register shows only session dates;
- a save's write count now names the class's assignments; the "not in rules" check needs no reads, so the H6 comparison is gone.

### Ninth review (2026-12-23)

- SC20's undo names both dates that block it, matching SC23 and the rules;
- SC23 says only institution admins can delete the register that locks a change (`isAdmin()`);
- the rules budget adds Firestore's limit of 10 calls per single write next to the 20 per transaction;
- the free-tier section adds Spark's 20,000 writes a day.

### Tenth review (2026-12-23)

- SC25 no longer gives super admins the repair script: it needs the service-account key, so the owner runs it, as section 8 says;
- the subject register row in section 7 names the **Add a session** button from section 9.1;
- checked: super admins pass the school check (`inMyInstitution`) and the Audit Log's admin branch, so their session changes save with their audit entry.

### Eleventh review (2026-12-23)

- added SC29 (owner): a class's term can be changed on the Class form, which would have left its session changes naming the old term and, under the seventh review's term check, impossible to edit or undo; now they are deleted with notice, the engine skips any left over, and the rules allow that delete;
- checked and unchanged: `REFERENCE_STALE_MS` (10 minutes), the register page's 552 lines, 17 Academic audit types, nine audit entry keys, and the stripped rules size (about 172 KB).

### Twelfth review (2026-12-23)

Traced the other admin actions that touch session changes:

- standard-mode term edits (TermForm, `useTermDateSave`) now refuse to shrink past a change, as custom blocks already did (6.1);
- a class taken off a subject's `classIds` leaves its changes skipped, and the admin list offers Delete;
- adding a day off on a moved or added date warns in the Days off dialog;
- the terminology names the two `calendarMode` values; a school's mode is set once (CUSTOM_CALENDAR_MODE_SPEC.md section 4), so a mode switch needs no handling.

### Thirteenth review (2026-12-23)

- a session's time is now defined: a moved session keeps the original day's slots (a two-slot day stays two meetings), an added one uses the subject's earliest slot, and a set time replaces them with one meeting; `startTime` and `duration` come together, and the dialog requires a time when the subject has no slot;
- checked and unchanged: the subject register rules have no date limit, so a register on a date past the block's end saves (section 12 holds).

### SC-A built (2026-12-24)

- the owner chose a calendar-free prefetch: `mayMeetOn` replaces `meetsOn` with the same rule, so no calendar reads are added (section 4, the SC-A row);
- the subject register now stops at the term's start and end, as the session pattern (section 3) defines; before, the first and last weeks showed pattern dates outside the term;
- `fast-check` is a dev dependency for the engine's property tests; no mutation testing.

### Pre-PR review of SC-A (2026-12-24)

- a read-only check of production found no subject register dated outside its term in a term's first or last week (3 schools, 113 subject and class pairs, 85 reads), so the register's term-edge fix hides no saved register;
- the days-off index is not rebuilt per date: `indexNonSchoolDays` keeps one lookup per list, so the engine over a whole term builds it once;
- `subjectEnd` counts every change passed to it; section 4 now says SC-C passes only the ones the engine applies.

### SC-B planned and SC-B1 built (2026-12-24)

- the owner split SC-B into three PRs (section 14): SC-B1 the app's block dates, SC-B2 the custom-mode term delete and Terms list, SC-B3 the repair script;
- days off outside a shrink: only the ones an admin added are offered for deletion; holidays from the rules stay (H9 unchanged, no rules change);
- the session-change and `se_` refusals are a hook that SC-C fills;
- `saveBlockDates` lives in `src/lib/blockDatesSave.ts`; the extension's holiday review lists only the added days not already stored, so a holiday the admin turned off is never switched back on;
- TermForm routes a custom block's term through `saveBlockDates` for institution admins only; a super admin's term edit stays term-only until SC-B2 hides it (SC25);
- a rename alone writes no Audit Log entry; when only the year's dates move ("Make them match" with the term's range), the entry shows the year's old range.

### SC-B1 pre-PR review (2026-12-24)

- a public holiday an admin had moved to another date could be written over when a block grew back over its rule date: the added-holiday list now also skips a rule holiday whose fixed `ph_` id is stored (`holidaysToReview`);
- TermForm read the subjects list for every school; it now reads it only for a time block's term;
- the owner chose to send a lengthening from the Terms list to Edit dates (`termFormRefusal`) and to hide Status for a block's term;
- `blockDatesSave.test.ts` covers the reads and the batch; `firebase-rules.md` and PUBLIC_HOLIDAYS_SPEC.md note the audit event and the kept holidays.

### SC-B2 planned and built (2026-12-24)

- section 1.2 named only classes, timetable slots and assignments as carrying `termId`; eight more kinds do (exams, lesson plans, results, feedback comments, gradebooks, report cards, progress reports, disciplinary actions). The owner chose to check all 18 kinds before a block is deleted (SC27), one count read each, so nothing is left naming a deleted term or year; the dialog lists them by kind and count;
- the owner kept the delete on the Terms list only (no Delete on the Academic Calendar card);
- the `nonSchoolDays` delete rule allows a rule holiday when `existsAfter()` shows its year gone (SC24); every day in the batch names the same year, so the batch spends one call on it;
- the term's session changes and `se_` docs join the same batch in SC-C (`deleteBlockTerm`'s `extraDeletes`);
- super admins' `institutionId` is `*`, so the Terms list shows them no rows; Edit and Delete are still hidden from them in custom mode (SC25).

### SC-B2 pre-PR review (2026-12-24)

- a school made before the calendar-mode choice may hold years with several terms; the block delete would have taken such a shared year from its other terms. One count read of the year's terms now sends that case to the plain term delete (the owner's choice);
- Delete was clickable for the first render, before the check started; it now waits from the start;
- the checking line sits in a polite live region, so screen readers hear it;
- the check and the batch are not atomic: a class added in the seconds between them is not caught. Rules can't count; accepted for a rare admin action.

### SC-B3 planned and built (2026-12-24)

- a script can't list the public holidays of days a match adds to the year, so the owner chose to send that case to the app (Make them match), not to write it; both drifted blocks in production are this case;
- the spec had the script list assignments whose `termEndAt` no longer matches after a `--use-year` fix; that would leave them refused by the rules, so the owner chose "needs the app" whenever the term's end moves while it has assignments;
- each date fix writes a `time_block_dates_edit` Audit Log entry by "Admin Script", as the password-reset scripts do;
- a year that holds several terms is reported, not touched (SC-B2 pre-PR review).

### SC-B3 pre-PR review (2026-12-24)

- the public registration list offers every active year and is refreshed only when an admin opens Institution Profile; after the script deleted a termless year in production, the list still offered it. The owner chose to have the script check the list and, with `--apply`, rewrite its programmes;
- a pair with a missing date would have crashed the report; it is now "needs the app";
- the updates carry no precondition: a block changed in the app in the seconds between the script's read and its write is overwritten. Accepted for an owner-run script;
- the app's block delete (SC-B2) leaves the same gap until Institution Profile is opened; the monthly script catches it (ISSUES_AND_GAPS item 97).

### SC-C planned and SC-C1 built (2026-12-24)

- the owner split SC-C into three PRs, as SC-B was: C1 data, rules and deletes, with no way yet to make a change; C2 the dialog and the subject register; C3 the other pages, SC29 and the mobile note;
- `se_` docs are written and checked from SC-C, but assignments keep the term's end until SC-D, which brings `termEndAt` following the subject end, the assignments rule, the refusal to end a subject before an assignment, and SC29's reset of assignments;
- no mutation tests (owner): table and `fast-check` property tests only;
- a gap in 5.3: a class, subject or term delete would have been refused whenever one of its moved sessions had a saved register. An admin may now delete a change when the doc it hangs off is gone after the same write;
- a standard term delete takes the term's changes too, as a custom block's does; the block-date checks read the term's changes at Save (one query), not a page-wide list, so no page reads the collection until C2;
- an `se_` doc needs no refusal of its own in a block-date edit: its date is a change's new date, which is already checked;
- the emulator can't show the 20-document limit for 7 sessions: a create checks one register per session, so 7 creates stay well under it. The dialog's limit of 6 (section 9.1) is the guard.

### SC-C1 pre-PR review (2026-12-24)

- the clean-up deletes in one batch with their record could pass Firestore's 20-document limit: each reads its subject, class and term, so a class with changes in 18 or more subjects, or a term with changes across 9 or more subject-and-class pairs, would not delete. They now go in batches of six after the record's own batch; a failed later batch leaves leftovers the engine skips (owner: chunk them);
- an `se_` delete is now checked first, so a block-date save that deletes many reads nothing more for an admin;
- the emulator doesn't enforce the 20-document limit (one batch of 25 clean-up deletes passes there), like the 256 KB rules size; `rules-tests/sessionChanges.rules.test.ts` shows the batches the app sends are allowed;
- a lone `se_` delete by a subject's teacher is unchecked; SC-D hardens it with the assignments rule that reads it (owner: defer);
- sections 6.1, 7 and 10 now match the build.

### SC-C2 planned and built (2026-12-24)

- senior teachers in a subject's `teacherIds` now open the subject register, view only, with Change session (SC2 gave them the right, but the register was closed to them). The nested `subjectAttendance` read rule lets them read that subject's registers, saved or not yet saved, so the save can check them; saving a register stays with admins and regular teachers. Rules deploy before the app (owner);
- Add a session always asks for a start time and length, so the dialog reads no timetable (owner);
- "Which sessions" offers the later pattern dates up to the block's end, after today, so none of them has a saved register and listing them costs no reads (owner);
- the save reads the subject's changes again just before its transaction (one query), so the `se_` doc isn't built from a stale cache; the transaction itself lives in `src/lib/sessionChangeTransaction.ts`, taking the Firestore instance, so the rules tests run the app's own code;
- an undo asks for no reason: its audit entry says "… undone";
- a week whose only columns are postponed or cancelled dates still shows the grid, so the change can be undone there;
- one PR, minor; the e2e spec (`37-session-changes.spec.ts`) is written and runs only on the owner's word.

### SC-C2 pre-PR review (2026-12-24)

- an undo is refused while another session of the subject and class now falls on the original date (moved or added there once it was free): `sessionDatesFor` keeps one session per date, so the other session would have vanished from both dates. The message asks to move or undo that session first;
- Add a session refuses a missing or invalid date in the planner; the dialog has no form, so `required` alone let an empty date reach the rules, which showed a connection error;
- a postponed or cancelled date that another session now falls on is a "shared" away column: it shows neither that session's register marks nor "Saved after this session was changed", and stays locked while the date's register exists (SC19);
- after a save, the notice of what it did shows above the grid and takes focus, as the button that opened the dialog may have become another column (WCAG 2.4.3);
- a rules test runs the register's week query as a senior teacher of the subject, and as another; e2e 37 skips a week with no sessions instead of failing;
- the user guide's section 3.10 covers changing and adding sessions now, for teachers, senior teachers and admins, with the Audit Log row; tours stay in SC-D (owner).

### SC-C3 planned and SC-C3a built (2026-12-24)

- the owner split SC-C3 into C3a (the Schedule page and the dashboards' week) and C3b (Home's next class and month marks, the overdue count, the prefetch and SC29), and asked for the mobile note first: it is written (internal, not in the repository) for the owner to send;
- the owner chose to show a postponed or cancelled lesson's reason on its card, on one line, with the whole reason in its title and its accessible name;
- slots carry no subject pattern, so `slotChanges` (`src/lib/sessions/slotChanges.ts`) matches a change to slots by subject, class **and term**: a change of another term (SC29's leftovers) matches nothing, and a postponement whose original weekday no slot of the subject and class meets on any more is stale and shows nothing. A moved or added meeting never doubles a lesson the slot already has that day;
- the week arrows reach the latest session moved past the last block's end through `movedUntil`; a day holding a moved or added lesson drops its "No classes" or "outside the terms" label, while a holiday keeps its name (found in e2e 38's production run); a teacher's week has no class list before its slots load, so any change of the terms lets its arrows go on (an empty week shows as such);
- a moved or added lesson has no Edit or Delete on the Schedule page, as it is not the slot itself;
- no rules, index or write changes: one cached `sessionChanges` query of the calendar's terms per page (section 10).

### SC-C3a pre-PR review (2026-12-24)

- free tier: the Schedule and Home read every change of the school's terms for every viewer, and changes pile up over a term (at 100 changes, a 300-user school would read about 90,000 a day). Students', parents' and a class's views now read only their classes' changes (`classId in`, no index, allowed by the read rule); a teacher's week, staff only, keeps the term read. Only the changes of the calendar's terms are kept, so a class's earlier terms never extend the arrows. Section 10's estimate is redone;
- a week whose every lesson is postponed or cancelled showed "Nothing is scheduled this week" and hid the greyed cards that explain it; the empty message now waits for a week with no card at all (`cardCount`);
- the day chips' dot marks only days with a lesson that takes place;
- e2e 38 ran in production on the owner's word and passed after two test fixes (live data, an exact reason match); it also found a moved lesson's day still labelled "No classes", now dropped (a holiday keeps its name);
- out-of-date comments fixed; SCHEDULE_PAGE_REDESIGN_SPEC.md notes the session changes (days shown, cards, the read).
- a second review found nothing new in the code; it added rules tests for the two list queries (by class as a student and a parent, by term as a teacher, refused for another school), and e2e 38 passed again in production on the class read, leaving nothing behind.

### SC-C3b planned and built (2026-12-24)

- owner's answers: one PR (minor, no deploy); SC29 warns with a line under Term; the overdue count reads only today's changes; unit tests only, no new e2e;
- Home: `nextClass.ts` takes the changes laid on the slots (`slotChanges`, as on the Schedule): a postponed or cancelled lesson drops out of the next-class card and loses its month mark, and a moved or added one shows on its new date (not twice where the same slot already meets), with a mark even past the term's end. The read (`useHomeSessionChanges`) is the Schedule's class read, so a page that shows several reads once;
- overdue count: a session postponed or cancelled today doesn't count; one moved or added to today does, even on a day its pattern skips, while the subject still teaches the class and its register isn't saved; a change of another term than the class's (SC29 leftovers) counts for nothing;
- offline prefetch: a regular teacher's run also reads the registers of their subjects' sessions moved or added to today; without that read the pattern's registers are still fetched;
- SC29: the Class form counts the class's changes in its saved term once the Term choice differs, warns with a status line, and after the class's save deletes them and their `se_` docs, read afresh, in batches of six (the rules allow it once the class names the new term). A failure asks the admin to save again; the leftovers are skipped everywhere meanwhile. The assignments' reset to the old term's end stays in SC-D.

### SC-C3b pre-PR review (2026-12-24)

- no bugs found and no files to delete; still within Spark, with no rules, index or deploy changes;
- owner's choice: Home and the Schedule now keep only the changes of each class's current term (`currentTermChanges`, `useClassTerms`): the class's doc is read only for classes with changes, with the attendance term's cache key, and the Class form's save refreshes it on that device. Before, they kept the shown terms' changes, so a clean-up that stopped part-way could still show the old block's changes while that block was also active;
- the SC29 markup test renders the real warning and failure lines; section 7's SC29 row quotes the shipped wording and leaves the assignments' reset to SC-D; ATTENDANCE_REGISTER_SPEC.md and OFFLINE_ATTENDANCE_SPEC.md note the overdue count's and the prefetch's session changes.

### SC-D planned and SC-D1 built (2026-12-24)

- owner's answers: four PRs, each minor (D1 assignments with a rules deploy; D2 the TBD banner and the admin list; D3 grade-entry tracking and lesson plans; D4 tours and the guide); the admin list's rows open the Subject Register, where Change session and Undo already work, and only leftovers get Delete there; unit and rules tests only;
- the read rules show a teacher only their own assignments, so a teacher's save moves and checks their own, and an admin's all of the class's for the subject; a co-teacher's assignment takes the new end when next saved, as the form uses the subject end (owner);
- the assignments are written in small batches right after the session transaction, not inside it (section 5.2): each assignment write's rules may read its gradebook column, which a save of several sessions has no room for in its 20 documents;
- a block-date edit keeps a run-past assignment on its subject end while it still runs past the new end, instead of moving it back to the block's end;
- SC29's reset finds the class's old-term assignments by their stored end, so a save that failed part-way finishes on the next save even after the `se_` docs are gone;
- the lone `se_` delete checks the term's end first, so a block-date save that reaches many subject ends reads only the term; a rules test that deleted twelve ends without moving the end now moves it, as the real save does.

### SC-D1 pre-PR review (2026-12-24)

- no blocking bugs and no files to delete;
- owner's answers: record the gap below and fix the rest; add the line to the phone-app note;
- a new assignment can't be created for a run-past subject once the block's end date has passed, because the form hides ended terms (`pickableTerms`); editing one already saved works. Recorded as ISSUES_AND_GAPS item 100 and a BACKLOG.md entry, not built (owner);
- a failed assignment write after the session save is now logged (`reportError`), and the refusal names its dates as "18 Dec 2026" like the rest of the dialog;
- the assignment rules' comments now say the subject end is accepted, at up to two calls;
- behaviour tests with Firestore faked (`subjectEndAssignmentSave.test.ts`): which assignments the save reads by role, the refusal, the note when the write fails, and the class-term reset's filter;
- firebase-rules.md, SUBMISSION_FILES_SPEC.md, ISSUES_AND_GAPS item 91 and user guide 2.15 and 3.5 name the subject end; stale "SC-D" pointers here now say SC-D1 or SC-D2.

### SC-D2 built (2026-12-24)

- owner's answers: Home's banner gives the count and up to five links ("Maths · 1A · postponed from 5 Oct 2026"), then "and N more", like the ungraded-work banner; the per-block list opens from a "Session changes" button, read only when pressed; the "Saved after this session was changed" flag is included, cached; the clean-up rule is widened for a class taken off its subject, with a rules test;
- the Subject Register now opens from a link (`?subject=&class=&block=&week=`), over the remembered choice; a week after this one opens this week;
- the banner keeps only sessions that still apply (the class still in that term, the subject still there and teaching the class), the same test the list uses for its leftovers, so a leftover never shows on Home;
- the list works out leftovers only once the subjects and classes have loaded, so nothing looks deletable while they load;
- spectators got the list without the saved flag, on the belief that the register read rule left them out; it doesn't (`canReadAdminData()`), and SMS-157 gives them the flag;
- the flag reads by query (one per subject and class) rather than by id: the register read rule checks the stored doc's school, so a read of a register that was never saved is refused rather than returned empty.

### SC-D2 pre-PR review (2026-12-24)

- no data-losing bugs and no files to delete; still within Spark, with no new index or rules calls;
- owner's answers: fix everything found and update the docs below;
- Home's banner keeps only TBD sessions in terms the register can open now (the active term, or the active blocks' terms). A session of an ended term, or one over a break, gave a link the register couldn't follow until an admin moved the classes on (SC29). Between terms the banner shows nothing;
- the list marks up "TBD" for screen readers (9.3), and its Delete and Open in register are 44 px tall (9.2);
- the register drops its link parameters once read, so a reload after changing the picks keeps them;
- new tests: the list's whole delete batch (change, its `se_` doc and the audit entry) in the rules, and the saved-register queries and the delete batch with Firestore faked;
- ATTENDANCE_REGISTER_SPEC.md (the link), the read call-site inventory (a `sessionChanges` section) and AUDIT_LOG_ACCOUNT_ACTIONS_SPEC.md (the two session events, missing since SC-B and SC-C1) now say so;
- left as is: deleting a leftover whose class was taken off the subject also deletes its subject end, so that class's assignments past the block's end are refused only if edited again.

### SC-D3 built (2026-12-25)

- owner's answers: a date cancelled or postponed for one of a plan's classes warns, naming the class; a moved session's warning names the new date, with no button to swap it; the outdated flag waits for the latest subject end of the plan's classes; grade tracking's last period counts any date after the term's end;
- lesson-plan warnings take the term's changes of the plan's subject and chosen classes (`planSessionDays`, `lessonPlanDates.ts`): a moved or added date skips "outside", "doesn't meet on this day" and "no slot on this day", and is still checked for days off. A change whose date the subject's pattern no longer gives still counts here, unlike the engine, as the editor doesn't know the subject's pattern;
- `useSubjectEnds` (`sessionChangesQuery.ts`) reads the `se_` docs for the outdated flag, under the session changes' key, so a save refreshes it; the pre-PR review limited it to blocks that ended in the last 120 days (`recentlyEndedTermIds`, `lessonPlanOutdated.ts`), as the school's whole set grows each year;
- `periodFilterRange` (`gradeTrackingPeriods.ts`) opens the last period's end;
- unit tests and pins only; no rules, index or script.

### SC-D4 built (2026-12-25)

- owner's answers: a new Subject Register tour; a "Changed lessons" step in the Schedule tour; the lesson plan editor's and the assignment list's tour wording updated; no change to the admin's first-visit tour (Academic Calendar); steps whose target a week may lack are centred; the guide gets the tours and a check for gaps;
- `subjectRegisterTourSteps.ts`: spotlights the heading, the picks and the week bar (`WeekNavigator` takes an `id`), then centred steps; the button (`RegisterHeader.tsx`) shows once a subject and class are chosen; tour text spells out "to be determined";
- the guide's gap check found two gaps, now filled: the admin's Home banner for sessions waiting for a date, and a register saved offline after its session changed ("Saved after this session was changed");
- unit tests (`subjectRegisterTourTargets.test.ts`; the Schedule step's check moved to `scheduleTourTargets.test.ts` in SMS-157); no reads, writes, rules or index.
- pre-PR review (2026-12-25): offline saving is mentioned only "where your school has offline saving on" (the institution's outbox switch); the admin step, now "Where changes are listed", names each time block's Session changes list only for schools with time blocks; assignments "may then be due as late as" the last session; a spectator gets a short read-only tour and a super admin none (no button); the button's missing `title`, older than this PR, went to BACKLOG.md.

### Follow-ups (SMS-157, 2026-12-25)

The Known limits of SMS-147 to SMS-156, in one PR. Owner's answers: hide Add a session only where nothing fits; Home's banner drops a block 120 days after its end; a leftover delete resets the stranded assignments; build new assignments after a block's end; spectators get the saved flag.

- the register offers **Add a session** only on a week that overlaps the dates a session may be added on, from the term's start to its latest session date (`weekTakesSessions`, `sessions/plan.ts`): a year-calendar school's past-term weeks lose it, a block's 120-day tail keeps it;
- Home's TBD banner keeps an active block's term only while a postponed session can still get a date, up to 120 days past its end (`bannerTermIds`, `sessions/blockList.ts`); blocks stay active until "Finish a time block" (BACKLOG.md) is built;
- the same window closes the register's session tools: once today is past a block's latest session date (`sessionWindowOpen`, `sessions/plan.ts`), Add a session, Change session and Undo are gone and a line says why. This narrows SC19 (past sessions can be changed anywhere in the block) to the block's window, in the app only: the rules keep the date limits alone (owner, 2026-12-25; the rules file is near its size limit);
- deleting a leftover for a class taken off its subject also puts that class's assignments of the subject that end after the block's end back on it (`resetRunPastAssignments` with a subject, after the delete); a failure says the dates still need moving;
- the assignment form offers an ended block's term while the chosen subject's sessions for the class run past its end (ISSUES_AND_GAPS item 100): `usePickableTerms.ts` reads the `se_` docs of blocks ended in the last 120 days (`useSubjectEnds`, the Outdated flag's key), one query cached 10 minutes, custom mode only; the rules already accept the subject end;
- spectators see "Saved after this session was changed" in the block's list: the register read rule (`canReadAdminData()`) includes them; Delete stays the admins';
- deleting a block's year drops it from the public registration list, unless no block would stay listed (as the monthly script does); ISSUES_AND_GAPS item 97;
- the register tour says a session date gets its own Save button once marked; the shared Take a tour button has a title; the Schedule step's check moved to `scheduleTourTargets.test.ts`;
- unit tests (`sessionFollowups.test.ts`) and rules tests (a spectator's register query, a teacher's assignment in an ended block); no rules, index or script change.
