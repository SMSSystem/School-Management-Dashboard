# Lesson Plans Feature — Spec

> **Status (2026-11-29): LP4 built; the feature is complete** (LP1 to LP3 shipped as v2.67.0, v2.68.0 and v2.69.0). LP4 adds two page tours, one on the list and one in the editor (owner's choice, 2026-11-29), and the remaining guide and spec updates. LP3 added files, links to existing records, the homework's assignment, timetable slots, date and timing warnings in the editor, and the reflection; LP2 review, the template, duplicating and the outdated check. Decisions L1–L11 and O1–O9 were made by the owner on 2026-11-28.
>
> **Feature:** staff write a structured plan for a single lesson (one or more class periods): what students will learn, the key concepts, how it will be taught, what resources are needed and how learning will be assessed. Plans are reviewed by a head of department or an admin.
>
> **Primary roles:** `institution_admin`, `senior_teacher` and `regular_teacher` author plans; `spectator` reads them. Students and parents never see plans.
>
> **Later, above this feature:** **Syllabus** (one course, subject or programme for a term or semester) and **Curriculum** (a whole programme). Neither is designed here. See section 15 and the BACKLOG.

## Contents

1. [Background](#1-background)
2. [Decisions](#2-decisions)
3. [What a lesson plan holds](#3-what-a-lesson-plan-holds)
4. [Statuses and who does what](#4-statuses-and-who-does-what)
5. [Calendar modes, dates and weeks](#5-calendar-modes-dates-and-weeks)
6. [Outdated plans and the school template](#6-outdated-plans-and-the-school-template)
7. [Data model](#7-data-model)
8. [Firestore rules](#8-firestore-rules)
9. [Indexes and queries](#9-indexes-and-queries)
10. [Free-tier analysis](#10-free-tier-analysis)
11. [Pages and UI](#11-pages-and-ui)
12. [Tour](#12-tour)
13. [Order of work](#13-order-of-work)
14. [Code, configuration, scripts and tests](#14-code-configuration-scripts-and-tests)
15. [Deferred work](#15-deferred-work)
16. [Documentation to update](#16-documentation-to-update)
17. [Sources](#17-sources)

---

## 1. Background

Several things in the codebase shape this design:

- **The `lessons` collection is not for this feature.** `institutions/{id}/lessons` is an empty placeholder behind `/dashboard/list/lessons`, and its rules let every signed-in member read it, students and parents included. `docs/BACKLOG.md` keeps it for a separate future "Lessons" feature (what a scheduled lesson is). Lesson plans get their own collection, `lessonPlans`. `docs/firebase/MISCELLANEOUS_INFO.md` wrongly calls `lessons` "Lesson plan records"; that label is fixed in the docs pull request.
- **Lesson Notes are the closest model.** They are teacher-owned, scoped to a department, and carry files. The rules pattern (`lessonNoteReadableBy`, `seniorTeacherMayActOnLessonNoteData`), the file machinery (`documentUpload`, `blobStore.commitWithBlobs`, `lessonNoteFiles`) and the delete cascade are reused. Lesson Notes said they would not connect to Lesson Plans (LESSON_NOTES_FEATURE_SPEC.md decision 15). Here a plan can *link to* a note; the note doesn't change.
- **Lists download whole documents.** Since the rubric work (RUBRICS_UPLOAD_SPEC.md section 6.13), large content lives in a sub-document read only when opened. A plan's sections follow that rule.
- **Two calendar modes.** Academic mode has terms in a school year. Custom mode (CUSTOM_CALENDAR_MODE_SPEC.md) has time blocks that can run at the same time, each with its own school days and non-school days (SCHEDULE_PAGE_REDESIGN_SPEC.md D16–D18). `lib/schedule/scheduleCalendar.ts` already gives one view of both.
- **The Ministry's planning model.** The NSC curriculum documents link national, school and classroom planning through objectives, content, method and evaluation. They ask for differentiation by readiness: Ready, Near Ready, Not Ready. Common lesson templates add prior knowledge, timed activities, success criteria and a reflection after the lesson.

## 2. Decisions

| # | Topic | Decision |
|---|---|---|
| L1 | Roles | Institution admins, senior teachers and regular teachers write their own plans. Spectators read every plan, read-only. Students, parents and the super admin have no access. |
| L2 | Review | A plan goes **Draft → Submitted → Reviewed**, or **Returned** with a comment, which takes it back to editing. The author can't edit a plan while it is Submitted. |
| L3 | Reviewers | An admin reviews any plan. A senior teacher reviews regular teachers' plans in their own department, the same narrow rule as lesson notes and assignments. A senior teacher's own plan, and any plan whose author has no department or no senior teacher, is reviewed by an admin. |
| L4 | Timing | A plan has a subject, one or more classes, a term or time block, and one or more lesson dates. Linking the matching timetable slot(s) is optional. |
| L5 | Date checks | Lesson dates outside the term or time block, on a non-school day, or on a day the block doesn't meet show a **warning** but can still be saved (make-up classes happen). This applies in both calendar modes. Since session changes PR SC-D3, a date a chosen class's session was moved to, or added on, counts as a session, and a date whose session was postponed or cancelled warns, naming the class. |
| L6 | Week | The week number is worked out from the first lesson date and the start of the term or block, in both modes. A copy is stored on the plan for filtering and grouping. |
| L7 | Resources | A typed list of materials, web links (through the "You're leaving" dialog), links to existing Lesson Notes, Assignments, Rubrics and Exams, and uploaded files with the **same limits as Lesson Notes**: 12 files, 15 MB in total, up to 500 KB inline and up to 5 MB each through the Realtime Database. |
| L8 | Sections | Objectives, key concepts, prior knowledge, activities and procedures with timing, resources, assessment, differentiation (Ready, Near Ready, Not Ready), homework and follow-up, and a reflection after the lesson. |
| L9 | Reuse | A teacher can duplicate a plan. The school sets a template: which optional sections show, and their headings. |
| L10 | Offline | Saving needs the internet; the Save button is disabled while offline. Unsaved typing is kept in the tab, so an offline lock or a reload doesn't lose it. The offline outbox is not used. |
| L11 | Sidebar | Lesson Plans goes in the **CURRICULUM** group, next to where Syllabus and Curriculum will go. _Later change (2026-12-05, [SIDEBAR_REGROUP_BY_TASK_SPEC.md](SIDEBAR_REGROUP_BY_TASK_SPEC.md)):_ Lesson Plans now sits under **TEACHING**, with Subjects and Lesson Notes. |
| O1 | Admin's plans | An admin's own plan skips review: **Draft → Ready**. Ready is a final status, labelled differently from Reviewed. |
| O2 | Reflection | The author's own judgement after teaching. It can be written from the first lesson date, at any status. Reviewers can read it, but it is never reviewed. |
| O3 | Limits | At most **10 lesson dates** and **5 classes** per plan for now (see 3.3). Limits that scale with the plan's time span are deferred to the BACKLOG. |
| O4 | Deleting | The author can delete a plan until it is Reviewed or Ready. After that, only admins can. |
| O5 | Keeping plans | Plans are kept every year, never archived automatically. Admins alone get a "possibly outdated" indicator leading to a confirm screen (section 6). |
| O6 | Review badge | A count of plans waiting for review shows on the sidebar item, the To review tab and the Home quick actions, for admins and senior teachers. |
| O7 | Students | Students don't see plans. The future Syllabus feature will show them objectives (BACKLOG). |
| O8 | Template changes | Each plan records the template version it was written with. A plan on an older version is outdated, in its data and in the UI. Changing the template writes nothing to existing plans. |
| O9 | Schedule | Showing plans on the Schedule is deferred to the BACKLOG. |

## 3. What a lesson plan holds

### 3.1 Header (on the plan document)

- **Title**, up to 150 characters.
- **Subject** and **classes**, 1 to 5 classes, all taking that subject.
- **Term** (academic mode) or **time block** (custom mode).
- **Lesson dates**, 1 to 10, and optionally the **timetable slot(s)** they match.
- **Week**, derived (section 5).
- **Status** and the review fields (section 4).
- **Owner fields**, copied when the plan is first saved: teacher id, name, role and department.

### 3.2 Sections (in the body document)

| Section | Shape | Optional (template) |
|---|---|---|
| Learning objectives | A list, 1 to 20 items, each up to 300 characters | No |
| Key concepts | A list, up to 20 items | No |
| Prior knowledge | Text, up to 2,000 characters | Yes |
| Activities and procedures | Rows: phase (introduction, development, closure or other), title, minutes, description up to 2,000 characters; up to 20 rows. A running total of the minutes is compared with the lesson length. | No |
| Resources | Materials (a list, up to 30), web links (up to 10, same checks as lesson-note links), linked records (up to 20), files (L7) | No |
| Assessment | Rows: method and description (up to 10); optional success criteria text | No |
| Differentiation | Three texts: Ready, Near Ready, Not Ready (labels can be renamed by the template) | Yes |
| Homework and follow-up | Text, plus an optional linked assignment | Yes |
| Notes | Text, up to 2,000 characters | Yes |
| Reflection | In its own document (section 7); text fields for what worked and what to change | Yes |

Mandatory sections can be renamed but not hidden. Optional sections can be hidden and renamed.

### 3.3 Why 10 dates and 5 classes for now (O3)

- **Rules need fixed numbers.** A Firestore rule checks a list's size against a constant. It can't work out the span between two dates and scale a limit from it.
- **10 dates** covers a daily subject for two school weeks, or double periods across a longer stretch. That is the most a single lesson plan should span. Beyond that it is unit or syllabus planning.
- **5 classes** covers one lesson taught to the parallel streams of a grade. It also keeps the list document small. Lesson notes allow 20 classes because a note is shared material reused widely; a plan is one teacher's lesson.
- **Later:** store the plan's span in days, let the app scale the limits from it, and keep a fixed ceiling in the rules (BACKLOG).

## 4. Statuses and who does what

### 4.1 Statuses

| Status | Meaning | Who sets it |
|---|---|---|
| `draft` | Being written | Created as draft; the author can set it back from `returned` by editing |
| `submitted` | Waiting for review; locked for the author | The author (teachers only) |
| `returned` | Sent back with a comment; editable again | A reviewer |
| `reviewed` | Accepted by a reviewer | A reviewer |
| `ready` | An admin's own plan, final without review (O1) | The admin author |

The author may withdraw a Submitted plan back to Draft before it is reviewed (owner's choice, LP1).

### 4.2 Roles

| Action | Regular teacher | Senior teacher | Institution admin | Spectator |
|---|---|---|---|---|
| Create, edit own draft or returned plan | Yes | Yes | Yes | No |
| Submit own plan | Yes | Yes | No (uses Ready) | No |
| Mark own plan Ready | No | No | Yes | No |
| Read plans | Own | Own, plus own-department regular teachers' plans | All | All |
| Review (Reviewed or Returned) | No | Own-department regular teachers' plans | Any teacher's plan | No |
| Write the reflection | Own plan, from the first lesson date | Own plan, from the first lesson date | Own plan, from the first lesson date | No |
| Duplicate | Plans they can read, into a new draft of their own | Same | Same | No |
| Delete | Own plan until Reviewed | Own plan until Reviewed | Any plan, any status | No |
| Edit the school template | No | No | Yes | No |
| See the outdated indicator and confirm screen | No | No | Yes | No |
| See a plan's Outdated label | Yes | Yes | Yes | Yes |

## 5. Calendar modes, dates and weeks

- The term or time block list comes from `useInstitutionTerms`. Its labels use the existing helpers that say "Term" or "Time block" by mode.
- The editor starts a new plan on the current term, and the term narrows its Subject and Classes lists (`src/lib/lessonPlanScope.ts`; TERM_SUBJECT_CLASS_LINKING_SPEC.md TL20, 2026-12-26). A saved plan keeps its own subject and classes listed while its own term is chosen.
- School days and non-school days come from `useInstitutionAcademicCalendar` through `lib/schedule/scheduleCalendar.ts`, which already covers concurrent time blocks with their own days.
- **Warnings (L5), not errors:**
  - the date is outside the chosen term or block;
  - it is a non-school day for that term or block;
  - it is a day of the week that block doesn't meet (custom mode);
  - in the timing check, the total activity minutes exceed the lesson length (from the linked slot's duration when one is linked);
  - since session changes PR SC-D3 (SESSION_CHANGES_SPEC.md section 7), a session of a chosen class on that date was postponed or cancelled: one warning per class, naming it ("1A's session on this date was moved to 19 Jan 2027."; a date still to be set is spelled out). A date that is a moved or added session of a chosen class counts as a session: it isn't outside the block, on a day the block doesn't meet or off its slots' days, and is checked only for days off. The editor reads the term's session changes (the register's cached query).
- **Week (L6):** the number of whole weeks from the Monday of the term or block's start week to the Monday of the first lesson date, plus one. It is stored as `week` and worked out again whenever the dates or the term change.
- **Slots (L4):** `useWeekTimetable` (cache key `scheduleSlots`) lists the teacher's slots for that term, subject and class. Picking one checks its days against the chosen dates.

## 6. Outdated plans and the school template

### 6.1 The template (L9, O8)

- **Where (LP2):** admins edit it on `/dashboard/lesson-plans/template`, reached by **School template** on the list. Every section's heading can be renamed (1–60 characters); the optional sections (prior knowledge, differentiation, homework, notes, reflection) can be hidden; the three differentiation labels can be renamed. A hidden section still shows on a plan that already has content in it. Stored as `sections: { [key]: { heading, shown } }`, with `sections.differentiation.labels`.

- `institutions/{id}/lessonPlanSettings/template` holds `version` (a number starting at 1), each section's heading and whether it is shown, and `updatedBy`/`updatedAt`.
- Only an admin edits it. Saving it adds one to `version`.
- A new plan stores `templateVersion` equal to the current version. When the author next saves a plan, it moves to the current version.
- The template is read when the editor or list opens, and cached for 10 minutes (`REFERENCE_STALE_MS`).
- A school with no template document uses the built-in default, version 0.

### 6.2 Possibly outdated (O5)

A plan is "possibly outdated" when any of these is true:

1. its term or time block has ended, or its academic year is completed. Since session changes PR SC-D3, a time block whose subject's sessions run past its end for one of the plan's classes hasn't ended for that plan until the latest of those subject ends (the `se_` docs of blocks that ended in the last 120 days, read in custom mode only, cached 10 minutes, and not read when no block ended that recently);
2. its `templateVersion` is lower than the template's `version`;
3. neither `updatedAt` nor `confirmedCurrentAt` is within the last 12 months.

This is worked out in the browser (`lib/lessonPlanOutdated.ts`). Nothing is written when a plan becomes outdated.

### 6.3 Who sees what

- **Everyone who can read a plan** sees an "Outdated" label with the reason, in text as well as colour.
- **Admins** also see a warning indicator on the Lesson Plans page with the count of possibly outdated plans. It leads to the **confirm screen**.

### 6.4 The confirm screen

- **One term or time block at a time (LP2, owner's choice):** the screen picks a term or block (by default the one that ended most recently) and reads its plans with `termId ==`, newest first, 100 at a time with "Load more" (index `termId` + `firstLessonDate` desc). The list's warning counts only the plans already loaded and links here, so an admin never reads the whole collection.

- It lists possibly outdated plans, filterable by term or block, teacher, subject and reason. Teacher and subject narrow each other and go back to All on a term change (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL22).
- The admin ticks plans, or "Select all shown", and confirms they are not outdated.
- Each confirmed plan gets `confirmedCurrentBy`, `confirmedCurrentByName` and `confirmedCurrentAt`. That is one write per plan, in batches of up to 500, and the screen says the count before saving.
- A confirmed plan leaves the list until the next school year (reason 1 counts only once per year after confirmation) or the next template change (reason 2 compares versions again).
- Content and status don't change. Confirming isn't reviewing.

## 7. Data model

All paths are under `institutions/{institutionId}/`.

### 7.1 `lessonPlans/{planId}` (list document, about 1–2 KB)

```ts
type LessonPlanDocument = {
  institutionId: string;
  title: string;
  subjectId: string; subjectName: string;
  classIds: string[]; classNames: string[];      // 1 to 5
  termId: string; termName: string;
  lessonDates: string[];                         // 'YYYY-MM-DD', 1 to 10, sorted
  firstLessonDate: string;                       // lessonDates[0], for ordering and queries
  week: number;                                  // section 5
  slotIds?: string[];                            // up to 10
  status: 'draft' | 'submitted' | 'returned' | 'reviewed' | 'ready';
  templateVersion: number;
  teacherId: string; teacherName: string;
  teacherRole: 'institution_admin' | 'senior_teacher' | 'regular_teacher';
  departmentId?: string;
  submittedAt?: Timestamp;
  reviewedBy?: string; reviewedByName?: string; reviewedAt?: Timestamp;
  reviewComment?: string;                        // up to 2,000 characters
  confirmedCurrentBy?: string; confirmedCurrentByName?: string; confirmedCurrentAt?: Timestamp;
  attachments: LessonPlanFile[];                 // the files' metadata, 0 to 12 (as lesson notes keep theirs)
  attachmentIds: string[];                       // their document ids, same length; replaced the planned fileCount in LP1
  hasReflection: boolean;
  copiedFrom?: string;                           // the plan it was duplicated from
  createdBy: string; createdByRole: string; createdAt: Timestamp; updatedAt: Timestamp;
};
```

### 7.2 `lessonPlans/{planId}/body/current` (read when opened)

- **Linked records and slots (LP3):** each linked record keeps its title, so the plan shows it without a read. An assignment opens `/dashboard/list/assignments/:id`; a lesson note, a rubric or an exam opens its list (lesson notes and rubrics have no page per record, and an exam's student preview suits online exams only; deep links are in BACKLOG). The plan document keeps `slotLabels` beside `slotIds`, one label per slot (up to 10), for the same reason. A chosen slot the timetable no longer offers stays listed in the editor, so it can be removed; changing the subject or term clears the slots.

The sections in 3.2: `objectives`, `keyConcepts`, `priorKnowledge`, `activities`, `materials`, `links`, `linked` (`{kind: 'lessonNote' | 'assignment' | 'rubric' | 'exam', id, title}`), `assessment`, `successCriteria`, `differentiation` (`{ready, nearReady, notReady}`), `homework` (`{text, assignmentId?, assignmentTitle?}`), `notes`. With the caps in 3.2 the largest body stays well under 200 KB. The rules check each field's type and the list sizes.

### 7.3 `lessonPlans/{planId}/body/reflection`

`{ whatWorked, whatToChange, updatedAt }`, each up to 2,000 characters. It is a separate document so the author can write it after review without touching the reviewed content (O2).

### 7.4 `lessonPlans/{planId}/attachment/{fileId}`

These use the same shape and rules as lesson-note files (`LessonNoteAttachmentDocument`): an inline `dataUrl` up to about 500 KB, or a `blobKey` for a file in the Realtime Database. They use clean-up C1's shared record-files module in `src/lib/recordFiles/` (`recordFileLimits`, `recordFileDocs`, `recordFileDownload`, `recordFileBulkDownload`, `recordFileZip`), the `useRecordFilesDownloadAll` hook and `components/recordFiles/DownloadAllPanel`: LP3 adds `"lessonPlans"` to `RecordFileCollection` and binds the plan limits and wording. The `attachment.dataUrl` index exemption, which C1 added for lesson notes, already covers plan files, and the orphan sweep already counts `lessonPlans/*/attachment` paths.

### 7.5 `lessonPlanSettings/template`

See 6.1.

### 7.6 Duplicating (L9)

- **How (LP2, owner's choice):** Duplicate opens the New plan editor filled from the original (`/dashboard/lesson-plans/new?from={id}`): the same title and sections, no lesson dates, and the subject and classes only if the person may plan for them. Nothing is saved until Save, so the rules' "at least one date and class" never meets an empty copy.

Duplicating copies the plan's header and body into a new Draft owned by the person duplicating. Dates, slots, the homework's assignment, review fields, confirmations and the reflection are cleared. It sets `copiedFrom` and uses the current template version. **Files are not copied:** shared blob keys would break deletes, and copying would double the storage. Links to existing records are copied.

## 8. Firestore rules

New helpers, modelled on the lesson-note helpers (firestore.rules about lines 238–366):

- `seniorTeacherMayActOnLessonPlanData(data)`: a senior teacher in the same institution, the same department, on a regular teacher's plan.
- `lessonPlanReadableBy(data)`: `canReadAdminData()` (admins and the spectator), the author, or the senior-teacher check. No student or parent clause.
- `isValidLessonPlan()`: a `hasOnly`/`hasAll` key allow-list, string sizes, list sizes (`classIds` 1–5, `lessonDates` 1–10, `slotIds` ≤ 10, `slotLabels` one per slot), `status` in the five values, `templateVersion is int`, `attachments` 0–12 with `attachmentIds` of the same length.

Writes:

- **Create:** a teacher or admin of the institution. The owner fields must be the author's own: `teacherId == uid`, `teacherRole == myRole()`, the author's own department, `createdAt == request.time`, `status == 'draft'`.
- **Author update:** the owner, while the status is `draft` or `returned`. The owner fields and review fields are frozen. The status may become `submitted` for a teacher, or `ready` for an admin. `updatedAt == request.time`.
- **Withdraw:** the owner sets `submitted` back to `draft`, and changes nothing else.
- **How a write is checked:** one kind of change per write, chosen from what it changes (`lessonPlanUpdateAllowed`): the reflection flag, a confirmation, a review, a withdrawal (a submitted plan), or else the author's edit. Built this way because a chain of alternatives let one failing branch refuse a write another branch allowed.
- **Review update:** an admin, or the senior-teacher check, while the status is `submitted`. Only `status` (to `reviewed` or `returned`), `reviewComment`, `reviewedBy == uid`, `reviewedByName` and `reviewedAt == request.time` may change.
- **Confirm current:** an admin only. Only the three `confirmedCurrent*` fields may change.
- **Delete:** the owner while the status isn't `reviewed` or `ready`; an admin at any time.
- **`body/current`:** written in the same batch as the plan. The rules use `getAfter` on the plan for the owner and status checks, as lesson-note attachments do. Read with the plan's read rule.
- **`body/reflection`:** the owner only, at any status. The app offers it from `firstLessonDate`; the rules check only ownership (decided in LP3: rules compare dates in UTC, a few hours off at Jamaican midnight; see ISSUES_AND_GAPS).
- **`attachment/*`:** as lesson-note attachments, with this plan's read and write helpers, and written only while the plan is new, a draft or returned (LP3).
- **`lessonPlanSettings/template`:** read by any staff member and the spectator. Written by admins only, with `version` exactly one more than before.
- **Audit:** new event types `lesson_plan_edit` and `lesson_plan_review`, added to `AuditEventType` and the rules allow-list (`auditRules.test.ts`).
- **Spectator checklist** (firestore.rules lines 67–80): `canReadAdminData()` in reads only. The spectator is never named in a write rule.

Rules tests: a new `rules-tests/lessonPlans.rules.test.ts`, using the seeded users in `rules-tests/helpers.ts`:
- each role's read and write;
- each status change;
- the frozen fields;
- the narrow senior-teacher rule, both same and other department;
- the batch pairing with `body/current`;
- the reflection rule;
- the template version rule.

## 9. Indexes and queries

| Who | Query | Composite index |
|---|---|---|
| Any author, "My plans" | `teacherId == uid`, `orderBy firstLessonDate desc`, `limit 100` | `teacherId` + `firstLessonDate` desc |
| Senior teacher, department | `departmentId ==`, `teacherRole == 'regular_teacher'`, order, limit | `departmentId` + `teacherRole` + `firstLessonDate` desc |
| Senior teacher, To review | adds `status == 'submitted'` | `status` + `departmentId` + `teacherRole` + `firstLessonDate` desc |
| Admin and spectator, All | whole collection, order, limit | none (single field) |
| Admin, To review | `status == 'submitted'`, order, limit | `status` + `firstLessonDate` desc |
| Review badge | the To review queries as `getCountFromServer` | same as above |

- Week, subject, class, term and search are filtered in the browser over the loaded plans, at most 100. "Load more" pages with `startAfter`.
- Lists use `subscribeSnapshot` (one shared listener, kept open 5 minutes). Counts and the template use React Query with the `queryPolicies` windows. Plans are never stored in the persisted cache.
- Each index must be READY before the app deploys. They ship in the pull request's deploy notes as `firebase deploy --only firestore:indexes`.

## 10. Free-tier analysis

Spark limits: 50,000 reads, 20,000 writes and 20,000 deletes a day; 1 GiB of Firestore storage; 10 GiB of Firestore downloads a month; Realtime Database 1 GB stored and 10 GB downloaded a month. Each rules `get()` is a billed read.

| Action | Cost |
|---|---|
| Open the list | Up to 100 reads (shared listener, 5 minutes), plus the template (1 read, cached 10 minutes) |
| Open a plan | 2–3 reads (plan, body, reflection); files only when clicked (1 read each, plus Realtime Database bytes) |
| Save a plan | 2–3 writes (plan, body, audit), plus 1 per file changed; rules `getAfter` lookups count as reads |
| Review | 2 writes (plan, audit) |
| Review badge | 1 read per count query per 1,000 matches, cached 5 minutes |
| Confirm current | 1 write per plan |
| Duplicate | 2 reads, 3 writes |

**Worked example: a school with 40 teachers, each writing 10 plans a week.**
- **Writes:** about 1,200 for saving, plus edits and reviews, comes to roughly 2,000 a week. That is under 2% of one day's limit.
- **Reads:** 40 teachers opening the list twice a day is at most 8,000 reads a day. That is 16% of the daily limit, the largest share of the feature, and it falls as the shared listener and the 100-plan limit apply.
- **Firestore storage:** about 10 KB per plan, times 8,000 plans a year, is about 80 MB a year, about 8% of 1 GiB. Plans are kept (O5), so this grows each year. The outdated indicator helps admins delete what isn't needed.
- **Files are the main risk.** They share each school's 200 MB Realtime Database budget and the 700 MB global ceiling with lesson notes and assignments. The existing guards apply: the `blobStore` budgets, the monthly download gate, and the kill switches in LESSON_NOTE_12_FILES_SPEC.md sections 6–7. The editor encourages linking an existing lesson note instead of uploading it again, and duplicating copies no files.

## 11. Pages and UI

### 11.1 Routes and sidebar

- `/dashboard/lesson-plans`: the list.
- `/dashboard/lesson-plans/new` and `/dashboard/lesson-plans/:id/edit`: a full-page editor. It is not a modal: the form is long and works better on phones.
- `/dashboard/lesson-plans/:id`: the detail page.
- `/dashboard/lesson-plans/outdated`: the admin confirm screen.
- `/dashboard/lesson-plans/template`: the admin template page (LP2).

The route guard admits `institution_admin`, `senior_teacher`, `regular_teacher` and `spectator`; the edit and confirm routes leave out the spectator. The sidebar item "Lesson Plans" goes in **CURRICULUM**, after Classes, with the review badge for admins and senior teachers. _Later change (2026-12-05, [SIDEBAR_REGROUP_BY_TASK_SPEC.md](SIDEBAR_REGROUP_BY_TASK_SPEC.md)):_ Lesson Plans now sits under **TEACHING**, with Subjects and Lesson Notes. The pages follow the Schedule layout: a scene folder, a data hook, a pure view file, and page state in the URL (checked, never holding a student id).

### 11.2 List

- **Tabs:**
  - My plans (authors);
  - To review, with a count (admins and senior teachers);
  - All (admins and the spectator).
- **Filters:** term or time block, week, subject, class, status, and the shared `SearchBox` (`src/components/SearchBox.tsx`) from clean-up C2: a labelled search field in a search landmark, 44 px tall, with its own Clear button and Escape to clear. Filters are remembered per tab through `filterPersistence`. Term, week, subject and class narrow each other over the loaded plans, and a choice that no longer fits goes back to All (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL19).
- **Phone:** cards with the title, subject, classes, dates, a status chip and an Outdated label.
- **Wider screens:** a table grouped by week.
- Status chips always show text as well as colour.
- **Admins:** the outdated indicator sits above the list. It is a warning panel with the count and a link to the confirm screen.
- **Actions:** New plan (authors) and Take a tour.

### 11.3 Detail

- The sections are headings in template order. Each file and link is shown with its name.
- **Viewing files (Document Viewer V1a, 2026-12-31):** a PDF's or photo's name opens it in the app to read, then its size and its own Download button; any other file's name is plain text beside Download ([DOCUMENT_VIEWER_SPEC.md](DOCUMENT_VIEWER_SPEC.md), DV33).
- Web links open through `OutsideLink leaving="lesson-plan"`, a new `LeavingSource`. Linked records open their own pages.
- A sticky action bar shows only what the reader may do: Edit, Submit, Withdraw, Mark Ready, Mark reviewed, Return with comment, Duplicate, Delete, Print.
- The review comment and the reviewer's name and date sit above the sections.
- The reflection sits at the end, with Write reflection once the first lesson date has come.
- **Print and PDF** come from `@media print` styles and the browser's print, at no read cost.
- On touch screens, swiping moves to the previous or next plan in the list (`useSwipe`, only under `(pointer: coarse)`). Buttons do the same, so swiping is never the only way.

### 11.4 Editor

- One fieldset per section, with a legend, in template order and with the template's headings.
- Repeatable rows for objectives, key concepts, activities, materials, links, linked records and assessment.
- Subject, class and term pickers come from clean-up C3's tidied pickers: `TermSubjectClassTeacherFields` takes `form`, `options` and `lockedTeacher` (the author, shown locked), and each field is a `PickerField` (`src/components/forms/PickerField.tsx`) whose label names it for screen readers and which shows the form's value even when its list loads late.
- Date warnings and the minutes total show next to their fields and are announced politely.
- **Save** is disabled while offline (`useDeviceOnline`), with a note.
- Unsaved typing is kept in `sessionStorage` through `lib/offline/tabStorage.ts` and cleared by `sessionPurge` at sign-out. This needs a row in `LEGAL_AND_PRIVACY_COMPLIANCE.md` and the Privacy Notice.
- Leaving with unsaved changes asks first (`confirmLeave`).
- A save status line uses `aria-live="polite"`.

### 11.5 Accessibility, devices and browsers

- **Standard:** WCAG 2.2 AA, checked with axe in light and dark mode in the e2e spec.
- **Structure:**
  - landmarks, one `h1`, and a heading order that follows the sections;
  - every field labelled, with fieldsets and legends;
  - errors and warnings tied to their fields with `aria-describedby`.
- **Keyboard:**
  - every action works from the keyboard, in reading order;
  - dialogs use `DialogShell`, which traps focus and returns it when closed;
  - the tabs follow the WAI-ARIA tabs pattern.
- **Touch:** targets at least 44 px (`min-h-11`).
- **Motion:** animations only under `motion-safe:`, and `prefers-reduced-motion` turns transitions off.
- **Colour:** contrast at least 4.5:1 for text and 3:1 for interface parts, in both themes. Status and outdated marks never rely on colour alone.
- **Scaling:**
  - type and spacing in rem with `clamp()`, and the content width capped;
  - layouts change at breakpoints from the narrowest phones up to wide monitors and TVs.
- **Layout:** mobile-first; on phones and tablets the action bar and the outdated panel wrap without scrolling sideways.
- **No JavaScript:** the app-wide `<noscript>` message in `index.html` covers it. The pages need JavaScript.
- **Browsers:** current Chrome, Edge, Firefox and Safari, including iOS Safari. No browser-specific features without a fallback.

## 12. Tour

- **Two tours (LP4, owner's choice):** the list's, `lessonPlans` (`lib/lessonPlanTourSteps.ts`), and the editor's, `lessonPlanEditor` (`lib/lessonPlanEditorTourSteps.ts`). Both are built with `pageTourStep` and registered in `useTourSteps.ts`, which has a text pin, so don't reformat it.
- **Starting them:** only each page's **Take a tour** button (`src/components/TourButton.tsx`, moved there from `lesson-plans/` in PR C of `PEOPLE_LIST_FILTERS_SPEC.md`) starts its tour: the list's once the list has loaded, the editor's once the form is drawn. Neither starts by itself (`ROLES_WITH_REAL_TOURS` is unchanged), and neither changes page: what lives on a plan's page (Submit, Mark reviewed, Duplicate, the reflection) is a centred step.
- **Finishing them:** finishing or skipping saves `toursCompleted.lessonPlans` or `toursCompleted.lessonPlanEditor`.
- **Editor steps:** what the plan is for, lesson dates and their warnings, timetable slots (centred: shown only once a subject and term are chosen), activities and minutes, resources, the homework assignment (centred: Homework can be hidden by the template), and saving (Submit for a teacher, Ready for an admin).
- **Steps by role:**
  - **Regular teacher:** New plan, filters and weeks, a plan's status, Submit, Duplicate, the reflection.
  - **Senior teacher:** the teacher's steps, plus To review and the badge, Mark reviewed, Return with comment.
  - **Admin:** All, To review, the outdated indicator and the confirm screen, the template settings, Mark Ready.
  - **Spectator:** a short read-only tour of the list and a plan.
- Targets that are not always shown become centred steps. `lessonPlanTourTargets.test.ts` checks every target id for each role, as `scheduleTourTargets.test.ts` does.
- Since session changes PR SC-D4, the editor's Lesson dates step also says a warning names a class whose session on a date was moved, postponed or cancelled, and that a moved-to or added date counts as a lesson day.
- Since Document Viewer V1a (2026-12-31), the list tour's "On a plan's page" step and the spectator's "Reading plans" step say a PDF's or photo's name opens it to read (DOCUMENT_VIEWER_SPEC.md, DV36).
- Cards fit phones (`TourCard` width from #130).

## 13. Order of work

The owner's chosen order:

| # | Pull request | Kind | Version | Deploy |
|---|---|---|---|---|
| 1 | This spec and the BACKLOG entries | Documentation | none | none |
| 2 | **C1:** a shared record-files module taken out of Lesson Notes (`lessonNoteFiles`, `lessonNoteFile`, `noteFileDocs`, the download-all panel and zip, the sweep regex, the file branch of `deleteRecord`), plus the missing `dataUrl` index exemption for lesson-note files | Refactor | patch | `firebase deploy --only firestore:indexes` |
| 3 | **C2:** one shared, accessible `SearchBox` replacing the 8 inline searches: rubrics, the public registration page, disciplinary actions, lesson notes, parents, spectators, students, teachers | Refactor | patch | none |
| 4 | **C3:** tidy `TermSubjectClassTeacherFields` (group its 11 props) and share one option-list builder with `ScopePickers` | Refactor | patch | none |
| 5 | **LP1:** types, rules, indexes, list, detail, editor, Draft and Submit, admin Ready, sidebar and routes, the tab draft, offline Save | Feature Implementation | minor | rules and indexes first |
| 6 | **LP2:** review and return, the badges, the school template and `templateVersion`, duplicate, the outdated indicator and the confirm screen | Feature Implementation | minor | rules first |
| 7 | **LP3:** files (C1's module), linked records, slot links, date warnings for both calendar modes, the reflection | Feature Implementation | minor | rules, indexes and database rules as needed |
| 8 | **LP4:** the role-based tour, `USER_GUIDE` sections and the remaining docs | Feature Implementation | minor or patch | none |

For every feature pull request:
- deploy the rules and indexes before the app merge;
- confirm they work with the current `main`;
- note a rollback.

## 14. Code, configuration, scripts and tests

- **Types:** `src/types/lessonPlans.ts`, added to `firebaseTypesBarrel.test.ts`.
- **Pure logic** (`src/lib/`): `lessonPlanStatus.ts` (allowed transitions per role), `lessonPlanWeek.ts`, `lessonPlanDates.ts` (warnings, both modes), `lessonPlanTemplate.ts` (default and merge), `lessonPlanOutdated.ts`, `lessonPlanDuplicate.ts`, `lessonPlanLimits.ts`.
- **Hooks:** `useLessonPlans.ts` (role queries through `subscribeSnapshot`), `useLessonPlanTemplate.ts`, `useLessonPlanReviewCount.ts`.
- **Scenes:** `src/scenes/(dashboard)/lesson-plans/`, with the list, detail, editor and outdated pages, a `useLessonPlansPage.ts` data hook and a view file.
- **Routes and navigation:**
  - routes in `academicRoutes.tsx` and `lazyPages.ts`;
  - the sidebar entry in `sidebarNav.ts`;
  - the Home quick action for admins and senior teachers.
- **Linking out:** `LeavingSource` gains `"lesson-plan"`.
- **Firebase:**
  - `firestore.rules`;
  - `firestore.indexes.json`;
  - `database.rules.json`, if blob paths are checked by prefix;
  - the audit event types.
- **Scripts:** add `lessonPlans` with `body`, `attachment` to `scripts/deleteInstitutionLogic.mjs`, and the new path to `sweepOrphanBlobsLogic.mjs`. Optionally add demo plans to the seed and QA fixtures. _Done for the Blue Mountain demo seed (2026-12-23): `scripts/seedDemoLessonPlansLogic.mjs`, described in `docs/seed/DEMO_PRIMARY_SCHOOL_SEED.md`._
- **Pinned tests to extend:**
  - `sidebarNav` (the item count and role lists);
  - `routeTable`;
  - `appRoutesSpectator`;
  - `routePrefetch`;
  - `deleteInstitution`;
  - `spectatorRules` and `spectatorPages`;
  - `outsideLink`;
  - `auditEvents` and `auditRules`;
  - `queryPolicies`;
  - any `?raw` pins on shared parts.
- **E2e:** one numbered spec: author, submit, review, return, resubmit, review, reflection, duplicate, with axe checks in both themes. Run only that spec, because it uses the production read quota.
- **No change needed:**
  - `vercel.json`: new routes are served from `app.html`;
  - the service worker: the pages aren't cached, so offline they show "This page needs the internet".

## 15. Deferred work

Each item has an entry in `docs/BACKLOG.md`:

- limits that scale with the plan's time span (O3);
- plans on the Schedule, and "Plan this lesson" from a slot (O9);
- **Syllabus**, including showing students a plan's objectives (O7);
- **Curriculum**;
- saving lesson plans offline through the outbox (L10 keeps saving online only);
- tightening or removing the `lessons` placeholder, whose rules let students read it.

## 16. Documentation to update

**With the feature pull requests:**
- `docs/guides/USER_GUIDE.md`: the admin and teacher parts, and a spectator note.
- `docs/ISSUES_AND_GAPS.md`: accepted gaps, such as the reflection date check if only the app enforces it.
- `docs/firebase/MISCELLANEOUS_INFO.md`: the new collection.
- `docs/firebase/firebase-rules.md`.
- `docs/miscellaneous-specs/FIRESTORE_READ_CACHING_CALL_SITE_INVENTORY.md`: the new cache keys.
- `docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md`: the new blob path.
- `docs/compliance/LEGAL_AND_PRIVACY_COMPLIANCE.md`: the tab draft, plus the Privacy Notice.
- `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md`.
- `docs/miscellaneous-specs/SIDEBAR_REORGANIZATION_SPEC.md`.
- This spec's status line.
- `CHANGELOG.md`, through `version:bump`.

**In code:** each new file starts with a comment naming its job and the decisions it carries out (for example "L2, O1"), as the codebase already does.

**With this docs pull request:** the wrong `lessons` label in `MISCELLANEOUS_INFO.md` is fixed, and the deferred items are added to `BACKLOG.md`.

## 17. Sources

- Ministry of Education and Youth, Jamaica, *Curriculum Analysis: Essential Objectives*, Grades 1–3 and 7–9 (2021): the planning components and Proficiency Pathways (Ready, Near Ready, Not Ready). https://educate.gov.jm/wp-content/uploads/2021/10/2nd-Edition_Curriculum-Analysis_Essential-Objectives-Grades-1-3_Sept-2021.pdf
- Backward-design lesson templates: desired results, assessment evidence, the learning plan and a reflection after the lesson. For example the Oregon Department of Education mentoring template, https://www.oregon.gov/ode/schools-and-districts/grants/mentoring/Documents/btm_yr2_supportsbackwarddesignlp.docx
- Opportunity Education, *Feedback-Focused Daily Lesson Plan*: learning goals, success criteria, differentiation. https://opportunityeducation.org/wp-content/uploads/2024/02/How-To_-Feedback-Focused-Daily-Lesson-Plan-1.pdf
