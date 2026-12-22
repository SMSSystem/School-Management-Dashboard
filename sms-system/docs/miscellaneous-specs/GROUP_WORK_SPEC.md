# Group Work: Spec

> **Status (2026-12-21): W1a merged (v2.105.0); W1b merged (v2.106.0)** (Make groups of N, Copy to next term, Rebuild group details, the move animation, and removing the sets of a deleted class, subject or term); the parent-view fix merged (v2.106.1); the Exams in the Gradebook spec (GW19) shipped (v2.112.0). On 2026-12-16 the owner split W2 into W2a (the back end) and W2b (the screens); W2a merged (v2.112.1). The owner then split W2b into W2b1 (the staff screens) and W2b2 (the student and parent screens); W2b1 merged (v2.113.0, section 16.2), and W2b2 merged (v2.114.0, section 16.3). On 2026-12-17 the owner split W3 into W3a (the back end of grading and Return) and W3b (the screens, and removing the switch); W3a merged (v2.114.1, section 16.4). On 2026-12-17 the owner split W3b into W3b1 (the staff grade dialog) and W3b2 (students and parents, removing the switch, the e2e test); W3b1 merged (v2.115.0, section 16.5), and W3b2 merged (v2.116.0, section 16.6): group assignments are on for every school, with no switch. W4, the tours, the user guide and the walkthrough spec, is built (section 16.7); with it every pull request of this spec is done. The owner made decisions GW1–GW24 (section 2) on 2026-12-09 and 2026-12-10, including the defaults confirmed in review (GW24). Every pull request of [SUBMISSION_FILES_SPEC.md](SUBMISSION_FILES_SPEC.md) has merged (GW18). On 2026-12-15 the owner split W1 into W1a and W1b, and moved the exams spec (GW19) to before W3 (section 16).
> **Base:** written against app v2.87.0 and the merged Larger Assignment Submissions spec (SMS-084).
> **Review 2026-12-10:**
>
> - added GW21 (no moving a student who has already submitted, in or out of a group), GW22 (the reminder counts a group once), GW23 (what parents see as the submitter) and GW24 (defaults confirmed, set changes audited);
> - made `memberGroup` the only record of membership, because rules can't loop over the `groups` list; fixed the update rule to use the frozen members; let staff refresh `parentIds`; said when individual grading counts as graded and how set queries must filter; added the mobile app note; removed a wrong claim about native selects.
>   **Scope of this document:** letting students hand in one piece of work as a group, grading it once for every member, and sending each member's grade to the Gradebook. It covers the data model, the rules, the Firebase cost, each role's view, the Student Groups page, the accessibility contract, the tours and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

A teacher asked for help with pair work:

- students in a class pair off;
- one student in each pair hands in the work, and it counts for both;
- the teacher marks it once and gives both students a grade;
- every grade goes into the Gradebook automatically.

The teacher had recorded the pairs as **Houses**. That doesn't work: Houses are school-wide, only admins manage them, and they print on report cards. The school also uses real houses.

Two findings came out of the request:

- **Assignment grades already reach the Gradebook** when an assignment is created with **Add to Gradebook** and a column. The teacher had picked **Standalone**, which keeps grades out of the Gradebook. **Convert to Gradebook** (`src/lib/gradebookConversion.ts`) moves an existing assignment's grades into a column.
- **Online exam grades never reach the Gradebook.** Exam results carry no `gradebookColumnId`. That gets its own, smaller spec, shipped first (GW19).

This spec covers what is left: **group work**.

### 1.1 What the app does today

| Piece           | File                                                                                 | What it does                                                                                                                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submission      | `src/lib/submissionUpload/` (was `src/lib/submissions.ts` until v2.96.0), `firestore.rules` (submissions block)                      | One document per student, `submissions/{studentId}`. The rules let a student write only the document whose id is their own uid. There is no group, pair or team concept anywhere in the code.                                            |
| Grading         | `src/lib/grading.ts`                                                                 | Updates the student's submission and tombstone, freezes the rubric on first grade, and writes one `results` document. It finds an existing result by `gradebookColumnId` + `studentId` (Gradebook mode) or `assignmentId` + `studentId`. |
| Gradebook       | `src/lib/gradebookSave.ts`, `gradebookLogic.ts`, `list/gradebook/index.tsx`          | Reads `results` for the class, subject and term and keeps only those with a `gradebookColumnId`. One result per column per student, kept unique only by the client's lookup. Rows come from the class roster.                            |
| Report card     | `src/lib/generateReportCard.ts`, `reportCardUtils.ts`                                | If any result for a subject came from the Gradebook, uses only Gradebook results, weighted by column. Otherwise averages every result, so a duplicate result for the same work counts twice.                                             |
| Progress report | `src/lib/generateProgressReport.ts`                                                  | A plain average of every result. Duplicates count twice.                                                                                                                                                                                 |
| Results rules   | `firestore.rules` (results blocks)                                                   | A teacher may create a result for any student in their subject. No field whitelist. Teachers may delete only results whose `source` is `'gradebook'`.                                                                                    |
| Houses          | `src/types/institution.ts`, `forms/HouseForm.tsx`, `lib/houseMembership.ts`          | School-wide records with `houseId`/`houseName` on the student. Admin-only writes. `houseMembership.ts` re-reads each student's house just before saving, so two editors don't undo each other.                                           |
| Pickers         | `components/forms/NameCheckList.tsx`, `SearchBox`, `PickerField`, `DialogShell`      | A reusable checkbox list, a search box, a single-choice picker and the native-`<dialog>` shell.                                                                                                                                          |
| Roster          | `src/hooks/useAssignmentParticipants.ts`, `assignmentDetailLogic.ts` (`buildRoster`) | Students whose `classIds` contain the assignment's class and who take its subject.                                                                                                                                                       |
| Tours           | `useTourSteps.ts`, `pageTourStep.ts`, `TourButton`, `TourAutoTrigger.tsx`            | One page tour per page. Tours start on their own only for `institution_admin`.                                                                                                                                                           |

## 2. Decisions

Owner decisions, 2026-12-09 and 2026-12-10.

### 2.1 Name and place

| #   | Decision                                                                                                                                                                                          | Why                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GW1 | The feature is **Group Work** (`groupWork` in code). The sidebar item and page are **Student Groups**, in the ASSESSMENT group next to Assignments. The assignment option is **Group assignment** | Matches the words teachers know from Canvas ("group assignment", "group set") and Moodle ("Students submit in groups"). "Teams" clashes with sports teams and Microsoft Teams. |
| GW2 | Groups are a **new record, separate from Houses**                                                                                                                                                 | Houses are school-wide, admin-only and print on report cards.                                                                                                                  |

### 2.2 Groups and sets

| #   | Decision                                                                                                                                                                                                                                                                 | Why                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| GW3 | Groups live in **group sets**. A set belongs to one class, subject and term, like the Gradebook. Each set is either **reusable** (any assignment for that class, subject and term) or **for one assignment**, chosen per set. A set can be **copied into the next term** | Teachers reuse the same pairs across several assignments, and sometimes want groups for one task only. |
| GW4 | A group holds **1 to the whole class**. A group of one is allowed, with a warning                                                                                                                                                                                        | Odd class sizes and absent students happen.                                                            |
| GW5 | A student is in **at most one group in a set**, so at most one group per assignment                                                                                                                                                                                      | A student can't be graded twice for the same work.                                                     |
| GW6 | **Who sets members:** the subject's regular teachers (for their class and subject), senior teachers (for subjects in their department), institution_admin and super_admin. **Students never change membership**                                                          | Only people responsible for the class decide groups. Stops a student adding themselves to a group.     |

### 2.3 Submitting and grading

| #    | Decision                                                                                                                                                                                                                   | Why                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GW7  | **Any member submits or resubmits for the group.** The members are **frozen when the group first submits**. Each attempt records who submitted it                                                                          | Matches classroom practice. Freezing means later set changes can't move a grade.                                                                                              |
| GW8  | **One group-submission document per group per assignment.** The files are stored once, in the chunk format of SMS-084                                                                                                      | The rules check the group once, whatever its size. A copy per member would break Firestore's limit of 20 lookups in one batch for big groups, and store the files many times. |
| GW9  | **Grade mode:** **shared** (one grade for every member) or **individual** (a grade each). The assignment sets the default; the grade dialog can switch it per group. Individual grades start as copies of the shared grade | Some teachers mark the pair, others adjust for each student.                                                                                                                  |
| GW10 | **One rubric score per group**, copied to every member                                                                                                                                                                     | The rubric judges the work, which is shared.                                                                                                                                  |
| GW11 | Group assignments **must use Add to Gradebook**. It is selected by default and locked                                                                                                                                      | The teacher's main ask was grades in the Gradebook automatically.                                                                                                             |
| GW12 | Grading writes **exactly one `results` document per member**                                                                                                                                                               | Report cards and progress reports count duplicates twice.                                                                                                                     |
| GW13 | On a group assignment, a **student in no group submits alone**, as today. The teacher sees "Not in any group"                                                                                                              | Nobody is blocked from handing in work.                                                                                                                                       |

### 2.4 Who sees what

| #    | Decision                                                                                                                                                                                                             | Why                                                            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| GW14 | **Member names** are seen by: admins; senior teachers (subjects in their department); the subject's regular teachers; and the group's own members. **Parents see only the group's name and how many members it has** | Students' names are shared only with the people who need them. |
| GW15 | The **Student Groups page** is for staff (edit) and the spectator (view only). Students and parents see their group only on the assignment page                                                                      | Students and parents never need the whole class's groups.      |
| GW16 | The **spectator** sees names, groups and grades but downloads no files (SMS-084's S26)                                                                                                                               | The same as for single submissions.                            |

### 2.5 Order and related work

| #    | Decision                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GW17 | Every SMS-084 limit applies **per group**: the 20-attempt cap, Return deleting results (S36, for every member), no Return after closing (S40), the ungraded-work reminder (S28, a group counts once, GW22), the upload gates (S34 per group, S39 for the submitting student), the space counters (S31, counted once per group) and the record sweep (S41). |
| GW18 | Build only **after every SMS-084 pull request (A–F) has merged**. Strictly, B2 (closing and Return) and C (stored files) are the hard dependencies; D and E change the same paths, so waiting for all of them avoids rewriting the rules twice.                                                                                                            |
| GW19 | **Exams in the Gradebook** is a separate, smaller spec ([EXAMS_IN_GRADEBOOK_SPEC.md](EXAMS_IN_GRADEBOOK_SPEC.md), written 2026-12-15), shipped before W3 (owner, 2026-12-15; W1 and W2 go first). The owner wants three ways offered: a column picked per exam, a column created automatically per exam, or one "Exams" column showing each student's average.                                                                                                                        |

### 2.6 Extras and review decisions

| #    | Decision                                                                                                                                                                                                                                                                                                                                              | Why                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| GW20 | Extras: **Make groups of N** (random or by name, with a preview), **Copy to next term**, a **"Not in any group"** warning, and renaming and reordering groups. For later: students joining groups themselves, notes on who contributed what, a printable list                                                                                         | Saves teachers time on a class of 30.                                                                |
| GW21 | **A student who has submitted alone can't be moved into a group** for an assignment that uses the set, and a member of a group that has submitted can't be moved out. The editor says why, and the teacher grades that student on their own                                                                                                           | Otherwise two submissions would write the same Gradebook result, and the last grade saved would win. |
| GW22 | The ungraded-work reminder **counts a group once**                                                                                                                                                                                                                                                                                                    | A group's work is one piece of work to grade.                                                        |
| GW23 | **Parents see the submitter as** "Submitted by {child}" when their child submitted, otherwise "Submitted by a group member", in the attempt history too                                                                                                                                                                                               | Keeps other students' names from parents (GW14).                                                     |
| GW24 | **Defaults confirmed:** 60 groups per set, 40-character group names, 80-character set names, grading batches of 8, late joiners graded alone, no deleting a set in use, group settings locked after the first submission. **Creating, editing and deleting a set writes an `audit_log` entry** (`src/lib/auditEntry.ts`, as assignment deletion does) | Settled in review; staff changes to who is graded together are traceable.                            |

## 3. Who does what

| Role              | What they can do                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regular teacher   | On **Student Groups**: creates, edits, copies and deletes sets for the classes and subjects they teach (`subjects.teacherIds`). In the assignment form: ticks **Group assignment**, picks a set (or makes an assignment-only one) and the default grade mode. Grades each group once; switches shared or individual per group. Sees member names. |
| Senior teacher    | The same, for subjects in their department.                                                                                                                                                                                                                                                                                                       |
| institution_admin | The same, for every class in the school.                                                                                                                                                                                                                                                                                                          |
| super_admin       | The same as institution_admin, in any school.                                                                                                                                                                                                                                                                                                     |
| Student           | On the assignment page: sees their group's name and members, and "Submitted by {name} on {date}". Submits or resubmits for the group until the work closes or is graded. Sees the group's files and their own grade. Not in a group: submits alone. No Student Groups page.                                                                       |
| Parent            | On the assignment page: sees the child's group name and number of members (no names), the group's files, and the child's own grade. Cannot submit. No Student Groups page.                                                                                                                                                                        |
| Spectator         | Student Groups page, view only. Sees names, groups, statuses and grades. No downloads.                                                                                                                                                                                                                                                            |

## 4. Data model

Paths start at `institutions/{institutionId}/`.

### 4.1 Group set (new): `groupSets/{setId}`

| Field                                              | Type                           | Notes                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `classId`, `subjectId`, `termId`                   | string                         | The set's scope (GW3).                                                                                                                                                                                                                                         |
| `departmentId`                                     | string                         | Copied from the subject, so the rules can check a senior teacher without an extra lookup.                                                                                                                                                                      |
| `kind`                                             | `'reusable'` \| `'assignment'` | GW3.                                                                                                                                                                                                                                                           |
| `assignmentId`                                     | string?                        | Only for `kind == 'assignment'`.                                                                                                                                                                                                                               |
| `name`                                             | string                         | For example "Science pairs". At most 80 characters.                                                                                                                                                                                                            |
| `groups`                                           | array                          | `[{ id, name, order }]`: names and order only, no members. At most 60 groups. Names at most 40 characters. `id` is a short random id made in the browser.                                                                                                      |
| `memberGroup`                                      | map                            | `{ studentUid: groupId }`, **the only record of membership**. A map key is unique, so each student is in at most one group by construction (GW5). Firestore rules have no loops, so they could never check a member list inside `groups`. At most 100 entries. |
| `assignmentIds`, `lastAssignmentChange`            | string[]?, string?             | A reusable set's assignments that use it (W2b1), at most 100, kept by each assignment's save and delete in the same batch. `lastAssignmentChange` names the one id added or removed, because the rules can't pick it out of the list; they check that the assignment, after the batch, uses the set (added) or doesn't (removed). The editor's save and Copy to next term can't change either field. A reusable set with any id here can't be deleted (GW24). |
| `copiedFromSetId`                                  | string?                        | Set by Copy to next term, and never changed after. The rules allow it as an optional string of up to 40 characters (W1b).                                                                                                                                     |
| `createdBy`, `createdAt`, `updatedBy`, `updatedAt` | string, Timestamp              | `updatedAt == request.time`.                                                                                                                                                                                                                                   |

A class of 40 students in 20 groups is a few kilobytes, far below the 1 MiB limit. **Staff and the spectator** read this document. Students and parents never do, because it holds every member's name (GW14, GW15).

### 4.2 Views for students and parents (new)

Rules can't hide part of a document, so students and parents read small views that the teacher's save writes alongside the set:

```
groupSets/{setId}/groupViews/{groupId}       read: the group's members, and staff
  name:       string
  memberIds:  string[]
  memberNames: string[]
  parentIds:  string[]     (the members' linked parents, for the file rules in 4.4)

groupSets/{setId}/memberViews/{studentUid}   read: that student, their linked parents, and staff
  groupId:     string
  groupName:   string
  memberCount: number
```

- A parent reads only `memberViews`, so sees the group name and member count, not names (GW14).
- `parentIds` is built by staff, who can read parent links. Students can't read other students' parent links.
- The views are derived data. The set document is the source of truth, and the page can rebuild the views (section 7.4).

### 4.3 Assignment (changed fields)

| Field         | Type   | Notes                                                                              |
| ------------- | ------ | ---------------------------------------------------------------------------------- |
| `groupWork`   | map?   | `{ setId, gradeMode: 'shared' \| 'individual' }`. Absent for ordinary assignments. |
| `gradingMode` | string | Must be `'gradebook'` when `groupWork` is set (GW11). The rules check this.        |

### 4.4 Group submission (new): `assignments/{assignmentId}/groupSubmissions/{groupId}`

| Field                                                                                                               | Type              | Notes                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setId`, `groupId`, `groupName`                                                                                     | string            | `groupId` equals the document id.                                                                                                                                           |
| `memberIds`                                                                                                         | string[]          | Frozen at the first submission (GW7).                                                                                                                                       |
| `parentIds`                                                                                                         | string[]          | Copied from the group view at the first submission, for the file rules. Unlike `memberIds`, staff may refresh it (section 7.4), so a parent linked later can see the files. |
| `institutionId`, `termId`, `classId`, `subjectId`                                                                   | string            | For the admins' collection-group counts (SMS-084 S28).                                                                                                                      |
| `submittedBy`, `submittedAt`                                                                                        | string, Timestamp | The latest submitter, **as a uid, never a name**: parents read this document (GW23). `submittedAt` follows SMS-084's 2-minute window (S30).                                 |
| `status`                                                                                                            | string            | `submitted`, `late`, `graded` or `returned`, as for single submissions.                                                                                                     |
| `currentAttemptNumber`                                                                                              | number            | At most 20 (GW17).                                                                                                                                                          |
| `uploadId`, `files`, `totalBytes`, `large`, `filesDeleteAt`, `filesRemoved`                                         | —                 | As in SMS-084 §4.2.                                                                                                                                                         |
| `gradeMode`                                                                                                         | string            | The mode used for this group, starting from the assignment's default (GW9).                                                                                                 |
| `grade`, `maxGrade`, `feedback`, `rubricScores`, `rubricTotal`, `rubricMax`, `gradedBy`, `gradedByName`, `gradedAt` | —                 | The **shared** grade and the group's rubric score (GW10). Empty in individual mode, except the rubric.                                                                      |
| `deleteAt`                                                                                                          | Timestamp         | As for single submissions (182 days).                                                                                                                                       |

Under it:

- `attempts/{n}`: as SMS-084 §4.3, plus `submittedBy`;
- `memberGrades/{studentUid}`: `{ grade, maxGrade, feedback? }` in individual mode. Read only by that student, their parents and staff, so members can't see each other's individual grades;
- `uploads/{uploadId}` and `chunks/…`: as SMS-084 §4.4;
- `uploadGate/state`: the one pending upload, per group (S34).

A group's tombstone sits at `assignments/{assignmentId}/groupSubmissionTombstones/{groupId}`, with the same role as today's per-student tombstone.

### 4.5 Results (changed fields)

Each member's `results` document gains `groupId`, `groupSetId` and `groupSubmissionId`. The results rules have no field whitelist, so nothing changes there. A member's result is found by `gradebookColumnId` + `studentId`, as today.

### 4.6 Indexes

**Built in W1a (2026-12-15):** the set queries use only equality filters (class, subject and term, with `departmentId` added for the rules), which Firestore serves from its automatic single-field indexes, so the two `groupSets` rows below needed no composite index. The `memberGroup.<uid>` query that removes a deleted student uses the automatic index on the map field.

| Collection                            | Fields                               | Used by                                                   |
| ------------------------------------- | ------------------------------------ | --------------------------------------------------------- |
| `groupSets`                           | `classId`, `subjectId`, `termId`     | The Student Groups page and the set picker in the form.   |
| `groupSets`                           | `departmentId`, `termId`             | A senior teacher's list across their department.          |
| `groupSubmissions` (collection group) | `institutionId`, `termId`, `status`  | The admins' ungraded-work count (S28).                    |
| `groupSubmissions` (collection group) | `institutionId`, `filesRemoved`, `filesDeleteAt` | Free space now and the monthly sweep (SMS-084 §4.7). Added in W2a. |
| `chunks`                              | field override on `data`, no indexes | Already planned by SMS-084 §4.6; covers group chunks too. |

## 5. Submitting

The flow is SMS-084 §5, with these differences:

1. **Before submitting.** The student page reads `memberViews/{uid}` and `groupViews/{groupId}` for the assignment's set, then `groupSubmissions/{groupId}` if it exists. A student with no `memberViews` document submits alone (GW13).
2. **Reserve.**
   - The pending upload goes under the group submission.
   - The group's gate allows **one pending upload per group**: a second member sees "Another member of your group is uploading. Try again when they've finished."
   - The submitting student's own hourly gate (S39) counts the start.
3. **Commit.**
   - The first commit creates the group submission with `memberIds` and `parentIds` copied from the group view. Later commits keep them.
   - `currentAttemptNumber` must go up by exactly one, so if two members commit at once, the second is refused: "Your group's work was just updated by {name}. Check it before submitting again."
4. **Tidy-up** of the previous upload: as SMS-084.

**Members frozen (GW7, default details):**

- The editor refuses the moves in GW21: a student who has submitted alone can't join a group, and a member of a group that has submitted can't leave it, for any assignment using the set. On save it reads that assignment's submissions and group submissions once to check.
- A student moved into a group after it first submitted isn't one of its members for this assignment. They show as "Joined after the group submitted"; the teacher grades them on their own or in the Gradebook.
- A student moved out stays a member of this submission and keeps its grade.
- The Student Groups editor warns before such a change: "{n} groups have already submitted for {assignments}. Their members won't change."

## 6. Grading

**The grade dialog** shows the group's name, members, files and attempt history, and a **Shared / Individual** switch starting from the assignment's default.

- **Shared:** one grade and one feedback box. Saved on the group submission and written to every member's result.
- **Individual:** a grade for each member, starting from the shared grade (GW9), with optional feedback each. Saved in `memberGrades/{uid}` and each member's result. The dialog saves only when every member has a grade; the group's `status` then becomes `graded`, which the reminder and Return use.
- **Rubric:** scored once per group and copied to every member's result (GW10). The rubric freezes on the first grade, as today.

**Writing the results (GW12):**

- A new helper, `upsertResult`, finds or creates each member's result by `gradebookColumnId` + `studentId`. It replaces the three copies of that lookup (section 14).
- Each result write runs the results rule, which reads the subject document. Firestore allows 20 such lookups in one batch, so a large group's results go in **batches of up to 8 members**.
- **Order:** the group's grade is saved first, then the results. If a later batch fails, the page shows "Grades saved for {n} of {m} members. Try again" and a retry writes only the missing results.

**Re-grading** rewrites every member's result. Switching from shared to individual keeps the existing grades as the starting values.

**Return for resubmission (S36, S40):**

- First the group submission is set to `returned`.
- Then every member's result is deleted, in batches.
- For a group, the rule for deleting a result checks that the group submission is already `returned` (a `get`), not that it happens in the same batch, so the deletes can be split.
- Return stays disabled once the assignment has closed (S40) or at attempt 20 (S27).

## 7. The Student Groups page

### 7.1 List

- **Filters:** class, subject and term, defaulting to the current term.
- **One card per set:** name, reusable or for one assignment, number of groups, and students not in any group.
- **Actions:** New set, Copy to next term, Rename, Delete.
- **Copy to next term (built in W1b, owner 2026-12-15):** a dialog picks a later term (the next one by default) and a class of that term that takes the subject (the same class by default, when it is in that term). Across a year's end, or on a custom calendar, the class changes, so the choice matters. It shows how many students the copy keeps and names those it drops; the new set opens in the editor. The audit entry names the set it came from.
- **Delete is refused** while an assignment uses the set: "Used by {n} assignments. Remove it from them first." An assignment-only set is deleted with its assignment.

### 7.2 Editor

- **One `<fieldset>` per group**, with the group name as its legend and its members as a list.
- Each student row has a **Move to** select: every group, plus "Not in a group".
- **No drag-and-drop:** the app has no library for it, it is hard to make accessible, and it is awkward on touch screens. The select works for tap, keyboard and screen readers.
- An **Unassigned** list at the top shows the roster's students who aren't in a group, with the same select.
- **Make groups of N:** pick N and "Random" or "By name", see a preview, then Apply or Cancel. Apply **replaces all the groups** (owner, 2026-12-15): floor(students / N) groups, with the students left over joining the first groups one each (31 in groups of 2 make 14 pairs and one group of 3). Nothing is saved until Save.
- **Warnings** (text and an icon, never colour alone):
  - "{n} students aren't in a group";
  - "Group {name} has one member";
  - "{n} groups have already submitted for an assignment using this set".
- **Copy to next term:** copies the groups, keeping only students who are in the chosen class and take the subject, and lists those dropped (see 7.1).

### 7.3 Saving

- On Save, the page re-reads the set (as `houseMembership.ts` does). If someone else saved in the meantime, it shows "{name} changed this set. Reload to see their changes" and saves nothing.
- Creating, editing and deleting a set writes an `audit_log` entry with `auditEntry.ts` (GW24): who, when, the set, and the number of students moved.
- One batch writes the set document; following batches write the changed `groupViews` and `memberViews`. A class of 30 in 15 groups is at most 1 + 15 + 30 writes.
- The rules check membership per write, so view writes go in batches of about 8. A failed batch leaves the page showing "Some group details weren't updated. Try again" until a retry succeeds.

### 7.4 Rebuilding views

If the views ever disagree with the set (a failed batch, or a student removed from the class), **Rebuild group details** rewrites them from the set.

**Built in W1b (owner, 2026-12-15): detected in the editor, not on the set card**, so the list page costs nothing extra. When staff open a set with nothing unsaved, the editor counts its group and member views (two count queries, one read each) and compares them with the set, and checks for members no longer on the roster. A difference shows "Some group details don't match this set" with the button. A rebuild first takes students who left the roster out of the set (with the save's conflict check and an audit entry), then reads both view collections and writes or deletes only what differs, in batches of 8.

## 8. Assignment form and pages

- **Form:**
  - a **Group assignment** checkbox, staff only;
  - when ticked: a set picker for the assignment's class, subject and term, with "New set for this assignment only" at the end;
  - a **Default grade** choice, Shared or Individual;
  - **Add to Gradebook** selected and locked (GW11), with the reason beside it;
  - both settings are locked once any group has submitted.
- **Roster (staff):**
  - grouped by group, with a row per group: name, members, status, "Submitted by", and grade or grades;
  - students not in a group listed after, as today.
- **Student view:** "Your group: {name}", the member names, the group's submission panel and the student's own grade.
- **Parent view:** "Group: {name} ({n} members)", "Submitted by {child}" or "Submitted by a group member" (GW23), the group's files (once SMS-084 D ships) and the child's own grade.

## 9. Firestore rules (sketch)

- **`groupSets/{setId}`:**
  - Read: staff with rights to the class and subject, and the spectator. The regular teacher's check reads the subject through `resource.data.subjectId`, so every list query must filter on `classId`, `subjectId` and `termId` (the index in 4.6), or Firestore refuses it.
  - Write by role:
    - institution_admin and super_admin;
    - a senior teacher whose department matches `departmentId`;
    - a regular teacher listed in the subject's `teacherIds` (one `get`).
  - On write:
    - `groups` at most 60 entries and `memberGroup` at most 100; name lengths. One group per student needs no check, because `memberGroup` keys are unique;
    - matching the class roster, and the views agreeing with the set, are the client's job: rules can't loop over lists. A comment in the rules says so;
    - `updatedAt == request.time`.
- **`groupViews` and `memberViews`:**
  - Written by the same staff.
  - Read: `groupViews` by uids in `memberIds` and staff; `memberViews/{uid}` by that student, their linked parents (the existing parent-link check) and staff.
- **`groupSubmissions/{groupId}`:**
  - **Create:** by a student whose uid is in the group view's `memberIds` (one `get`); `memberIds` and `parentIds` must equal the group view's.
  - **Update by a member:** the writer's uid must be in the frozen `resource.data.memberIds`, not the current group view, which may have changed since. `memberIds` can't change.
  - **Update by staff:** `parentIds` only (the refresh in 7.4), besides the grade, Return and `filesRemoved` fields.
  - The assignment must have `groupWork.setId == setId`, and SMS-084's checks apply: open, published, class, closing time, not graded, attempt cap.
  - Read: members, the uids in `parentIds`, staff and the spectator.
- **Teacher update:** the grade fields, Return and `filesRemoved`, as SMS-084 §9.
- **`memberGrades/{uid}`:** written by staff; read by that student, their parents and staff.
- **Chunks and uploads under a group submission:**
  - Written by a member only.
  - Read by members, parents in `parentIds`, and staff. Not the spectator.
- **`results`:** no change. Every group result is a Gradebook result (GW11), and the rule already lets a teacher delete a Gradebook result that isn't an online exam's, so Return's deletes need no new case and can be split into batches (checked in W3a).
- **Assignment:** when `groupWork` is present, `gradingMode == 'gradebook'` and the set's class, subject and term must match the assignment's.
- **Rule-call budget:**
  - a member's first commit adds 3 lookups to SMS-084's commit: the user document (class check), the assignment and the group view. Later commits add 2 (no group view). With SMS-084's own calls (the upload record after the batch, the counters' upload path, the gates), the total must stay under 20, and the rules test in §18 counts it;
  - grading and view saves are split into batches of about 8 writes;
  - a rules test of a 30-member group must pass before W3 ships.

## 10. Free-tier budget (Spark)

| Quota         | This feature                                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reads         | Student Groups page: one query per class, subject and term (a few documents). Student assignment page: about 3 more reads (member view, group view, group submission). Staff roster: one more query for group submissions.      |
| Writes        | Saving a set: 1 + the changed groups + the changed members, usually under 50. A group submission writes the same as one single submission in SMS-084. Grading writes one result per member, as grading each member alone would. |
| Deletes       | Return deletes one result per member.                                                                                                                                                                                           |
| Stored data   | Smaller than today: one copy of the files per group instead of one per student. Set documents are a few kilobytes.                                                                                                              |
| Outbound data | Unchanged per download; fewer submissions to download.                                                                                                                                                                          |

Net effect: neutral to slightly better than every student submitting alone.

**As built in W2a (2026-12-16).** Nothing reads more until W2b turns the form's option on. Then: Free space now runs one more query, an admin's Home reminder one more `count()` per ending term (cached for 5 minutes), a teacher's reminder one more `count()` per group assignment, and deleting any assignment two more list queries (at least 2 reads), plus one per group of the set for a group assignment. If the group query fails (say, its index is still building), it counts as nothing and the students' parts work as before. The deployed rules are a copy without comments (`docs/firebase/firebase-rules.md`, Deploying), which changes no cost.

**As built in W2b1 (2026-12-16).** With the switch off (production), only the assignment delete dialog's one more `count()` (1 read) runs. With it on:

- the form reads the class, subject and term's sets, and one `limit(1)` of `groupSubmissions` when editing; a save writes one or two more documents (a set's list, a new set);
- the assignment page reads the set and listens to its group submissions; Update parents is 1 read and 1 write;
- the editor counts each using assignment's group submissions on opening, and a save reads one submission per moved student and one group submission per group someone left, per assignment;
- deleting a set for one assignment reads that assignment once.

No new index.

**As built in W2b2 (2026-12-17).** The student and parent panels follow the assignment, not the switch, but nothing in production has `groupWork` while the form's option is off, so production reads nothing more. On a group assignment:

- a student reads their member view and their group's view (2 reads) and listens to the group's submission (one document);
- a parent reads each child's member view (1 read) and listens to that group's submission;
- staff read nothing more: the group rows' file lists come from the submissions already listened to;
- files are read only when someone presses Download, from this device's copy when it has one; a group hand-in writes as one student's does (W2a).

No new index or script.

**As built in W3a (2026-12-17).** Nothing calls the new code until W3b, so production reads and writes nothing more. Then, grading a group reads its column (1) and its members' results (one query per 30 members, the documents it finds), plus the rubric check; it writes the group, its tombstone and one result per member (and one own grade per member in individual mode), as grading each member alone would. A Return writes the group and deletes one result (and one own grade) per member. No new index: the members' query uses equality filters only.

**As built in W3b2 (2026-12-21).** With the switch gone, the W2b1 costs above apply to every school: opening the assignment form reads the class, subject and term's sets once those are chosen (a few documents), plus one `limit(1)` when editing. On a group graded Individually, a student's page reads their own grade (1 read), a parent's page reads each child's (1 read each) and the staff page reads each such group's own grades (one query, a document per member). Each is read again only when that group is re-graded. No new index, rule or script.

## 11. UX and accessibility

### 11.1 Layout

- **Mobile first.** Groups stack in one column on phones, two columns on tablets, and a grid on wide screens, with a maximum card width so very wide screens stay readable.
- Text, spacing, icons and cards use the app's tokens and `clamp()` sizes, so everything scales from small phones to large monitors and TVs.
- Touch targets are at least 44 × 44 px. Tapping a student row opens its Move to select. Native `<select>` elements use the phone's own picker, which can't be restyled, so no custom sheet is built.

### 11.2 States

| Element                  | States, each looking different                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| Buttons and chips        | default, hover, active (pressed), focus-visible, selected, disabled                                |
| Set card                 | default, selected (open), with warnings, needs rebuilding                                          |
| Page and editor          | loading (skeleton cards and rows), error (message with Try again), saved ("Saved {time}"), default |
| Student row              | in a group, not in a group, moved (unsaved), joined after submission                               |
| Grade dialog member rows | shared, individual, saving, saved, failed (with Try again)                                         |

As built in W3b1, the member rows show no status of their own: one message covers the group, "Grades saved for {n} of {m} members. Try again." (16.5, "Not per member"; accepted by the owner, 2026-12-18).

### 11.3 Screen readers and keyboard

- Each group is a `<fieldset>` with a `<legend>`, and its members are a `<ul>`.
- Each Move to select is labelled "Move {student} to".
- An `aria-live="polite"` region announces "{student} moved to {group}", "Saved" and "Groups made". Errors use `role="alert"`.
- The Shared / Individual switch is a radio group.
- The tab order follows the visual order. Make groups of N, Delete and Copy use `DialogShell` (native `<dialog>`), and focus returns to the button that opened it.

### 11.4 Motion

- A moved student's row slides into its new group (`transform` and `opacity`, about 150 ms, using the FLIP technique).
- New groups and the preview fade in.
- Under `@media (prefers-reduced-motion: reduce)`, every change is instant.

### 11.5 Colour and contrast

- WCAG 2.2 AA in light and dark mode: 4.5:1 for text, 3:1 for borders, focus rings and chips.
- Warnings and statuses always carry text or an icon as well as colour.

### 11.6 No JavaScript and browsers

- The app is a single-page app, and `index.html` already shows a `<noscript>` message. Nothing here works without JavaScript, and no extra `<noscript>` block is needed.
- Chrome, Edge, Firefox and Safari (desktop and iOS). Native `<select>`, `<fieldset>` and `<dialog>` work in all of them. The FLIP motion uses only `transform` and `opacity`.

### 11.7 Messages (plain words)

- "{n} students aren't in a group yet."
- "{name} is the only member of {group}."
- "Another member of your group is uploading. Try again when they've finished."
- "Your group's work was just updated by {name}. Check it before submitting again."
- "Submitted by {name} for {group} on {date}."
- "Submitted by a group member on {date}." (parents, GW23)
- "{student} has already handed in this work alone, so they can't join a group for it."
- "{group} has already handed in this work, so {student} can't leave it."
- "Grades saved for {n} of {m} members. Try again."
- "Loading the grade…", "The grade isn't ready yet." and "The grade couldn't be loaded. Reload the page to try again." (a member's own grade, W3b2)
- "{name} changed this set. Reload to see their changes."
- "Used by {n} assignments. Remove it from them first."
- "{n} groups have already submitted for an assignment using this set. Their members won't change."
- "Group assignments always go into the Gradebook."

## 12. Security and privacy

- **Fake membership.** A student could try to submit for a group they aren't in. On create, the rules check the writer is in the group view's `memberIds` and the frozen members equal the group view's; on later updates, the writer must be in the frozen members.
- **Changing membership.** Only staff write sets and views (GW6). `memberGroup` keeps each student in one group by construction. GW21 stops a student being graded both alone and in a group.
- **Parents and names.** `submittedBy` and attempt records hold uids. Parent views show "Submitted by {child}" or "Submitted by a group member" (GW23). Members can read the other members' parents' uids in `groupViews`; they are ids, not names, and accepted.
- **Audit.** Set changes are logged (GW24).
- **Overwriting a group's work.** Any member can resubmit (GW7). Every attempt records who submitted it, and the history is visible to the group and staff.
- **Minors' names.** Names go only to the people in GW14. Parents get name and count only. The Privacy Notice in `docs/compliance/` must say that group members see each other's names.
- **Individual grades.** Kept in `memberGrades/{uid}` and each member's own result, so members can't see each other's grades.
- **Deleted students and class changes.** Deleting a student removes them from every set and view. A class change drops them from that class's sets on the next save. Frozen group submissions keep their ids for the record.
- **Results accept any field.** The results rules have no field whitelist. That lets `groupId` through without a rule change, but it is a weakness of its own, worth a separate backlog entry.
- **Repository is public.** No school names, ids or students in this spec, tests or fixtures.

## 13. Existing code it touches

| File or area                                                                                                 | Change                                                                                         |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `src/lib/submissionUpload/` (SMS-084's planner and writes, built in C1)                                                      | A group path beside the single path; the single path stays as it is.                           |
| `src/lib/grading.ts`                                                                                         | Group grading, using `upsertResult`.                                                           |
| `GradeDialog`, `RubricScorePicker`                                                                           | The group panel, the Shared / Individual switch, member rows.                                  |
| `useAssignmentParticipants`, `buildRoster`, `RosterTable`                                                    | Rows grouped by group, the group-submission query.                                             |
| `StudentSubmissionSection`, `ParentSubmissionSection`                                                        | The group views.                                                                               |
| `assignmentFormLogic.ts`, `AssignmentGradingFields.tsx`                                                      | The Group assignment option and locked Gradebook mode.                                         |
| `assignmentDelete.ts`, `deleteInstitutionLogic.mjs`, `deleteUserData.ts`, the SMS-084 sweep and rebuild scripts | Group submissions, views, assignment-only sets and member removal.                             |
| SMS-084's ungraded-work reminder                                                                             | Counts each group submission once (GW22).                                                      |
| `sidebarNav.ts`, `lazyPages.ts`, `academicRoutes.tsx`                                                        | The Student Groups item, lazy page and role gate.                                              |
| **Unchanged**                                                                                                | The Gradebook, report cards and progress reports, because each member gets exactly one result. |

### 13.1 Mobile app (deferred)

The Flutter app (students and parents) reads `submissions/{uid}` only, so group work doesn't show there. When it takes on submissions it needs to:

- read `memberViews` and `groupViews` for an assignment's set;
- read and submit through `groupSubmissions/{groupId}`, with the SMS-084 upload flow and gates;
- show parents the group name, member count and GW23's submitter wording.

The mobile handoff docs must say this when W2 ships. The note was written in W2b2 (2026-12-17): `internal/regarding-mobile-app/NOTE_TO_MOBILE_DEV_GROUP_WORK.md`, with pointers in `DATA_MODEL.md` and `BUSINESS_RULES.md`. That folder is not in git; the owner sends it.

## 14. Clean-up done along the way

| Item                                                                                                                                     | Where                                                                                                    | PR  |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --- |
| The Gradebook id is built by hand; use `gradebookIdOf()`.                                                                                | `grading.ts:73`, `gradebookConversion.ts:29`, `generateReportCard.ts:153`, `assignmentDetailLogic.ts:66` | W3a (done) |
| "Find the existing result" is written three times; replace with one `upsertResult`.                                                      | `gradebookSave.ts`, `gradebookLogic.ts`, `grading.ts`                                                    | W3a (done) |
| `NameCheckList` takes a `classes` prop; rename it to `items` so it fits students. Move the house picker onto it if the editor reuses it. | `components/forms/NameCheckList.tsx`, `forms/HouseForm.tsx`                                              | W1  |

Other clean-up found while planning is in [BACKLOG.md](../BACKLOG.md), under "Gradebook and assignments".

## 15. Tours

- **Student Groups page tour** (`studentGroups`): the filters, New set, the editor, Move to, Make groups of N, the warnings and Copy to next term. Teacher, senior teacher and admin steps. The spectator gets the view-only steps.
- **Assignment form:** one step on **Group assignment**.
- **Grade dialog:** one step on **Shared / Individual**.
- **Student and parent:** one step on the assignment page's group panel.
- Built with `pageTourStep()` and `TourButton`, with a `*TourTargets.test.ts`. Only `institution_admin` gets tours that start on their own, as today. `WALKTHROUGH_TOUR_SPEC.md` and `USER_GUIDE.md` are updated.
- **As built (W4, owner 2026-12-21):** two Student Groups tours, `studentGroups` on the list and `groupSetEditor` in a set, rather than one; the form's step sits in the Assignments list tour; and the grade dialog's and the group panel's steps sit in a separate `groupAssignmentPage` tour, which the assignment page's button starts on a group assignment, so an ordinary assignment's tour doesn't change (section 16.7).

## 16. Pull requests

Ask the owner for a version bump before each pull request. Build only after GW18.

| PR   | Contents                                                                                                                                                                     | Suggested bump |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Docs | This spec, and the backlog entries.                                                                                                                                          | none           |
| W1a  | Group sets, views, the Student Groups page (list and editor, saving with a conflict check and an audit entry), rules, the sidebar item, the `NameCheckList` rename, and taking a deleted student or school out of their sets (section 12). | minor |
| W1b  | Make groups of N, Copy to next term, Rebuild group details, the move animation, and removing the sets (and their views) of a deleted class, subject or term (owner, 2026-12-15). | minor |
| W2a  | The back end of group assignments (owner, 2026-12-16): the assignment's `groupWork` and sets for one assignment in the rules, group submissions with uploads, chunks and gates (rules, the two collection-group indexes, the client's write path), deletion with the assignment and the school, the sweep and counter scripts, Free space now, and the reminder counts (GW22). Nothing on screen changes. | patch |
| W2b1 | The staff screens (owner, 2026-12-16): the form option behind the build-time switch `VITE_GROUP_ASSIGNMENTS` (off on Vercel until W3) with its locked Gradebook mode, the set's `assignmentIds` list and its rules, the roster grouped by group with Update parents, GW21 in the editor, refusing to delete a set in use, and the delete confirmation's wording for groups. | minor |
| W2b2 | The student and parent group panels and the submit flow, GW23's wording, and the mobile app notes (section 13.1); also the staff group rows' files (owner, 2026-12-17) and the message when an assignment's own set is left behind (16.3). | minor |
| ~~W2b~~ | Split into W2b1 and W2b2 above. Was: the screens: the form option (hidden behind a code switch until W3 adds grading, owner 2026-12-16) and its locked Gradebook mode, the roster grouped by group, the student and parent group panels and the submit flow, GW21 in the editor, and the delete confirmation's wording for groups. | minor |
| W3a  | The back end of grading (owner, 2026-12-17): the rules for staff grading and Return of a group submission, `memberGrades`, the grading and Return code (results in batches of 8, with a retry), `upsertResult` and `gradebookIdOf` (the 4 places in section 14), and the 30-member rules test. | patch |
| W3b1 | The staff side (owner, 2026-12-17), still behind the switch: the group grade dialog (Shared or Individual, the rubric scored once, Return inside it), Grade and Re-grade on the group row with its grade, and removing groups' due files when staff open the assignment (16.3). | minor |
| W3b2 | Students' and parents' grades (the group's, or their own in individual mode), removing `VITE_GROUP_ASSIGNMENTS`, the e2e pair test and section 19's docs. | minor |
| ~~W3b~~ | Split into W3b1 and W3b2 above. Was: the group grade dialog (Shared or Individual, the rubric), Return on the group row, students' and parents' grades, removing `VITE_GROUP_ASSIGNMENTS`, the e2e pair test. | — |
| ~~W3~~ | Split into W3a and W3b above. Was: group grading (shared or individual, rubric copy), `upsertResult` and `gradebookIdOf` clean-up, Return for groups, the results delete rule. | — |
| W4   | Tours, USER_GUIDE, the walkthrough spec and the compliance wording.                                                                                                          | minor          |

**Deploy notes:**

- W1a, W1b, W2a and W3 change `firestore.rules`, and W2a changes `firestore.indexes.json`. Deploy them before each build goes live. W1a's rules were deployed on 2026-12-15, before its browser check, and it needed no index. W1b's rules add the optional `copiedFromSetId`; it needs no index.
- No script needs a backfill: nothing existing becomes a group.
- Ask the owner before each deploy.

### 16.1 As built in W2a (2026-12-16)

- **Paths.** A group's upload uses the student's upload code with a `groupId` (`src/lib/submissionUpload/uploadBatches.ts`): its documents sit under `groupSubmissions/{groupId}`, the tombstone in `groupSubmissionTombstones/{groupId}`, and `studentId` is the member sending it, whose hourly gate counts the start (S39). `submitAssignmentWork` takes an optional `group` (the view's members, parents, name and member names); W2b's panel calls it.
- **Who made an upload.** A group's upload record carries `createdBy`. Only that member sends its chunks and commits it. Any member may remove a superseded upload, or another member's unfinished one once it is over an hour old (`GROUP_UPLOAD_ABANDONED_MS`), so a closed tab can't block the group's gate for the 24 hours a pending upload stays open. Before then the page says "Another member of your group is uploading. Try again when they've finished."
- **Racing commits.** A commit refused because another member's landed first re-reads the group submission and says "Your group's work was just updated by {name}. Check it before submitting again."
- **Reads.** A missing group submission (or tombstone) may be read by anyone in the school, so a member's page can find the group hasn't submitted without a refusal. Members also read the attempts, which name who sent each version (section 12).
- **Staff updates** are limited to refreshing `parentIds`, only to the group view's list, and marking due files removed. Grading and Return come with W3.
- **Set for one assignment.** The form (W2b) makes an empty `kind: 'assignment'` set, with `assignmentId`, in the batch that saves the assignment, then offers "Set up groups" to open it in the editor (owner, 2026-12-16). The rules let a set carry `assignmentId` only with that kind, and the assignment's rule refuses another assignment's set.
- **Deleting an assignment** removes every group's uploads (each group of the set is checked, since a first upload has no submission until it commits), the group submissions with their attempts, the group tombstones, and a set made for it alone (`src/lib/assignmentDeleteGroups.ts`). The confirmation's count and wording for groups came in W2b1 (16.2).
- **Not in W2a:** a student in a group submitting alone is not refused by the rules (it would cost a lookup on every student's submission); W2b's page doesn't offer it, and GW21 stops moves after a submission. `prune-orphan-submissions.mjs` is unchanged: it clears leftovers of assignments deleted before the app removed submissions, which no group work can be.
- **Left for W2b** (found in the pre-PR review, 2026-12-16; all three done in W2b1, section 16.2):
  - refuse deleting a set that an assignment uses, on the Student Groups page and in `removeGroupSetsOf` when a class, subject or term is deleted. Once its set is gone, every save of a group assignment fails `groupWorkValid` until the teacher picks another set or turns group work off;
  - the delete confirmation's count and wording for groups;
  - the staff button that refreshes a submission's `parentIds` from the group view.
- **Rules size.** W2a took `firestore.rules` past Firebase's 256 KB source limit, so the deploy now strips the comments first (`docs/firebase/firebase-rules.md`, Deploying).

### 16.2 As built in W2b1 (2026-12-16)

- **The switch.** `groupAssignmentsEnabled()` (`src/lib/groupWorkFlag.ts`) reads `VITE_GROUP_ASSIGNMENTS === "true"` at build time. Off, the form shows nothing new and reads nothing more. W3 removes it.
- **The form.** A "Group work" box: the Group assignment checkbox, the set (the class, subject and term's reusable sets, this assignment's own set, or "New set for this assignment only") and Default grade (Shared or Individual). Ticking it on a new assignment sets Grading to Add to Gradebook and locks it (GW11); a saved assignment outside the Gradebook can't become one. One `limit(1)` read of `groupSubmissions` locks the box once a group has handed in work: "A group has handed in work, so these can't change."
- **Saving** is one batch: the assignment, the new set for it alone (id `a_{assignmentId}`, named after the title), and the reusable sets' lists (`src/lib/groupSets/setUse.ts`). An own set no longer used is deleted after the batch. A saved group assignment keeps its class, subject and term, which its set belongs to: the fields are locked with "A group assignment keeps its class, subject and term. Turn off Group assignment and save to change them."
- **The assignment page** shows staff one row per group: the members (frozen once it has handed in), the status, "Submitted by", "Not graded yet" until W3, and "Joined after the group submitted" for a student moved in later, who hands in alone. Students in no group follow in the usual roster. A set with no groups shows "Set up groups". Update parents reads the group view only when pressed. The spectator gets no buttons.
- **Deleting an assignment** takes it off its reusable set's list in its last batch, and deletes a set made for it alone only after the assignment is gone, as the rules need. The confirmation counts groups' submissions beside students' and says "Its group set goes with it."
- **Deleting a set.** The card shows "Used by {n} assignments" and turns Delete off with "Used by {n} assignments. Remove it from them first."; a set for one assignment says "Made for one assignment; deleted with it." and keeps Delete on, so a set left behind by a failed clean-up can still go. `deleteGroupSet` checks the list, or reads a one-off set's assignment once, before removing any view, and refuses a one-off set its assignment still uses with "This set belongs to an assignment that still uses it. It goes when that assignment is deleted." A teacher can't read an assignment that is gone or another teacher's, so for them a refused read says "This set's assignment can't be checked from your account. Ask an admin to delete it."; an admin can always delete it. Deleting a class, subject or term with a set in use deletes nothing and says "This {class} has group sets used by {n} assignments. Delete those assignments first."
- **GW21 in the editor** (`src/lib/groupSets/frozenMoves.ts`): a save reads, for each assignment using the set, the submission of each student moved into a group (from no group or from another, since a student who joined after their group submitted hands in alone) and the group submission of each group someone left, and refuses with the spec's messages. A read the viewer isn't allowed (another teacher's assignment) refuses with "This set is used by an assignment you can't check. Ask its teacher or an admin to make this change." Opening a set in use counts its groups' submissions for the warning.
- **Known gaps until W2b2 and W3:**
  - the lock on a group assignment's settings is the form's: the rules can't list `groupSubmissions`, so they don't refuse turning group work off after a group has handed in. The form reads the lock afresh each time it opens;
  - with the switch on, the student's page is unchanged until W2b2, so a student in a group can still hand in alone. Only the local preview has the switch on. Closed in W2b2 (16.3).

### 16.3 As built in W2b2 (2026-12-17)

- **The switch** still gates only the form's option. The student and parent panels follow the assignment (`assignment.groupWork`), so an assignment made while the switch was on keeps working if it goes off (owner, 2026-12-17).
- **The student's panel** (`src/lib/groupWorkPanel.ts`, `src/hooks/useGroupWorkPanel.ts`, `upload/GroupWorkHeader.tsx`):
  - in a group, it reads "Your Group's Submission" and "Your group: {name}" with the members' names, shows the group's work with "Submitted by {name} for {group} on {date}." (11.7), and Submit and Resubmit hand in for the group with the group view's members and parents (W2a's `submitAssignmentWork` with `group`). The group's status and attempt count drive the usual checks (closed, graded, attempts used);
  - in no group (GW13), or with their own submission already, it is the usual panel;
  - moved into a group after it submitted, the rules refuse the group's work, and the panel says "Your group: {name}. Your group handed in this work before you joined, so you hand in your own." and the student hands in alone;
  - nothing can be handed in while the group loads, or if its details didn't load ("Your group's details couldn't be loaded. Reload the page to try again."). A failed read (a lost connection) is kept apart from a missing member view, so it is never taken for "in no group": the rules don't refuse a group member handing in alone (16.1), and a member who did would stay on their own work.
- **The parent's panel**, per child: "Group: {name} ({n} members)" without the other members' names (GW14), the group's work and its files, and "Submitted by {child} on {date}." or "Submitted by a group member on {date}." (GW23). The app shows no attempt history, so GW23's wording there waits for one. A parent left off the group submission's `parentIds` (a child moved in later, or a newly linked parent) gets "Your child's group has handed in work. To see it, ask the teacher to update the group's parents." (owner, 2026-12-17); the teacher's Update parents fixes it. A child who hands in alone shows their own work as before.
- **Staff group rows** list the group's files; staff download them, and Download all names the zip "{group} - {title}". The spectator sees the names only (GW16). A group's files sit under `groupSubmissions/{groupId}`, which the download code takes from the submission's `groupId`; the device copies are keyed by upload id, so nothing else changed.
- **A failed set clean-up is reported.** Deleting an assignment removes its own set after the assignment, when the list row and its Delete dialog have already gone. Before W2b2 a failure there was lost; once in the local preview a set was left behind with no message. Now a toast says "The assignment was deleted, but its group set wasn't. Delete the set on the Student Groups page." (`src/lib/assignmentDelete.ts`; `reportError` takes the toast's own words), and the attachment clean-up still runs.
- **Rules:** unchanged. A late joiner's refused read of the group's work is now tested.
- **Mobile app:** the note for the mobile developer (section 13.1) is in `internal/regarding-mobile-app/` (not in git); the owner sends it.
- **Known gaps:**
  - the student's member and group views are read once per page open. If staff change the group while it is open, a hand-in is refused by the rules (the members and parents must match the group view) with the usual failure message; reloading the page fixes it;
  - a parent whose child's group work fails to load sees "Your child's group work couldn't be loaded. Reload the page to try again.", not the child's own, empty submission;
  - group files past their removal date are removed by Free space now and the monthly sweep (W2a), not when staff open the assignment page (`useDueFileRemoval` covers students' submissions only). Left for W3; done in W3b1 (16.5).
- **Still to come:** grading groups (W3), when the switch goes; the tours (W4).

### 16.4 As built in W3a (2026-12-17)

- **The rules.** Staff who may act on the assignment (admins, its teacher, a senior teacher of a regular teacher's department; not the spectator) may grade or return a group submission with the checks of a student's submission (`validGradeOrReturn`, `filesDeleteAtValid`, `validRubricScores`), plus `gradeMode` (`shared` or `individual`) on a grade, and mark its tombstone graded. A new `memberGrades/{uid}` holds a member's own grade in individual mode: `grade`, `maxGrade` and an optional `feedback` (at most 2,000 characters), written by the same staff for a frozen member only; read by that student, a linked parent, staff and the spectator (who reads results, GW15); deleted by staff or admins. The results rule is unchanged (section 9). Deployed to `school-sms-v1` on 2026-12-17, before the merge (the stripped copy is 172,113 bytes).
- **The code**, called by nothing until W3b:
  - `src/lib/groupGradingPlan.ts` (no database): each member's grade (shared copies one to all; individual needs every member, GW9), individual grades starting from the shared one, each member's result with `groupId`, `groupSetId` and `groupSubmissionId`, batches of 8, the members a retry still has to write, and the messages;
  - `src/lib/groupGradingBatches.ts`: the writes, one builder per batch, which the rules tests commit;
  - `src/lib/groupGrading.ts`: `gradeGroupSubmission` (the group's grade with its tombstone, rubric freeze and files' date, then the results) and `returnGroupSubmission` (the group returned, then each member's result from this assignment and own grade deleted). A failed members' batch throws "Grades saved for {n} of {m} members. Try again." (or, for a Return, how many grades are still in the Gradebook); calling again finishes.
- **Clean-up (section 14):** `findColumnResult` (in `gradebookLogic.ts`, no database) and `upsertResult` (`src/lib/resultUpsert.ts`) replace the three copies; `gradebookIdOf` replaces the hand-built id in `grading.ts`, `gradebookConversion.ts`, `generateReportCard.ts` and `assignmentDetailLogic.ts`. The exam code's seven are in [BACKLOG.md](../BACKLOG.md). The grade fields' helper moved to `src/lib/gradeFields.ts`, shared by both kinds of grading.
- **The rubric (GW10)** is scored once and kept on the group's submission, as a student's stays on their own submission: a result holds the score only, in this app as before. Each member's result carries the group's score (or their own), and W3b shows the group's rubric scores to every member.
- **Deleting** an assignment or a school also removes each group's `memberGrades`.
- **For W3b:** switching a graded group from individual to shared leaves the old `memberGrades` in place, so the student's page reads them only in individual mode. Individual mode writes every member's result and own grade on each save, since the own grades aren't read back.

### 16.5 As built in W3b1 (2026-12-17)

- **The switch** still gates the form's option; W3b2 removes it. Everything below works on any group assignment.
- **The group row** (`GroupRosterTable.tsx`) shows "Not graded yet", "Grade: {g} / {max}" or "Graded individually", and gives staff (not the spectator, GW16) **Grade**, or **Re-grade** once graded, for a group that handed in.
- **The group grade dialog** (`GroupGradeDialog.tsx`, with `src/hooks/useGroupGrading.ts` and `src/lib/groupGradeForm.ts`):
  - the members, who sent it, and the files (staff download);
  - a Shared / Individual radio group, opening in the mode the group was last graded in, else the assignment's default (GW9);
  - Shared: the rubric, Score, Max Score (fixed to the column) and Feedback, as for a student;
  - Individual: the rubric once (GW10), whose score fills every member's; then a Score and optional Feedback per member. Saving needs every member's score; the first missing one is named ("Enter a grade for {name}."). Switching to Individual copies the shared score into members without one;
  - the members' own grades are read (one query of `memberGrades`) only when the group was last graded individually (16.4). If the read fails, Save stays off until the dialog is closed, so the shared score can't replace them; a read that lands after the dialog closed or opened another group is ignored (review fixes, 2026-12-18);
  - a failed members' batch keeps the dialog open with "Grades saved for {n} of {m} members. Try again." and Save Grade becomes Try again;
  - **Return** is in the dialog, as for a student (owner, 2026-12-17): "the group can resubmit", off after closing (S40) or at attempt 20 (S27). A partial Return keeps the button so pressing it again finishes.
- **Due files:** `useDueFileRemoval` also removes groups' files past their date when staff open the assignment, from the group submissions the page already listens to (no extra read).
- **Two results for one student in the column** (older data; found in the W3b1 browser check, 2026-12-18): grading now updates the first, the one the Gradebook shows (`firstResultByStudent`), and a Return deletes every result this assignment wrote for a member (`resultIdsByStudent`), as a student's own Return does. Before, grading updated the last and a Return deleted only one.
- **Not per member:** a failed batch says how many members were saved, not which; the retry writes the rest.
- **Still to come (W3b2):** students' and parents' grades, the switch's removal, the e2e test and section 19's docs; then the tours (W4).

### 16.6 As built in W3b2 (2026-12-21)

- **No switch.** `src/lib/groupWorkFlag.ts` and `VITE_GROUP_ASSIGNMENTS` are gone. Staff who create assignments see **Group assignment** on the form, and its sets are read once a term, subject and class are chosen. Group assignments are live for every school once this ships.
- **Students** (`upload/StudentSubmissionSection.tsx`) see the group's grade and feedback when it was graded Shared. When it was graded Individually, they see their own (`memberGrades/{uid}`, 1 read, read again when the group's `gradedAt` changes, so a re-grade shows without a reload). Until it arrives they see "Loading the grade…"; if it is missing, "The grade isn't ready yet."; if the read fails, "The grade couldn't be loaded. Reload the page to try again." Before, an Individual grade showed as "Grade: undefined / undefined" (found while planning; it could happen only with the switch on).
- **Parents** (`ParentSubmissionSection.tsx`) see each child's own grade in the same way (1 read per child in Individual mode), never another member's. The rules allow both reads (16.4).
- **The rubric** (GW10): a member's page, and a parent's page when one child is on the assignment, show the group's rubric scores (`parentRubricWork` in `src/lib/groupWorkPanel.ts`). `childSubmission` left `useAssignmentParticipants`, which nothing else used.
- **The staff row** lists each member's own grade when the group was graded Individually: "{name}: {g} / {max}", with "—" for a member who has none. It is one `memberGrades` query per such group (`useAssignmentGroups`), read again only for a group that was re-graded. Each read is kept with its assignment, so moving straight to another assignment that uses the same set never shows the last one's grades. Until it lands, or if it fails, the row says "Graded individually". The spectator sees the row's grades too (GW16).
- **Shared pieces:** `GradeBox.tsx` shows a grade, its feedback or the note above, for students and parents alike; `memberWork(g, own)` gives a group submission a member's grade.
- **e2e:** `e2e/36-group-work-pair.spec.ts` (section 18). It passed on its first run (2026-12-21) and turned up an older waste: a student's or parent's page for any Gradebook assignment read the column's maximum score, which the rules let only staff and the spectator read, so each such page open cost one refused read and logged an error. `useAssignmentRecord` now reads it only for roles that grade: since SMS-131 not the spectator either, who may read it but never opens the Grade dialog, its only use.
- **Then (W4, section 16.7):** the tours, the user guide and the walkthrough spec.

### 16.7 As built in W4 (2026-12-21)

- **Student Groups tours** (`src/lib/studentGroupsTourSteps.ts`): `studentGroups` on the list (the filters, New set, a set's card with Rename, Copy to next term and Delete, and using a set) and `groupSetEditor` in a set (the groups, Move to, Save groups, Add group and Make groups, the warnings and frozen members, Rebuild group details). Teachers, senior teachers and admins get the editing steps; the spectator gets view-only ones; nobody else gets either, and a super_admin sees no button. The limits in the words come from `GROUP_SET_LIMITS`.
- **Spotlights:** only what is always drawn: the filters, New set (`#tour-student-groups-new`), and in the editor the Save and Discard pair (`#tour-group-set-save`) and the Add group and Make groups row (`#tour-group-set-tools`). Set cards, warnings and notes are explained in centred steps, so the tours work on an empty page.
- **Group assignments** (`src/lib/assignmentTourSteps.ts`): staff get a centred "Group assignments" step after the + in the Assignments list tour. The page's button starts `groupAssignmentPage` when the assignment has `groupWork`, for every role (`useAssignmentGroups` reads the set for staff only): it keeps the steps that don't change and adds the groups (on the roster's heading), grading a group (centred), the student's group (on the work area), handing in for the group, and the parent's view of the child's group (GW14, GW23).
- **User guide:** new 2.15a and 3.5a, Student Groups; a "Group assignments" part in 2.15 and a note in 3.5; paragraphs in 4.3 for students and 5.3 for parents. `WALKTHROUGH_TOUR_SPEC.md` lists the three tours.
- **Tests:** `studentGroupsTourTargets.test.ts` (new) and `assignmentTourTargets.test.ts` pin every selector to the source that draws it, keep the parts that show only sometimes centred, and check who gets which steps.
- **Firebase:** tour text, ids and docs only: no reads or writes.

## 17. Open items

1. ~~Defaults chosen while writing the spec~~: confirmed as GW24, 2026-12-10.
2. **Separate bug, fixed in v2.106.1.** On the assignment page, a parent's child was found by home class only (`useAssignmentParticipants.ts`), so a child in the assignment's class as an extra class didn't see their submission. Its own pull request after W1 and before W2 (owner, 2026-12-15) now finds children by the parents' Assignments list's rule (`childrenInAssignment`: in the class at home or as an extra, taking the subject there) and shows each child when several are on the assignment.
3. **Exams in the Gradebook** (GW19) needs its own spec, written and shipped before W3. Written 2026-12-15: [EXAMS_IN_GRADEBOOK_SPEC.md](EXAMS_IN_GRADEBOOK_SPEC.md). Done: its last PR, EG-D, shipped the user guide and the tours (2026-12-16).

## 18. Tests

- **Unit:**
  - the set planner: membership only in `memberGroup`, one group per student by construction, GW21's refused moves, Make groups of N (random and by name, remainders), Copy to next term (students dropped), warnings;
  - view building: names, counts and `parentIds`;
  - the group submission planner: frozen members, attempt numbers, joined-after-submission students;
  - grading: shared, individual (refused until every member has a grade), switching, rubric copy, batches of 8, retry of missing results;
  - `upsertResult` and `gradebookIdOf`.
- **Rules (emulator):**
  - set writes by each role, refused for students and for a teacher of another subject;
  - a student in two groups refused;
  - views readable only by their readers; a parent can't read `groupViews`;
  - a non-member's group submission refused; changed `memberIds` refused;
  - an update by a student no longer in the group view but in the frozen members allowed, and the reverse refused;
  - staff refreshing `parentIds` allowed, a student changing it refused;
  - a regular teacher's set query without the `subjectId` filter refused;
  - the parent's submitter wording (GW23);
  - two commits racing (the second refused);
  - `memberGrades` read only by that student, their parents and staff;
  - chunk reads (members and parents yes, spectator no);
  - group Return result deletes;
  - Gradebook mode required for group assignments;
  - a 30-member group's grading batches within the rule-call limit (a gate for W3).
- **As built in W2b1:**
  - unit (`src/lib/__tests__/groupWorkAssignment.test.ts`): planning the form's save, GW11, set-use messages, GW21 moves (into a group from none or from another, out of a submitted group), the roster by group, `parentsDiffer`, the scope lock, which sets keep Delete on and the one-off set's check before any view is removed;
  - rules (`rules-tests/groupSetUse.rules.test.ts`): listing in the same batch (an update and a new assignment), moving between sets, unlisting, an admin's last delete batch with its audit entry, deleting a set in use, list changes refused at create or in the editor's save, a one-off set deleted only after its assignment.
- **As built in W2b2:**
  - unit (`src/lib/__tests__/groupWorkPanel.test.ts`): how a student hands in (alone, with the group, joined after), the members' and the parents' "Submitted by" lines (GW23), the parent's group line (GW14), the upload's group from the view, the panel's states (a failed read is never "in no group"; a parent sees that the group's work couldn't load), and source pins on the page's upload target and the spectator's group downloads;
  - rules (`rules-tests/groupSubmissions.rules.test.ts`): a student who joined after the group submitted can't read its work.
- **As built in W3a:**
  - unit (`src/lib/__tests__/groupGradingPlan.test.ts`, `resultUpsert.test.ts`): shared and individual grades (refused until every member has one), the starting grades when switching, the result fields, batches of 8, a retry's missing results, the messages, and the order of the writes;
  - rules (`rules-tests/groupGrading.rules.test.ts`): grading shared and individual, refused for students, the spectator and another teacher, and for an unknown mode; `memberGrades` reads and writes; a Return and its split deletes, refused for ungraded work, at attempt 20 and after closing; **a 30-member group graded and returned in batches of 8 within the rule-call limit** (the gate in section 9).
- **As built in W3b1:** unit (`src/lib/__tests__/groupGradeForm.test.ts`): the opening mode, the starting values (old own grades ignored once graded shared), switching to Individual, the per-member check, the row's line, groups' due files, and the wiring (W3a's functions, own grades read only for individual grading, the radio group, Try again, no Grade button for the spectator).
- **As built in W3b2:** unit (`src/lib/__tests__/groupGradesShown.test.ts`): a member's own grade read only in Individual mode, shown in place of the group's, and the loading, missing and failed notes; the parent's rubric scores; the row's member grades; and the wiring (`GradeBox` on both panels, the group's rubric scores, no switch left).
- **e2e** (production quota, so only these): `e2e/36-group-work-pair.spec.ts`, for one pair in its own column, "QA Group Work Column", with a second student, "QaGroups StudentTwo". A teacher makes the assignment with a set of its own and puts the pair in Group 1; one member hands in; the teacher grades them Individually, 72 and 80, and the row lists both; Firestore has one result each in the column, with `groupId`, and each own grade; each member sees only their own; a Return removes both results and own grades; the other member hands in again, as attempt 2; then the assignment, its set and its results are deleted.
- **By hand:** NVDA and VoiceOver on the editor; keyboard-only editing; reduced motion; light and dark contrast; phone, tablet and very wide layouts; a class of 30 in Make groups of 2.

## 19. Docs to update when the code ships

Done in W3b2 unless marked otherwise.

- [x] `docs/miscellaneous-specs/ASSIGNMENTS_FEATURE_SPEC.md`: group assignments.
- [x] `docs/miscellaneous-specs/SUBMISSION_FILES_SPEC.md`: a cross-reference to group submissions.
- [x] The Gradebook reference (`internal/gradebook-rebuild/GRADEBOOK_REBUILD_REFERENCE.md`, not in git): results with `groupId`.
- [x] `docs/miscellaneous-specs/RUBRICS_UPLOAD_SPEC.md`: rubric scores copied to members.
- [x] `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md` and `docs/guides/USER_GUIDE.md`: W4.
- [x] `docs/compliance/`: names shared within groups, and private own grades.
- [x] `README.md`: the feature line.
- [x] Code comments: why views exist (rules can't hide fields), why grading is batched (the rule-call limit), why results must be one per member (report cards count duplicates).

## Sources

- Group assignment terms: [Canvas: Managing group assignment settings](https://community.canvaslms.com/t5/Troubleshooting/Managing-group-assignment-settings/ta-p/258331), [UMN: grading group assignments individually](https://it.umn.edu/services-technologies/how-tos/canvas-grade-group-assignments)
- [Moodle docs: Groups](https://docs.moodle.org/503/en/Groups), [Waikato: Moodle group submissions](https://waikato.ac.nz/elearning-resources/moodle/assignments/group-assignment-submission)
- [Schoology: How to Use Grading Groups](https://support.schoology.com/hc/en-us/articles/201001403-How-to-Use-Grading-Groups)
- [Google: Classroom tips for teachers](https://blog.google/products/classroom/google-classroom-tips-teachers/)
- Firestore limits: [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
