# Firebase Rules

> **Status (2026-12-12):** the notes below are current as of v2.97.0. The rules themselves are `firestore.rules`; this file only explains decisions.

> **Convention change (see `docs/overhaul/FIRESTORE_INSTITUTION_NESTING_SPEC.md` §7.2):** the authoritative copy of the security rules is now the tracked **`firestore.rules`** file at the repo root, deployed via `npm run firebase:deploy:rules` (or `npm run firebase:deploy` for rules + indexes together) — not the Firebase Console. **Confirmed in effect** — the first confirming deploy (§11 step 1 of that spec) succeeded via `npm run firebase:deploy`: rules compiled and released cleanly (already matching the Console, so nothing to upload), and indexes deployed successfully from `firestore.indexes.json`. This file no longer carries a full copy of the rules text — duplicating 700+ lines across two files is exactly the stale-mirror pattern this repo's own overhaul spec flagged as a bug elsewhere (§13.1) — it now exists only for context that plain rules code can't hold: the rationale behind specific decisions and the composite-index notes below, which supplement (not replace) the full, current index list in `firestore.indexes.json`.
>
> For the actual rules, read `firestore.rules`. For the actual indexes, read `firestore.indexes.json`.

## Deploying

`firebase deploy --only firestore:rules` sometimes fails with "Ruleset is too complex to compile. Reduce the number of functions declared in the same scope". On 2026-12-12 the error came and went on Firebase's side: the same file compiled on one try and failed on the next, and even a ruleset with one function failed once in three tries. Retry the deploy (a `--dry-run` compiles without releasing) before restructuring the rules. A failed deploy releases nothing, so the live rules stay as they were.

**What is deployed is a copy without comments (since Group Work W2a, 2026-12-16).** Firebase refuses a ruleset whose source is over 256 KB, and `firestore.rules` passed that once W2a's group rules came in (270,613 bytes, about a third of it comments). So `firebase.json` deploys `rules-build/firestore.rules`, which its `predeploy` step (`node scripts/build-deploy-rules.mjs`) writes before every deploy: the same file with its whole-line comments and extra blank lines removed (`scripts/stripRulesLogic.mjs`), about 168 KB. Comments after code on the same line stay, so nothing inside a rule changes. The script stops the deploy when the copy passes 240,000 bytes. `npm run test:rules` builds and tests the same copy, and `src/lib/__tests__/deployRules.test.ts` checks the size and the wiring. Keep writing comments in `firestore.rules`; never edit `rules-build/`, which git ignores.

**The deployed copy also has short names (since 2026-12-24).** Firebase has a second limit: it refuses to *release* rules whose compiled form passes 256,000 bytes. Only the release checks it: the emulator, `--dry-run` and the CLI's compile step all pass. The CLI then reports a misleading 409 "Release … already exists"; the real error, "Total size of compiled executables must be smaller than 256000 bytes (actual: N bytes)", shows only with `npx firebase deploy --only firestore:rules --debug`. A refused release leaves the live rules as they were. SC-C1's rules hit it (259,207 bytes; `main` was 247,194).

Measured on 2026-12-24 with release attempts padded to stay over the limit:
- **Whitespace and line breaks cost nothing.** Putting the rules on one line made them slightly larger (column numbers grow).
- **Names cost a byte per byte at every use.** Shortening only the function names saved 20,378 compiled bytes.

So `scripts/stripRulesLogic.mjs` (`shortenRuleNames`) also renames the rules' own names in the deployed copy (functions, parameters, `let` names, match wildcards) to `za`, `zb`, …, the most used first. Fields (after `.`), path segments (after `/`), strings, `{database}` and words of the rules language stay. The build writes `rules-build/names.json`, the full name of each short one, for reading the deployed copy in the Firebase console. Measured the same way, short names took `main` from 247,194 compiled bytes to about 212,300, and SC-C1's rules from 259,207 to about 223,100. The copy is about 138 KB, and the script stops the deploy when it passes 161,000 bytes: Firebase compiles a byte of it into about 1.55, so that keeps the compiled rules near 250,000. When the stop trips, trim `firestore.rules`; don't raise the limit without a measured release attempt.

**Measuring the compiled size.** The stop is an estimate: strings compile at about 2 bytes per byte, names at about 1, and the copy at about 1.55 on average. To measure a change for real, send a release that Firebase is sure to refuse. Each attempt talks to the production project, so do it only on the owner's word.
1. Write the deploy copy (`node scripts/build-deploy-rules.mjs`) and copy `rules-build/firestore.rules` to a scratch folder, next to a scratch `firebase.json` that holds only `{"firestore":{"rules":"variant.rules"}}` (no predeploy).
2. Add padding inside `match /databases/{database}/documents {`: many small blocks such as `match /zzPad0/{id} { allow read: if request.auth.uid == 'zz-never' && (resource.data.p0 == 'x0' || …); }`, with ten terms each. One huge expression is refused as "too complex to evaluate safely". Sixty such blocks cost about 50,900 compiled bytes.
3. Check first that the padding counts: pad a copy already known to be over the limit, and confirm the result grew by the padding's cost. Every later attempt must stay clearly over 256,000; add more padding if in doubt, because an attempt under the limit is released.
4. Run `npx firebase deploy --only firestore:rules --config <scratch>/firebase.json --project school-sms-v1 --debug`, read `actual: N` from the 400, and subtract the padding. Firebase keeps each refused attempt as an unreleased ruleset; the live rules don't change.

## Composite index notes

Rationale for indexes that aren't self-explanatory from their field list alone. This is not a complete index inventory — see `firestore.indexes.json` for that; entries below are being kept for their "why," not as a duplicate "what."

- **`generalAttendance`** — Collection scope, fields `institutionId ASC · classId ASC · date ASC · session ASC`. Required for the live register query and admin overdue detection. **Nested-path addition (§11 step 8 of `FIRESTORE_INSTITUTION_NESTING_SPEC.md`):** a second Collection-scope index, `classId ASC · date ASC` (no `institutionId`, no `session` — dropped since no converted query filters on it), was added for the `institutions/{institutionId}/generalAttendance` queries — Collection-scope indexes apply per collection ID regardless of nesting depth (§6.1 of that spec), so this one index covers every institution's live register, week view, gridsheet, and child/parent read once they hit the nested path. Both indexes stay in place side by side until the flat collection's deletion pass runs at cutover.
- **`subjectAttendance`** — Collection scope, fields `institutionId ASC · subjectId ASC · classId ASC · sessionDate ASC`. Required for the subject register week query and the P2-7 admin overdue badge extension. **Nested-path addition (same §11 step 8 / §6.1 reasoning as above):** a second Collection-scope index, `subjectId ASC · classId ASC · sessionDate ASC` (no `institutionId`), was added for the nested-path equivalent — covers the subject register week query and the child/my-attendance per-enrollment lookups once they hit the nested path.

## Institution email settings (`institutions/{id}/email_settings/{doc}`)

Holds an institution's own EmailJS ids for first-login emails (`INSTITUTION_LOGIN_EMAILS_SPEC.md`, MVP status). Readable by that institution's `institution_admin` and by `super_admin`; **no client writes** (`allow write: if false`), so the document is created in the Firebase console. `users/{uid}.credentialsEmailedAt` and `credentialsEmailCount` are written by an institution admin through the existing admin `update` clause; the owner allow-list does not list them, so a user cannot reset their own cooldown.

## Forgot-password requests (`institutions/{id}/password_requests/{email}`)

The second write a signed-out visitor can make, after `enrollmentRegistrations` (ISSUES_AND_GAPS #90).

- **The document id is the normalised email address**, so each person has one request per institution. Firestore itself refuses reserved ids such as `__x__` before the rules run.
- **Create:**
  - Only while the institution's `registration_directory/{id}.forgotPasswordOpen` is `true`. That is one billed `get()` per write.
  - Only with exactly `institutionId`, `email`, `note` (at most 200 characters), `status: 'requested'` and `requestedAt == request.time`.
- **No stored expiry.** A request is expired once `requestedAt` is more than 7 days old: a browser cannot write exactly "server time + 7 days", so the rules compute it.
- **Asking again** replaces the document only when the old request is expired, or closed more than an hour ago: `rejected` with `decidedAt`, or `changed`/`notified` with `changedAt`, more than an hour old. An open request (`requested`, `approved`) cannot be overwritten.
- **The change-link page** may move an `approved` request to `changed` with `changedAt == request.time` and nothing else. Anyone who knows the address could do the same; all it does is let an administrator send a "was this you?" notice to the real owner.
- **Read:** the institution's administrators and spectator (`canReadAdminData`), and the super admin. A collection-group match lets only the super admin list requests across institutions (the "Administrator accounts" view, D9).
- **Approve or reject** (an administrator, from `requested`, not expired, `decidedBy` = the writer, `decidedAt == request.time`):
  - Reject changes only `status`, `decidedBy`, `decidedAt` and `rejectedReason` (1 to 120 characters).
  - Approve changes only `status`, `targetUid`, `targetName` (at most 120), `targetRole`, `decidedBy`, `decidedAt`, `verifiedMethod` (`phone`, `in_person` or `other`) and `linkSentAt == request.time`. `targetOk()` reads `users/{targetUid}` (one billed `get()`): same institution, not inactive (D16), its `email` lower-cased equals the document id, and not an `institution_admin` unless the super admin approves (D9).
- **Resend link:** an administrator may set only `linkSentAt == request.time` on an `approved` request, and only more than 5 minutes after the last one.
- **After the change emails:** an administrator may stamp `headsUpSentAt == request.time` once on an `approved` request (nothing else changes), and may move a `changed` request to `notified` with only `notifiedAt == request.time` and `notifiedBy` = the writer. Neither is allowed once the request is expired. The account's `changeEmailedAt` and `changeEmailCount` are written by the existing administrator update on `users/{uid}`.
- **The account holder (D18):** a signed-in person may `get` (never list) the request whose id is their own sign-in address (`request.auth.token.email`, lower-cased) in their own institution (`myInstitutionId()`, one billed `get()`; it stops an Auth account made for an address with no account here from reading a stranger's request). They may set `activityLoggedAt == request.time`, and nothing else, once, on a `changed` or `notified` request. Their own `activity_log` accepts `eventType: 'password_change'` for the "Changed password" entry written in the same batch. The read returns the whole request, including the internal `decidedBy`, `notifiedBy`, `verifiedMethod`, `rejectedReason`, `targetName` and `targetRole`; moving those out of the person's reach is in `docs/BACKLOG.md` (Security).
- **Delete:** an administrator, once the request is expired. The page deletes up to 20 when it opens; `scripts/cleanup-password-requests.mjs` deletes the rest (owner-run, Admin SDK).
- **The switch.** `registration_directory/{id}` may set `forgotPasswordOpen: true` only when it is already true, or when `institutions/{id}/email_settings/config` has a non-empty `changeTemplateId` and `enabled == true` (D15; one billed `get()`, only when opening). Closing, and writes that leave the field alone, are unchanged.
- **Audit:** administrators may write `password_change_link_sent`, `password_change_request_rejected`, `forgot_password_opened`, `forgot_password_closed`, `password_change_heads_up_sent` and `password_changed_notice_sent`.
- **Indexes:** `status` ascending + `requestedAt` descending, for the collection (the page's tabs) and the collection group (the super admin's view).
- Tested in `rules-tests/passwordRequests.rules.test.ts`.

## Lesson note files (`lessonNotes/{id}` and `lessonNotes/{id}/attachment/{fileId}`)

A note can hold up to 12 files (`LESSON_NOTE_12_FILES_SPEC.md`). The note carries `attachments` (each file's metadata) and `attachmentIds` (the file document ids); both or neither, at most 12, equal length; a note needs neither a file nor a link. Each file is its own `attachment/{fileId}` document, writable only when `fileId` is in the note's `attachmentIds` after the write (`getAfter()`); a note with no list allows only `data` (the one file an older note had). The rules accept both shapes, so deploy them before the app and the migration script.

Reading a note's files is narrower than reading the note. One file by id (`allow get`, `lessonNoteFileReadableBy`) is for administrators, the spectator, the author, a senior teacher of the department, a student in any of the note's classes (home class included) and a parent with one of those classes in `linkedClassIds` on their user document (`src/lib/parentLinkedClasses.ts`; a parent cannot edit it, and `scripts/sync-parent-linked-classes.mjs` backfills and repairs it, so run that before deploying this rule to a project whose parents have no list). Listing a note's files (`allow list`) is only for those who can edit the note, and is used when deleting it. Tested in `rules-tests/lessonNoteFiles.rules.test.ts`. The note itself stays readable by any student or parent if it has a class (`ISSUES_AND_GAPS.md` #66).

- **Index:** `attachment.dataUrl` is exempt from automatic indexing in `firestore.indexes.json`, as rubric files' `file.dataUrl` is: nothing queries a file body. The exemption covers every `attachment` sub-collection, so lesson plans' files will share it (`LESSON_PLANS_FEATURE_SPEC.md` section 7.4).

## Lesson plans (`lessonPlans/{id}`, `body/{docId}`, `attachment/{fileId}`, `lessonPlanSettings/template`)

Staff only (`LESSON_PLANS_FEATURE_SPEC.md` section 8); students and parents never read a plan. Readers: administrators, the spectator, the author, and a senior teacher of the author's department when the author is a regular teacher (`lessonPlanReadableBy`, read rules only). The author creates their own plan as a draft, with their own role and department. One kind of change is checked per update, chosen from what the write changes (`lessonPlanUpdateAllowed`):

- **edit**: the author, while the plan is a draft or returned; it may become Submitted (a teacher, stamping `submittedAt`) or Ready (an admin). Owner, review and confirmation fields never change.
- **withdraw**: the author takes a submitted plan back to Draft.
- **review**: an admin, or the narrow senior teacher, marks a submitted plan Reviewed (an optional note) or Returned (a comment is required), stamping who and when; never their own plan.
- **confirm current**: an admin stamps that a plan is still current, changing nothing else.
- **reflection flag**: the author marks `hasReflection` at any status.

Delete: the author until the plan is Reviewed or Ready; an admin at any time. The same holds for the plan's body, reflection and file documents (`lessonPlanAuthorMayDelete`), so an author can't empty a reviewed plan. `body/current` is written in the same batch as the plan (`getAfter`), by its author, while the plan is new, a draft or returned; `body/reflection` by the author at any status (the first-lesson-date check is in the app only). `attachment/{fileId}` mirrors lesson-note files, and is written in the plan's own batch while the plan is new, a draft or returned, so a reviewed or ready plan's files can't be rewritten (LP3). `slotLabels` may sit beside `slotIds`, one label per slot (so up to 10). The template is read by staff and the spectator and saved by an admin, one version at a time. Tested in `rules-tests/lessonPlans.rules.test.ts`.

- **Indexes:** `teacherId`, `departmentId` + `teacherRole`, `status` + `departmentId` + `teacherRole`, and `status`, each with `firstLessonDate` descending.

## Rubric files (`rubrics/{id}` and `rubrics/{id}/file/current`)

Design: [`RUBRICS_UPLOAD_SPEC.md`](../miscellaneous-specs/RUBRICS_UPLOAD_SPEC.md) section 10.

- **`rubrics/{id}`:** any institution member can read. Any teacher or above can create one or edit its grid, with a title of at most 150 characters and at most 50 criteria. Who created it can't change, and nor can `readFrom`, the name of the file a grid was read from, which may only be set when the rubric is created. Only the uploader or an admin may change `file`, the summary of the stored file, and whoever changes it must name themselves. Admins can delete any rubric. A teacher can delete one they created that holds their own file or has `readFrom`.
- **`file/current`:** the file's body, read only on download. Anyone in the institution can `get` it except a spectator; there is no `list`. A student or parent is limited to what they can see by the app only (Assignments decision 22). Writes need a valid body (`isValidRubricFile`) and a rubric that names the caller as uploader, checked with `getAfter`. Only the uploader or an admin may replace or delete it.
- **Index:** `file.dataUrl` is exempt from automatic indexing in `firestore.indexes.json`. No composite index is needed.
- **Audit:** `rubric_file_edit` is allowed for admins and teachers.

## Online exams (`exams/{id}` and its subcollections)

Designed in `EXAMS_FEATURE_SPEC.md` (sections 5 and 7). A plain (schedule-only) exam keeps its old rules and is not validated. When the document has `online: true` the rules validate its whole shape (Multiple Choice only, title, window, duration 5 to 300, question count up to 100, checkpoint 5 to 15), start a new exam as a draft and enforce the status graph (draft, published, closed, finalized). The exam document may also carry `integrity` (`supervised` or `unsupervised`; absent means supervised) and `forwardOnly` (a boolean that can be true only when `integrity` is `unsupervised`), the two supervision settings of `EXAM_IMAGES_AND_INTEGRITY_SPEC.md` §9.2; an exam that never sets them is valid and saved exactly as before. The subcollections:

- **`content/questions`** (no answers): staff of the exam, administrators and the spectator at any time; a student of the exam's class only while it is published, from `opensAt` to two hours after `closesAt`, **and only while their own attempt exists and is in progress** (one more rule read), so the paper is not readable before the clock starts or after the hand-in. Never a parent. Written only while the exam is a draft or before it opens.
- **`content/images_{n}`** (the pictures of the questions, up to 100 to a pack, written by the exam's staff in the same circumstances as the questions): a pack has exactly a `revision` (a whole number, 1 or more), `updatedAt` (the server time) and `images` (1 to 100 pictures). The wildcard `content/{pack}` is guarded by `isImagePackId` (`images_` and a number), so it can never write `content/questions`. Staff, administrators and the spectator may read any document of `content`, which lets them list it; a student reads a **pack by its id** only with their own attempt in progress and the exam open to them (the same test as the questions, one more rule read), and cannot list; a parent never reads one. The exam document carries `imagePacks` (0 to 100) and `imageBytes` (up to 120,000,000), written by the save only when the exam has pictures. `firestore.indexes.json` has a field override for `content.images` with no indexes, so a picture's data is not indexed (deploy with `npm run firebase:deploy:indexes`; optional). The size of one picture is bounded by the client and the 1 MiB document limit only (ISSUES_AND_GAPS #74). Tested in `rules-tests/examImages.rules.test.ts`.
- **`private/key`**: staff of the exam, administrators and the spectator only; never a student or parent.
- **`attempts/{studentUid}`**: one per student, started on the server clock inside the window with a deadline bounded by the duration, the student's extra time and the close, and a `seed` (8 to 64 characters) the order of questions is worked out from; saved or submitted only up to 60 seconds after the deadline; marked expired by staff only after that grace; read by the student and the exam's staff. It also carries the activity log: `events` (a list of at most 200 entries, never shorter than it was, empty when the attempt starts) and `answeredAt` (a map of at most 100 questions to the time of the latest answer); the rules do not look inside the entries, and `tabSwitches` never goes down.
- **`grades/{studentUid}`**: a student or linked parent reads it only after `releaseAt`, and by id (not by query); written by the exam's staff. It may also carry the attempt's `tabSwitches`, `submittedAt` and `submitReason` (copied when graded, so they survive Finalize), a `manualReason` of at most 200 characters and a `comment` of at most 500, and the activity `integrity` summary (`leaves`, `hiddenLeaves`, `awaySeconds`, `longestAwaySeconds`, `acts` as non-negative integers, an optional `fastAnswers`, `review` as a boolean and a `timeline` list of at most 50 entries that is not checked inside); because a student or linked parent may read their released grade, they can read this summary too.
- **`accommodations/{studentUid}`**: 1 to 120 extra minutes, set by the exam's staff, readable by the student.
- **`excused/{studentUid}`** (`EXAMS_IN_GRADEBOOK_SPEC.md` EG16, 4.3, 7, PR EG-B2): a student excused from an exam in the Exams column. Created and deleted (never updated) by the exam's staff while the exam's `gradebookMode` is `exams_average` and the student has no grade, with exactly `institutionId`, `studentId` (the document id), `excusedBy` (the writer), `excusedByName`, `excusedAt` (the request time) and an optional `reason` of at most 200 characters. Read by any staff member and the spectator (a recompute by any teacher of the subject reads the marks), the student, and a linked parent.
- **`papers/{studentUid}`** (`EXAM_PAPER_REVIEW_SPEC.md` §7): a student's chosen options (`answers`) and one result per question (`results`: correct, incorrect, unanswered or unmarked), `partialMarks`, the `keyRevision` they were marked with, `writtenBy` (the writer) and `writtenAt` (the server time). Read by the exam's staff, administrators and the spectator, and by the student their own paper once their review is open (below); never by a parent. Written by the exam's staff while the exam is not finalized; the write rule reads only the person and the exam, so a grading batch of 150 papers stays inside the batch's 20 access calls. Deleted by the exam's staff (the exam, student and institution deletions).
- **Finalize keeps the papers**: the update that sets `status: 'finalized'` must also carry `papersKept: true` (with `finalizedAt` and `questionStats`), so an app from before papers were kept cannot finalize and delete the attempts without them. `papersKept` cannot be set on a new exam or changed otherwise.
- **The student's review** (`examReviewOpenFor`, `EXAM_PAPER_REVIEW_SPEC.md` §6, §7): a student reads `content/questions`, a picture pack by id (never a list) and their own `papers/{uid}` once the exam has `review == true`, `request.time` is at least 120 minutes after `closesAt`, and their own grade exists with `releaseAt <= request.time`. Never a parent; the key stays closed. A new online exam, and one becoming online, must carry `review: true`; `review` never turns off; a finalized exam may turn it on only when `papersKept == true`.
- **The extra-time ceiling** (D8): a staff extension of an attempt never moves `deadlineAt` past `closesAt + 120 minutes`, so no student can still be sitting when a review opens.
- **The exam's Gradebook column** (`EXAMS_IN_GRADEBOOK_SPEC.md` 4.1, 7, PR EG-A1): an online exam may carry `gradebookMode` (`none`, `column`, `own_column` or `exams_average`) and, for any mode but `none`, `gradebookColumnId` (1 to 200 characters), plus `gradebookWeight` (a whole number from 0 to 100, the weight of its own column, PR EG-A2). A finalized exam may still change these fields, besides `releaseAt` and `review`. A published or closed online exam with any `gradebookMode` but `none` may not change its `classId`, `subjectId` or `termId` (EG20, PR EG-C2b): its column is in that gradebook, so its choice goes to `none` first.
- **Exam results updated by a co-teacher** (`isExamResultSync`, EG17): a regular teacher of the subject may update a `results` entry they did not write when it has `examId` (or an `examsavg_` id), keeps its `teacherId`, and changes only `score`, `maxScore`, `studentName`, `gradebookColumnId`, `columnWeight`, `weight` and `source`. So a re-grade, an override or a sync into a Gradebook column can be run by any teacher of the subject. Other results still need their writer. A teacher may delete a Gradebook result (`source: 'gradebook'`) but never one with `examId`: only an administrator deletes an online exam's entry.
- **The key is locked after Finalize**: `private/key` create and update also need the exam not to be finalized, so a kept paper always matches the key it was marked with.

"Staff of the exam" is an administrator, the exam's own teacher (`teacherId`) or a senior teacher of its department. The rules are tested on the emulator with `npm run test:rules` (`rules-tests/`, needs Java) and pinned as text by `src/lib/__tests__/examRules.test.ts`. Delete the subcollection documents before the exam document: that is the order the delete button follows (`src/lib/examDelete.ts`; the emulator file `rules-tests/examDeleteClient.rules.test.ts` sends its deletes to the rules), and only an administrator can delete an exam, so an administrator can also clear the leftovers of an exam whose document is already gone. The first version of the exam rules, with the grade fields of step 6, was deployed on 2026-10-21. The rules of the pre-PR review (the attempt-first read of the questions, the `seed`, the question write lock and the expiry grace) are in the repository: run `npm run firebase:deploy:rules` before the app that uses them, and deploy the `lessonNotes (classIds, updatedAt)` index and wait for READY before the app as well. _(Updated 2026-11-28: the lesson-note lists order by `createdAt` since v2.53.0, and the four `updatedAt` indexes, this one included, were removed in v2.57.2.)_

## Senior teachers read their department's teachers (`users/{uid}`)

Added in v2.65.0 (#129). Before it, the users rule let a teacher read **student** profiles only, so a senior teacher's query for their own department's teachers was always refused: the timetable-slot form's teacher list was empty for them, and the Schedule page could never let them edit. The clause lets a senior teacher read a user whose `role` is `regular_teacher` or `senior_teacher` and whose `departmentId` equals their own (compared by id, never the department's name); a senior teacher with no `departmentId` reads no teacher. A list query must filter on that `departmentId` (`src/hooks/useDepartmentTeachers.ts`, one cached read shared by the form and the page). Tested in `rules-tests/departmentTeachers.rules.test.ts`.

**Privacy:** rules cannot limit fields, so a senior teacher can read the whole profile document of each teacher in their own department, not only the name. Accepted by the owner (2026-11-27); a server-side staff list would allow names only.

## Submission files in chunks (`submissions/{studentId}/uploads/{uploadId}` and `…/chunks/{chunkId}`, v2.96.0)

Design: `docs/miscellaneous-specs/SUBMISSION_FILES_SPEC.md` (sections 4, 5 and 9). A student's work is sent as an upload record plus chunks of at most 921,600 bytes, in four kinds of batch:

- **Reserve.** The student creates their own `pending` upload while the work is open, taking the assignment's upload gate (`uploadGate/state.pendingUploadId`), one start on their hourly gate (`institutions/{id}/submissionUploadGates/{studentId}`, 10 an hour) and the upload's bytes on both space counters. Large work (over 512,000 bytes) is refused past 75,000,000 bytes for the school, 300,000,000 in total, or while `appConfig/submissionFiles.largePaused` is true.
- **Chunk.** Only the student, only while the upload is pending and under 24 hours old (`createdAt + 24h`; nothing stores an expiry). A chunk may be written again, so a retry after a lost reply works.
- **Commit.** The upload goes `pending` → `committed` in the batch that writes the submission, its attempt, the tombstone and the freed gate, with the submission's `uploadId` pointing at it; the previous upload goes `committed` → `superseded`.
- **Removal.** Chunks first, then the record, with both counters lowered by its `totalBytes` in the same batch. The student may remove only a pending or superseded upload, never their current files; an admin may remove any.

**Removal on schedule (PR E1).** A grade may set the submission's `filesDeleteAt` to 14 days after `request.time` (up to 2 minutes early, since `gradedAt` is the server's time) or to the term's end when that comes first; a Return may set it back to the term's end; neither may move it once `filesRemoved` is true. Once the date has passed, the assignment's teacher or a senior teacher who may act on it may also delete the current upload and its chunks (`staffMayRemoveDueFiles`, two more rule calls, about three per chunk delete), and a teacher's update may set only `filesRemoved` from false to true, in the batch that deletes the record and lowers both counters. Admins could already delete any upload.

**Free space now (PR E2).** A collection-group rule, `match /{path=**}/submissions/{studentId}`, lets the school's admins and the super_admin read submissions through one query, which must filter on `institutionId` so the rules can check it against theirs. It uses no `get()`. Senior teachers are left out, since submissions hold no `departmentId`. The query (`institutionId`, `filesRemoved == false`, `filesDeleteAt <= now`) has its own index. Admins also count a term's ungraded submissions through it on Home (`institutionId`, `termId`, `status in [submitted, late]`, PR E4b), with an index of its own.

**Counters.** `institutions/{id}/usage/submissionFiles` and `usage/submissionFiles` change only together with an upload made or removed in the same batch: each write names it in `lastUploadPath`, and the change must equal its `totalBytes` (up when it is created in this batch, down when it is gone). Any member of the school reads the school's counter; any signed-in user reads the total.

**Who reads.** The upload record: the student, the assignment's teacher, a senior teacher who may act on it, and admins. The chunks: the same, plus a linked parent. The spectator reads neither (S26). The gates are read by their student only.

**The 1,000-expression limit.** Firestore stops a request after 1,000 expressions, counted across the whole batch, and evaluates `let` bindings and function arguments again at each use. A 12-file reserve and commit with checks per file went over it. So the submission and attempt keep parallel lists (`fileNames`, `fileTypes`, `fileSizes`) checked whole (`join()` with a regular expression, `hasOnly`, list equality), the attempt is checked as a copy of its submission through `getAfter`, and the per-file checks read the request's own fields, never a `get()` result. `rules-tests/submissionChunks.rules.test.ts` commits 12 files to keep this in view.

**Index.** `firestore.indexes.json` exempts `chunks.data` from single-field indexing, so the bytes are not stored twice.

**Since C2 (v2.97.0)** the chunked shape is the only one: a submission or attempt create with the old inline fields (`fileDataUrl`, `fileName`, `mimeType`, `fileSize`) is refused, so web tabs from before v2.96.0 and a mobile app without the chunked flow can no longer submit. A resubmission may still delete those fields from a document the one-time conversion missed (it ran on 2026-12-13 and left none). An admin may delete an upload gate, so deleting an assignment removes its uploads, chunks, gates and counted bytes (`docs/ISSUES_AND_GAPS.md` item 92).

## Student group sets (`groupSets/{setId}`, `groupViews/{groupId}`, `memberViews/{uid}`, Group Work W1a, W1b and W2b1)

Design: `docs/miscellaneous-specs/GROUP_WORK_SPEC.md` (sections 4 and 9). A set splits one class's students, for one subject and term, into groups; its `memberGroup` map (`uid → groupId`) is the only record of who is in which group.

- **Who manages a set** (`mayManageGroupSet`): admins and the super_admin, a regular teacher listed in the subject's `teacherIds`, and a senior teacher of the subject's department (or who teaches it), found with one `get()` of the subject. The spectator reads every set and writes none. Students and parents never read a set.
- **Shape** (`groupSetShapeOk`): only the listed fields; `kind` is `'reusable'`, or `'assignment'` with the `assignmentId` of the one assignment it was made for (W2a; only that kind has the field, and an update can't change it); a name of 1 to 80 characters; at most 60 groups and 100 members; `updatedBy` is the writer and `updatedAt` is `request.time`. Rules cannot loop, so each group's name length and whether members are in the class are checked by the page.
- **Create** also requires `departmentId` to equal the subject's, so a senior teacher's list query (filtered on `departmentId`) can be proved. **Update** keeps the class, subject, term, department, kind and creator. **Delete** goes to the same people.
- **List queries** must filter on `subjectId` (teachers) or `departmentId` (senior teachers) so the rules can be checked against the query; a teacher's query without `subjectId` is refused.
- **Views:** written by anyone who manages the parent set, one `get()` of it each. A group view holds `name`, `memberIds`, `memberNames` (the same size) and up to 300 `parentIds`; a member view holds `groupId` (which must equal the set's `memberGroup` entry for that uid), `groupName` and `memberCount`. Read by those who manage the set, admins and the spectator; a group view also by the students in `memberIds`, and a member view by that student and a linked parent (`student_parents/{parentUid}_{studentUid}` exists). The pages that make those reads come in W2. The page writes views in batches of 8 to stay inside the 20-lookup limit of a batch (`rules-tests/groupSets.rules.test.ts` writes 8).
- **Copies (W1b):** a set made by Copy to next term may carry `copiedFromSetId`, a string of 1 to 40 characters. It is optional, and an update can't change it, like the scope.
- **Lists (W1b):** those who manage a set list its views to rebuild them, and count them (one read per count) when the editor opens. An admin lists sets by `classId`, `subjectId` or `termId` to delete a class's, subject's or term's sets. All are equality filters on automatic indexes.
- **Which assignments use a set (W2b1):** a reusable set's `assignmentIds` (at most 100) is changed only by its own update branch, by those who manage the set, one id at a time and named in `lastAssignmentChange`: the list must equal the old one plus that id (and the assignment, after the batch, uses this set) or minus it (and the assignment no longer does), one `getAfter` of the assignment. A new set can't carry either field, and the editor's full update can't change them. A group assignment's `groupWorkValid` requires a reusable set to list it.
- **Deleting a set in use (W2b1):** a reusable set only when its `assignmentIds` is empty; a set made for one assignment only once that assignment is gone or uses another set (one `getAfter`), so the page deletes it after the assignment.
- **Audit:** `group_set_edit` is on the admins' and teachers' `audit_log` lists.
- **Deletion:** deleting a student takes them out of every set and its views; deleting a class, subject or term (on its list page or, for a term, by the calendar wizard) deletes its sets and their views first (W1b); deleting a school removes `groupSets` and both view subcollections.

## Time block dates (session changes SC-B1)

Design: `docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md` (sections 5.5 and 6). Edit dates, Make them match and the Terms list's Edit save a custom time block's year doc and term doc in one batch (`src/lib/blockDatesSave.ts`).

- **No new rule for the docs:** years and days off are written by `isAdmin()`; the term update needs `termDatesStillValid()`; a holiday from the rules can't be deleted (H9), so only days an admin added are deleted with a shorter block.
- **Audit:** `time_block_dates_edit` is on the admins' `audit_log` list only, not the teachers'.
- **Reads:** the check for registers outside the new dates uses `limit(1)` queries on the existing `generalAttendance` (`classId`, `date`) and `subjectAttendance` (`subjectId`, `classId`, `sessionDate`) indexes.

## Session changes (SC-C1, SC-C2)

Design: `docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md` (section 5). `institutions/{id}/sessionChanges/{id}` holds one doc per changed session (`sc_{subjectId}_{classId}_{originalDate}`, or `sc_{subjectId}_{classId}_add_{newDate}` for an added one) and, in custom mode, one subject-end doc per class (`se_{subjectId}_{classId}_{termId}`, kind `end`).

- **Read:** everyone signed in to the school; the app filters students and parents to their classes.
- **Write:** admins of the school, super admins, and the subject's teachers (regular or senior, `teacherIds`).
- **Shape:** an exact key list; the id matches the fields; `termId` is the class's; `kind` switches only between `postponed` and `cancelled`; `reason` 1–200 characters; `startTime` and `duration` both or neither.
- **Registers:** found by their fixed `sa_` ids with `exists()`: a saved register on the original date refuses any write, and one on the stored new date refuses an update or an undo (SC19, SC23).
- **Dates:** never before the term's start; at most its end in standard mode, at most 120 days past it in custom mode (`jamaicaEndOfDay` and `duration.value(120, 'd')`).
- **Subject end:** an `se_` doc needs its change to exist after the same write with the same subject, class, term and date; an `sc_` update or undo is refused while the `se_` doc still names it with an old date. A lone `se_` delete (since SC-D1, `subjectEndGone`) is allowed only once nothing it names runs past the block's end after the write: the term's end has reached the doc's end (checked first, so a block-date save reads only the term), or its change is gone, cancelled, without a date, or on a date the term's end reaches.
- **Assignments (SC-D1):** an assignment's `termEndAt` may be the term's end or the end of its class's `se_{subjectId}_{classId}_{termId}` doc, read with `getAfter()` (`termEndMatchesTerm`, up to two calls). `rules-tests/subjectEndAssignments.rules.test.ts`.
- **Clean-up:** an admin may delete a change when its subject, class or term is gone after the same write; anyone who may change the subject's sessions may delete one whose class has moved to another term (SC29).
- **Audit:** `session_change` is on the admins' and the teachers' `audit_log` lists.
- **Calls:** an `sc_` write uses up to 8 (user, subject, class, term, institution, two registers, the `se_` doc). `rules-tests/sessionChanges.rules.test.ts`.
- **Deletion:** deleting a subject, class or term deletes the record first, then its changes in batches of six: each clean-up delete reads up to three docs, and a batch may read 20 (the emulator doesn't enforce that limit). An `se_` delete reads the term, and its change when the term's end hasn't reached it. An admin may also delete a change, and its `se_` doc, whose class was taken off a class-scoped subject (`classScope == 'class'`, class not in `classIds`), from the Academic Calendar's Session changes list (SC-D2); this reads the subject doc the clean-up already reads. Deleting a school removes the collection.
- **Saves (SC-C2):** the Change session dialog saves in one transaction (`src/lib/sessionChangeTransaction.ts`) that reads each change doc, the `se_` doc and the registers the rules check, by id, then writes the changes, the `se_` doc and one `session_change` audit entry per session; at most 6 sessions per save keeps it under the 20-document limit. `rules-tests/sessionChangeSaves.rules.test.ts` runs that same code against the emulator as each role.
- **Subject registers (SC-C2):** the nested `subjectAttendance` read rule lets the subject's teachers read its registers, senior as well as regular (`isTeacher()` with `teacherIds`), saved or not yet saved (by the fixed id). Senior teachers open the subject register to change its sessions; saving a register stays with admins and regular teachers.

## Time block delete (session changes SC-B2)

Design: `docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md` (SC21, SC24, SC27). Deleting a custom time block's term from the Terms list deletes the term, its year doc and the year's days off in one batch (`src/lib/blockDelete.ts`).

- **Days off (SC24):** the nested `nonSchoolDays` delete rule still refuses a holiday from the rules (`holidayKey`) while its year exists (H9). It allows one when the doc names its year and `existsAfter()` shows that year gone after the same write. Every day in the batch names the same year path, so the batch spends one call on it; `rules-tests/blockDelete.rules.test.ts` deletes a term, a year and 30 days off in one batch.
- **No other rule change:** the term delete stays `isAdminOrAbove()`, the year delete `isAdmin()`; the app offers the block delete to institution admins only (SC25).
- **Reads (SC27):** one `getCountFromServer` per kind that can name the block: 11 collections by `termId`, 7 by `academicYearId` (`src/lib/blockUse.ts`), and one on `terms` by `academicYearId`: a year that holds several terms keeps the plain term delete. They use the automatic single-field indexes; each count costs one read per 1,000 matches, at least one. An institution admin may read all 18.

## Group assignments and group submissions (Group Work W2a, W2b1, W3a and W3b2)

Design: `docs/miscellaneous-specs/GROUP_WORK_SPEC.md` (sections 4.4, 5 and 9). Since W3b2 the form offers group assignments in every build (it was behind the `VITE_GROUP_ASSIGNMENTS` switch from W2b1 to W3b1); the rules didn't change. The rules don't refuse turning group work off after a group has handed in (they can't list `groupSubmissions`); the form's lock stops it.

- **The assignment** may carry `groupWork: { setId, gradeMode }` (`groupWorkValid`): only those two keys, `gradeMode` `'shared'` or `'individual'`, `gradingMode == 'gradebook'` (GW11), and a set (read with `getAfter`, so a set for this assignment only can be made in the same batch) of the assignment's class, subject and term. A set of kind `'assignment'` must name this assignment. Locking the settings once a group has submitted is the form's job: rules can't count.
- **`assignments/{a}/groupSubmissions/{groupId}`:** one per group. **Create** (the first commit) by a student in the group view of the assignment's set, copying its `memberIds`, `parentIds` and `name` exactly; `submittedBy` is the writer. **Update** by a member frozen in `memberIds` (even one since moved out of the group view): one attempt more, at most 20, never over graded work; `memberIds`, `parentIds`, `setId` and `groupId` can't change. Both run the same file, time, class, open and retention checks as a student's own submission. **Staff** (admin, the assignment's teacher, a senior teacher who may act on it) may only refresh `parentIds`, to exactly the group view's list so no other parent can be let in, mark due files removed, or (since W3a) grade it or return it, with the checks of a student's submission and a `gradeMode` of `shared` or `individual`; they also mark its tombstone graded. **Read:** members, parents in `parentIds`, staff and the spectator; a missing document may be read by anyone in the school, so a member can see the group hasn't submitted.
- **Under it,** laid out as a student's submission: `attempts/{n}` (with `submittedBy`; read by members and staff), `uploads/{id}` (with `createdBy`, the member who made it), `uploads/{id}/chunks/{id}` (read by members, parents in `parentIds` and staff, never the spectator; written only by `createdBy`), and `uploadGate/state` (one unfinished upload per group). A member may remove a superseded upload, their own unfinished one, or another member's left for over an hour. The hourly gate stays per student. `groupSubmissionTombstones/{groupId}` sits beside the submissions.
- **`groupSubmissions/{groupId}/memberGrades/{uid}` (W3a):** a member's own grade in individual mode, `grade`, `maxGrade` and an optional `feedback` (at most 2,000 characters). Written by the same staff, for a uid in the submission's `memberIds` only; read by that student, a linked parent, staff and the spectator; deleted by staff (a Return) or admins (an assignment delete). Results need no new rule: every group result is a Gradebook one, which a teacher may already delete, so a Return's deletes go in batches of 8 (`rules-tests/groupGrading.rules.test.ts` grades and returns a 30-member group).
- **Counters:** `counterChangeValid` accepts upload paths under `groupSubmissions` as well as `submissions`.
- **Collection group:** admins may query `groupSubmissions` across the school (Free space now, the ungraded count), filtered on `institutionId`. Two indexes: `institutionId, filesRemoved, filesDeleteAt` and `institutionId, termId, status`.
- **Rule calls:** a first commit adds the group view to a student's commit; a large first reserve reads me(), the assignment, the group submission, the group view, both gates, both counters and `appConfig`. `rules-tests/groupSubmissions.rules.test.ts` commits 12 files both ways.
- **Deletion:** deleting the assignment removes every group's uploads, gate, submission, attempts, members' grades and tombstone, and a set made for it alone; deleting a school removes both collections.

## System records in `institutions` (SMS-171)

Three documents in `institutions` are not schools: `_placeholder`, `_platform` (the super admin's platform audit log) and `master` (LOGIN_ARCHITECTURE.md §6, ISSUES_AND_GAPS item 101). `isSystemInstitution(id)` lists them; the same ids are in `src/lib/systemInstitutions.ts` and the scripts, and a test keeps them equal.

- **Users:** a super admin cannot create a user whose `institutionId` is a system id. No one can move a user later: `institutionNotChanged()` already freezes the field.
- **School data:** `institutionFieldMatchesPath()` refuses every nested write under a system id, and the super-admin branch of `writingToMyInstitution()` refuses a flat document naming one (`.get('institutionId', '')`, so a document without the field still passes).
- **The records:** a super admin cannot create, update or delete a system record from the app; only the Admin SDK scripts touch them.
- **Unchanged:** entries in `institutions/_platform/audit_log` (that rule checks `validAuditEntry()`), and every real school.
- **Size:** about +270 bytes in the deploy copy. Tests: `rules-tests/systemInstitutions.rules.test.ts`.

## Realtime Database rules (`database.rules.json`)

The tracked file `database.rules.json` is authoritative; deploy with `firebase deploy --only database --project <id>`. It is pinned by `src/lib/__tests__/databaseRules.test.ts`, tested against the emulator by `rules-tests/rtdbFiles.rules.test.ts` and `rules-tests/rtdbMembers.rules.test.ts` (`npm run test:rules`), and explained in `docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md`. Default is deny; three branches are open:

- **`/sessions/{uid}`** — the single-session lock; only the signed-in owner reads or writes it.
- **`/members/{uid}`** (since v2.118.0) — the account's membership record, `{ institutionId, admin? }`, membership only, no roles. The account reads its own and its school's admins read it; it is written only by a school admin for their own school (both before and after the change) or by a platform admin (`institutionId "*"`), never by the account itself. A school admin may also set the admin flag within their own school, which only lets that account manage the school's records. The app writes it when an account is created, imported or reactivated and removes it on deactivation or delete; `scripts/sync-rtdb-members.mjs` repairs it. Indexed on `institutionId`.
- **`/files/{institutionId}/{blobKey}`** — large lesson-note and assignment files (500 KB to 5 MB). Read by exact path only (no listing); create or delete only, never overwrite; the key must be a lower-case UUID; fixed fields (`dataUrl`, `size`, `mimeType`, `uploadedAt`, `uploadedBy`) with an allowed type, a size cap and the uploader's own uid. Every create or delete must move `usage/institutions/{institutionId}/bytes` and `usage/total/bytes` by exactly the file's size in the same write, and both change markers (below) must name this file, so one write changes one file.
- **`/usage/institutions/{institutionId}/bytes`** (cap 200,000,000) and **`/usage/total/bytes`** (cap 700,000,000, because the counters hold raw sizes and the database stores base64, about 4/3 larger, so this is about 933 MB stored) — the byte counters. A counter changes only in the same write as a file create or delete, with **`/usage/changes/{institutionId}`** and **`/usage/totalChange`** (`{ key, at }`, the second also naming the institution): each must be written at the server's `now` and name a file whose existence flips in that write. A counter write on its own is refused.
- **`/usage/downloads/{yyyy-mm}/total/bytes`** and **`/usage/downloads/{yyyy-mm}/institutions/{institutionId}/bytes`** — monthly download counters. They rise only in the same write as the downloading account's **`/usage/downloads/{yyyy-mm}/readers/{uid}`** record (`{ institutionId, key, step, at, windowStart, bytes }`, its owner's only), and by exactly its `step`. The record must name a stored file, its `step` must be that file's size on the wire (`ceil(size × 4/3) + 100`, at most 7,100,000), and `bytes` counts the account's downloads in a rolling hour, at most 500,000,000. The school counter must be the one the record names. The month is checked on the counters themselves, since a parent's `.validate` does not run for a child write.
- **`/config/largeFileReadsPaused`** and **`/config/largeFileWritesPaused`** — kill switches. Any signed-in user can read them and only the Admin SDK can write them (`scripts/set-large-files-paused.mjs`). The read switch refuses reads of `/files`. The write switch refuses new files there, and never a delete.

**Known limits:** these rules cannot read Firestore and the app has no custom claims, so they **cannot check a caller's role or class**. Since v2.118.0 they check the **institution**: reading, creating, deleting or counting a file under `/files/{institutionId}` needs a `/members/{uid}` record naming that institution. Within a school, any member who learns a file's key can read it, and teachers' and admins' upload rights are checked by the app, not the rules.

**Firestore side** (`firestore.rules`): `isValidBlobKey()` and `isValidAttachmentSize()` helpers; a lesson note's `attachment/data` holds exactly one of `dataUrl` or `blobKey`; an assignment's `attachmentBlobKey` may not accompany `attachmentDataUrl`; student submissions never use a key (since v2.96.0 they use Firestore chunks, above).

## History

The block below is preserved as a point-in-time historical snapshot of the rules as documented prior to the CLI/convention change above — it may already be stale relative to `firestore.rules` and should not be treated as current. Kept only because several other specs in this repo (`DISCIPLINARY_ACTION_SPEC.md`, `SUBJECT_FORM_SPEC.md`, and others) reference this file by name; do not update this snapshot going forward — update `firestore.rules` instead.

### Rules snapshot (pre-CLI, historical)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // ── Helpers ────────────────────────────────────────────────────────────
    function isSignedIn() {
      return request.auth != null;
    }

    function me() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }

    function myRole() {
      return me().role;
    }

    function myInstitutionId() {
      return me().institutionId;
    }

    function isSuperAdmin() {
      return isSignedIn() && myRole() == 'super_admin';
    }

    function isAdmin() {
      return isSignedIn() && myRole() == 'institution_admin';
    }

    function isAdminOrAbove() {
      return isSuperAdmin() || isAdmin();
    }

    function isTeacher() {
      return isSignedIn() && (myRole() == 'senior_teacher' || myRole() == 'regular_teacher');
    }

    function isSeniorTeacher() {
      return isSignedIn() && myRole() == 'senior_teacher';
    }

    function isTeacherOrAbove() {
      return isAdminOrAbove() || isTeacher();
    }

    function isParent() {
      return isSignedIn() && myRole() == 'parent';
    }

    function isOwner(uid) {
      return isSignedIn() && request.auth.uid == uid;
    }

    function roleNotChanged() {
      return !('role' in request.resource.data.diff(resource.data).affectedKeys());
    }

    function institutionNotChanged() {
      return !('institutionId' in request.resource.data.diff(resource.data).affectedKeys());
    }

    // Super admin bypasses institution scoping ('*' sentinel)
    function sameInstitution(docInstitutionId) {
      return isSuperAdmin() || myInstitutionId() == docInstitutionId;
    }

    // For creates: check the institution on the incoming document
    function writingToMyInstitution() {
      return isSuperAdmin() || request.resource.data.institutionId == myInstitutionId();
    }

    // Returns true if the calling teacher is the designated class teacher
    // for the given classId. Pass resource.data.classId on update and
    // request.resource.data.classId on create.
    function isClassTeacherFor(docClassId) {
      return isTeacher()
        && get(/databases/$(database)/documents/classes/$(docClassId)).data.classTeacherId
           == request.auth.uid;
    }

    // Returns true if the calling user is a senior teacher whose department
    // matches the given departmentId. Pass resource.data.departmentId on update
    // and request.resource.data.departmentId on create.
    // Requires the target document to store a departmentId field.
    // NOTE: this copy is an older snapshot. The live helper in firestore.rules
    // reads users/{uid}.departmentId first and only falls back to the legacy
    // teachers/{uid} mirror, which the app no longer writes. A teacher with no
    // departmentId on their users doc matches nothing — see ISSUES_AND_GAPS.md
    // #38 for how that is now prevented and surfaced.
    function isSeniorTeacherFor(docDepartmentId) {
      let teacher = get(/databases/$(database)/documents/teachers/$(request.auth.uid)).data;
      return myRole() == 'senior_teacher'
        && teacher.departmentId == docDepartmentId;
    }

    // ── Users ──────────────────────────────────────────────────────────────
    match /users/{uid} {
      // Own profile always readable; admins read within their institution;
      // teachers can read student profiles within their institution (required for subject/general attendance).
      // ⚠️  DEPLOY REQUIRED: the teacher clause below was added to fix subject attendance and general attendance
      // empty-student bugs. Copy these rules into the Firebase Console → Firestore → Rules tab and publish.
      allow read: if isOwner(uid)
        || (isAdminOrAbove() && sameInstitution(resource.data.institutionId))
        || (isTeacher() && sameInstitution(resource.data.institutionId) && resource.data.role == 'student');

      // super_admin can create any role; institution_admin is restricted to
      // non-privileged roles and cannot elevate to institution_admin or super_admin
      allow create: if isSuperAdmin()
        || (isAdmin() && writingToMyInstitution() && request.resource.data.role in ['senior_teacher', 'regular_teacher', 'student', 'parent']);

      // An owner may change only the fields ownerMayEditOwnProfile() lists — an
      // ALLOW-LIST: toursCompleted and mustChangePassword (only to false) for any
      // role, plus name/phone/emergencyContact for a super_admin. classId,
      // assignedClassId, canGenerateSchedule, departmentId, status, houseId,
      // email and the other identity fields are trusted by other rules or by
      // reports, so only an admin sets them. role and institutionId stay frozen
      // for everyone.
      // Admins can edit any profile within their institution — this broad clause
      // also covers institution_admin writing canGenerateSchedule on a
      // senior_teacher's document — EXCEPT another institution_admin's: only a
      // super_admin edits admins.
      allow update: if (isOwner(uid) && roleNotChanged() && institutionNotChanged()
            && ownerMayEditOwnProfile())
        || (isAdminOrAbove() && sameInstitution(resource.data.institutionId)
            && institutionNotChanged() && roleNotChanged()
            && (isSuperAdmin() || resource.data.role != 'institution_admin'));

      // Super admin can delete any user document. An institution_admin can delete a
      // student's or a teacher's (never an admin's, a parent's or any other role's, and
      // never their own) in their own institution: the "Delete user" button removes
      // the person's data first and this document last. The Firebase Auth account is
      // removed afterwards by scripts/remove-orphan-auth-accounts.mjs.
      allow delete: if isSuperAdmin()
        || (isAdmin() && !isOwner(uid)
            && sameInstitution(resource.data.institutionId)
            && resource.data.role in ['student', 'regular_teacher', 'senior_teacher']);
    }

    // ── Activity log (per-user subcollection) ──────────────────────────────
    // Users read their own log. Admins read via Collection Group (see below).
    // Users write only sign_in / profile_update entries; an admin may write only
    // photo_update into another account's log. Exact key set (+ recordedAt),
    // institutionId must be the account's real one, detail <= 200 chars.
    // `timestamp` is the legacy CLIENT-supplied ISO string (shape-checked only);
    // `recordedAt` must equal request.time and is the trustworthy time.
    // Admins cannot read individual subcollections via this rule — use Collection Group.
    match /users/{uid}/activity_log/{eventId} {
      allow read:   if isOwner(uid);
      allow create: if request.resource.data.keys().hasOnly(
            ['eventType','detail','timestamp','uid','institutionId','recordedAt'])
        && request.resource.data.keys().hasAll(
            ['eventType','detail','timestamp','uid','institutionId','recordedAt'])
        && request.resource.data.uid == uid
        && request.resource.data.recordedAt == request.time
        && request.resource.data.detail is string
        && request.resource.data.detail.size() <= 200
        && request.resource.data.timestamp is string
        && request.resource.data.timestamp.matches('^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$')
        && (
          (isOwner(uid)
            && request.resource.data.eventType in ['sign_in', 'profile_update']
            && (request.resource.data.institutionId == myInstitutionId()
                || (isSuperAdmin() && request.resource.data.institutionId in ['', '*'])))
          || (isAdminOrAbove()
            && request.resource.data.eventType == 'photo_update'
            && sameInstitution(get(/databases/$(database)/documents/users/$(uid)).data.institutionId)
            && request.resource.data.institutionId
                 == get(/databases/$(database)/documents/users/$(uid)).data.institutionId)
        );
      allow update, delete: if false;
    }

    // ── Subjects ───────────────────────────────────────────────────────────
    match /subjects/{subjectId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId) && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Classes ────────────────────────────────────────────────────────────
    match /classes/{classId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId) && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Terms ──────────────────────────────────────────────────────────────
    // Grading periods within a school year. Admin-managed, read by everyone
    // in the institution. Status transitions (open/closed) are enforced in
    // the application layer, not in rules.
    match /terms/{termId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Academic Years ─────────────────────────────────────────────────────
    match /academicYears/{yearId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId);

      allow create, update, delete: if isSignedIn()
        && isAdmin()
        && writingToMyInstitution();
    }

    // ── Non-School Days ────────────────────────────────────────────────────
    match /nonSchoolDays/{dayId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId);

      allow create, update, delete: if isSignedIn()
        && isAdmin()
        && writingToMyInstitution();
    }

    // ── Houses ─────────────────────────────────────────────────────────────
    // Institution-defined houses (e.g. boarding houses, sports houses).
    // Only institution_admin can create, update, or delete.
    // All signed-in institution members can read.
    match /houses/{houseId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdmin() && writingToMyInstitution();
      allow update: if isAdmin()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Departments ────────────────────────────────────────────────────────
    // Academic departments. Each has a headTeacherId pointing to a senior
    // teacher; this reference is validated in the application layer.
    match /departments/{departmentId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Teachers ───────────────────────────────────────────────────────────
    match /teachers/{teacherId} {
      allow read: if isOwner(teacherId)
        || (isSignedIn() && sameInstitution(resource.data.institutionId));
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      // Admin-only. The owner used to be able to edit their own mirror, and
      // isSeniorTeacherFor() trusted its departmentId (a self-assignment path);
      // both are closed — the live helper reads users.departmentId only.
      allow update: if isAdminOrAbove()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Students ───────────────────────────────────────────────────────────
    match /students/{studentId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || isOwner(studentId)
        || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + studentId)));
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if (isAdminOrAbove() || isOwner(studentId))
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Parents ────────────────────────────────────────────────────────────
    match /parents/{parentId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || isOwner(parentId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if (isAdminOrAbove() || isOwner(parentId))
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Teacher-Classes junction ───────────────────────────────────────────
    match /teacher_classes/{docId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Student-Parents junction ───────────────────────────────────────────
    // Document ID format: {parentId}_{studentId}
    match /student_parents/{docId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || resource.data.studentId == request.auth.uid
        || resource.data.parentId == request.auth.uid;
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Lessons ────────────────────────────────────────────────────────────
    // Senior teachers may edit any lesson in their department.
    match /lessons/{lessonId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isTeacherOrAbove() && writingToMyInstitution();
      allow update: if sameInstitution(resource.data.institutionId)
        && (isAdminOrAbove()
          || (isTeacher() && resource.data.teacherId == request.auth.uid)
          || isSeniorTeacherFor(resource.data.departmentId))
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Exams ──────────────────────────────────────────────────────────────
    // Senior teachers may edit any exam in their department.
    match /exams/{examId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isTeacherOrAbove() && writingToMyInstitution();
      allow update: if sameInstitution(resource.data.institutionId)
        && (isAdminOrAbove()
          || (isTeacher() && resource.data.teacherId == request.auth.uid)
          || isSeniorTeacherFor(resource.data.departmentId))
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Assignments ────────────────────────────────────────────────────────
    // Senior teachers may edit any assignment in their department.
    match /assignments/{assignmentId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isTeacherOrAbove() && writingToMyInstitution();
      allow update: if sameInstitution(resource.data.institutionId)
        && (isAdminOrAbove()
          || (isTeacher() && resource.data.teacherId == request.auth.uid)
          || isSeniorTeacherFor(resource.data.departmentId))
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Results ────────────────────────────────────────────────────────────
    // Stage 2: regular_teacher create/update now requires uid in subject's teacherIds.
    // senior_teacher access via isSeniorTeacherFor(departmentId) is unchanged.
    // The original teacherId == request.auth.uid and score guards are preserved.
    match /results/{resultId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || resource.data.studentId == request.auth.uid
        || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId)));

      allow create: if isTeacherOrAbove()
        && writingToMyInstitution()
        && request.resource.data.teacherId == request.auth.uid
        && request.resource.data.score <= request.resource.data.maxScore
        && (isAdminOrAbove()
          || isSeniorTeacherFor(request.resource.data.departmentId)
          || (myRole() == 'regular_teacher'
              && request.auth.uid in get(
                   /databases/$(database)/documents/subjects/$(request.resource.data.subjectId)
                 ).data.teacherIds));

      allow update: if sameInstitution(resource.data.institutionId)
        && request.resource.data.score <= request.resource.data.maxScore
        && (isAdminOrAbove()
          || isSeniorTeacherFor(resource.data.departmentId)
          || (myRole() == 'regular_teacher'
              && resource.data.teacherId == request.auth.uid
              && request.auth.uid in get(
                   /databases/$(database)/documents/subjects/$(request.resource.data.subjectId)
                 ).data.teacherIds))
        && institutionNotChanged();

      allow delete: if (isAdminOrAbove() && sameInstitution(resource.data.institutionId))
        || (isTeacher()
            && sameInstitution(resource.data.institutionId)
            && resource.data.source == 'gradebook');
    }

    // ── Feedback Comments ──────────────────────────────────────────────────
    // Stage 2: regular_teacher create/update now requires uid in subject's teacherIds.
    // senior_teacher access via isSeniorTeacherFor(departmentId) is unchanged.
    // Upsert key updated: studentId + teacherId + subjectId + termId (enforced at app layer).
    match /feedback_comments/{docId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || resource.data.studentId == request.auth.uid
        || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId)));

      allow create: if writingToMyInstitution()
        && (isAdminOrAbove()
          || (request.resource.data.teacherId == request.auth.uid
              && (isSeniorTeacherFor(request.resource.data.departmentId)
                  || (myRole() == 'regular_teacher'
                      && request.auth.uid in get(
                           /databases/$(database)/documents/subjects/$(request.resource.data.subjectId)
                         ).data.teacherIds))));

      allow update: if sameInstitution(resource.data.institutionId)
        && (isAdminOrAbove()
          || isSeniorTeacherFor(resource.data.departmentId)
          || (myRole() == 'regular_teacher'
              && resource.data.teacherId == request.auth.uid
              && request.auth.uid in get(
                   /databases/$(database)/documents/subjects/$(request.resource.data.subjectId)
                 ).data.teacherIds))
        && institutionNotChanged();

      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Student Activities ────────────────────────────────────────────────────
    // Extra-curricular activities entered per student per term by institution_admin.
    // Teachers and admins can read all within the institution; students and parents
    // can read records belonging to the student (or linked child).
    match /studentActivities/{id} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (isTeacherOrAbove()
          || resource.data.studentId == request.auth.uid
          || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId))));
      allow create: if isAdmin() && writingToMyInstitution();
      allow update: if isAdmin()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Student Responsibilities ───────────────────────────────────────────────
    // Positions of responsibility per student per term. Same access pattern as
    // studentActivities.
    match /studentResponsibilities/{id} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (isTeacherOrAbove()
          || resource.data.studentId == request.auth.uid
          || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId))));
      allow create: if isAdmin() && writingToMyInstitution();
      allow update: if isAdmin()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Report Card Comments ──────────────────────────────────────────────────
    // Section comments (classSupervisor, gradeSupervisor, principal, vicePrincipal)
    // written per student per term by institution_admin. Not exposed to teachers,
    // students, or parents — only institution_admin and super_admin can read.
    match /reportCardComments/{id} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && isAdminOrAbove();
      allow create: if isAdmin() && writingToMyInstitution();
      allow update: if isAdmin()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Report Cards ──────────────────────────────────────────────────────────
    // Generated report card documents, one per student per term.
    // Admins and teachers can read all within their institution.
    // Students read their own; parents read their linked child's.
    // Only institution_admin can create, update, or delete.
    match /reportCards/{id} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (isTeacherOrAbove()
          || resource.data.studentId == request.auth.uid
          || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId))));
      allow create: if isAdmin() && writingToMyInstitution();
      allow update: if isAdmin()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Disciplinary Actions ──────────────────────────────────────────────────
    // Merit/Demerit/Detention/Suspension log. Any teacher-or-above may create an
    // entry for any student in their institution. Only admins may edit/delete —
    // intentionally not even the original issuer, to keep this closer to an
    // audit trail. Read access matches reportCards/feedback_comments exactly:
    // staff, the student themself, and their linked parent.
    match /disciplinaryActions/{actionId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (isTeacherOrAbove()
          || resource.data.studentId == request.auth.uid
          || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId))));
      allow create: if isTeacherOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Reports (disabled — superseded by Report Cards) ───────────────────────
    // The /reports UI route has been removed. This rule locks the collection
    // to prevent stale data from being read or written.
    match /reports/{docId} {
      allow read, write: if false;
    }

    // ── Attendance ─────────────────────────────────────────────────────────
    // One record per student per school day. Documents must store classId
    // and departmentId at write time so the rules can resolve them.
    //
    // Write access:
    //   - admins: anywhere in their institution
    //   - class teacher: only for their class
    //   - senior teacher: anywhere in their department
    //
    // Read access:
    //   - teachers and admins: anywhere in their institution
    //   - student: their own records
    //   - parent: their linked child's records
    match /attendance/{recordId} {
      allow read: if (isTeacherOrAbove() && sameInstitution(resource.data.institutionId))
        || isOwner(resource.data.studentId)
        || (isParent() && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId)));

      allow create: if writingToMyInstitution()
        && (isAdminOrAbove()
          || isClassTeacherFor(request.resource.data.classId)
          || isSeniorTeacherFor(request.resource.data.departmentId));

      allow update: if sameInstitution(resource.data.institutionId)
        && (isAdminOrAbove()
          || isClassTeacherFor(resource.data.classId)
          || isSeniorTeacherFor(resource.data.departmentId))
        && institutionNotChanged();

      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── General Attendance Register ────────────────────────────────────────
    // One document per class + date + session (AM/PM).
    // Composite index required: institutionId ASC · classId ASC · date ASC · session ASC
    match /generalAttendance/{docId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (
          isAdminOrAbove()
          || isSeniorTeacher()
          || (
            // student: reads the full class document; client filters to own row
            myRole() == 'student'
            && get(/databases/$(database)/documents/users/$(request.auth.uid))
                 .data.classId == resource.data.classId
          )
          || (
            // parent: reads any document in their institution;
            // client filters to linked children only (rule-engine limitation)
            isParent()
          )
        );

      allow create, update: if isSignedIn()
        && writingToMyInstitution()
        && (
          isAdmin()
          || (
            isSeniorTeacher()
            && get(/databases/$(database)/documents/users/$(request.auth.uid))
                 .data.assignedClassId == request.resource.data.classId
          )
        );

      allow delete: if isSignedIn()
        && isAdmin()
        && sameInstitution(resource.data.institutionId);
    }

    // ── Subject Enrollments ────────────────────────────────────────────────
    // One document per subject-class pairing.
    // Doc ID: {subjectId}_{classId}
    // Schema: { institutionId, subjectId, subjectName, classId, className,
    //           enrollmentType, excludedStudentIds, excludedStudentNames,
    //           updatedAt, updatedBy }
    // enrollmentType: 'all' = entire class enrolled; 'selective' = class minus excludedStudentIds
    match /subjectEnrollments/{enrollmentId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);

      allow create: if isAdminOrAbove() && writingToMyInstitution();

      allow update: if isAdminOrAbove()
        && sameInstitution(resource.data.institutionId)
        && institutionNotChanged();

      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Subject Attendance Register ────────────────────────────────────────
    // One document per subject + class + session date. No AM/PM split.
    // Composite index required: institutionId ASC · subjectId ASC · classId ASC · sessionDate ASC
    match /subjectAttendance/{docId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId)
        && (
          isAdminOrAbove()
          || (
            myRole() == 'regular_teacher'
            && request.auth.uid in get(
                 /databases/$(database)/documents/subjects/$(resource.data.subjectId)
               ).data.teacherIds
          )
          || myRole() == 'student'  // client-side filtered to own records
          || isParent()             // client-side filtered to linked children
        );

      allow create, update: if isSignedIn()
        && writingToMyInstitution()
        && (
          isAdmin()
          || (
            myRole() == 'regular_teacher'
            && request.auth.uid == request.resource.data.teacherId
            && request.auth.uid in get(
                 /databases/$(database)/documents/subjects/$(request.resource.data.subjectId)
               ).data.teacherIds
          )
        );

      allow delete: if isSignedIn()
        && isAdmin()
        && sameInstitution(resource.data.institutionId);
    }

    // ── Attendance Summaries ──────────────────────────────────────────────────
    // Pre-computed per-student per-term totals (totalExpectedSessions, sessionsAbsent,
    // daysLate). Built by the admin Rebuild Summaries utility and used by
    // generateReportCard to populate attendance fields on the report card.
    // Read access mirrors report cards. Admin and senior_teacher may write
    // (the rebuild UI is admin-only; senior_teacher write access is reserved).
    //
    // resource == null guard: generateReportCard does a getDoc existence check on
    // this collection before any attendance has been saved. Without this branch,
    // CEL evaluates resource.data.institutionId as null → sameInstitution(null)
    // is false → PERMISSION_DENIED instead of "not found". Only teachers and
    // admins may perform the non-existent-doc probe; students and parents cannot
    // call generateReportCard so they are excluded from this branch.
    match /attendanceSummaries/{id} {
      allow read: if isSignedIn()
        && ((resource == null && isTeacherOrAbove())
            || (resource != null
                && sameInstitution(resource.data.institutionId)
                && (isTeacherOrAbove()
                  || resource.data.studentId == request.auth.uid
                  || (isParent()
                      && exists(/databases/$(database)/documents/student_parents/$(request.auth.uid + '_' + resource.data.studentId))))));
      allow create, update: if isSignedIn()
        && writingToMyInstitution()
        && (isAdmin() || isSeniorTeacher());
      allow delete: if isAdmin() && sameInstitution(resource.data.institutionId);
    }

    // ── Events ─────────────────────────────────────────────────────────────
    match /events/{eventId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId) && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Announcements ──────────────────────────────────────────────────────
    match /announcements/{announcementId} {
      allow read: if isSignedIn() && sameInstitution(resource.data.institutionId);
      allow create: if isAdminOrAbove() && writingToMyInstitution();
      allow update: if isAdminOrAbove() && sameInstitution(resource.data.institutionId) && institutionNotChanged();
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);
    }

    // ── Timetable Slots ────────────────────────────────────────────────────────
    // Weekly recurring schedule slots scoped to a term. institution_admin manages
    // all slots for their institution. senior_teacher can manage slots when
    // canGenerateSchedule == true on their users/{uid} document (per-user
    // delegation). All signed-in users in the institution can read.
    // Note: the get() call in the senior_teacher branches counts as one extra
    // Firestore read per rule evaluation — same trade-off as Issue #46.
    match /timetable_slots/{slotId} {
      allow read: if isSignedIn()
        && sameInstitution(resource.data.institutionId);

      allow create: if (isAdminOrAbove() && sameInstitution(request.resource.data.institutionId))
        || (isSeniorTeacher()
            && sameInstitution(request.resource.data.institutionId)
            && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.canGenerateSchedule == true);

      allow update, delete: if (isAdminOrAbove() && sameInstitution(resource.data.institutionId))
        || (isSeniorTeacher()
            && sameInstitution(resource.data.institutionId)
            && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.canGenerateSchedule == true);
    }

    // ── Institutions ───────────────────────────────────────────────────────────
    // super_admin reads all (audit-log filter dropdown). All other signed-in
    // users may only read their own institution. super_admin can create or delete.
    // institution_admin can update their own institution (e.g. gradingSystem field — N-2).
    match /institutions/{institutionId} {
      allow read: if isSuperAdmin() || myInstitutionId() == institutionId;
      allow create: if isSuperAdmin();
      allow update: if isSuperAdmin()
        || (isAdmin() && myInstitutionId() == institutionId);
      allow delete: if isSuperAdmin();
    }

    // ── Audit log (institution-scoped subcollection) ───────────────────────────
    // The rules text lives in firestore.rules (see the note at the top of this file).
    // Summary, so this stays a record of WHY rather than a second copy of the rules:
    //   - admins write every event type; a teacher writes only the teacher types
    //     (the record edits, the lesson plan events, rubric_file_edit and the six exam
    //     events, exam_paper_download included), so a teacher can never attribute a
    //     security event to themselves; a spectator writes none (no paper PDF for them);
    //   - every writer passes validAuditEntry(): performedBy == request.auth.uid,
    //     recordedAt == request.time, an exact key set, detail <= 300 chars;
    //   - a teacher reads only entries they wrote (their list query must filter on
    //     performedBy); update and delete are denied for everyone.
    // The event-type lists must match AuditEventType in src/lib/firebase.ts;
    // src/lib/__tests__/auditRules.test.ts fails when they drift.

    // ── Collection Group: activity_log ─────────────────────────────────────────
    // Allows institution_admin and super_admin to query collectionGroup("activity_log").
    // super_admin: platform-wide. institution_admin: scoped to their institutionId.
    match /{path=**}/activity_log/{eventId} {
      allow read: if isSuperAdmin()
        || (isAdmin() && resource.data.institutionId == myInstitutionId());
    }

    // ── Collection Group: audit_log ────────────────────────────────────────────
    // Allows super_admin to query collectionGroup("audit_log") across all institutions.
    match /{path=**}/audit_log/{eventId} {
      allow read: if isSuperAdmin();
    }

    // ── Gradebooks ─────────────────────────────────────────────────────────
    // Parent document per class+subject+term combination (ID: classId_subjectId_termId).
    // Subcollection `columns` holds user-defined assessment columns.
    // Column delete is restricted to the column creator or institution_admin, and, for an exam's own column
    // (exam_{examId}), those who may edit that exam (EXAMS_IN_GRADEBOOK_SPEC.md EG11, PR EG-C1).
    match /gradebooks/{gradebookId} {
      allow read: if isTeacherOrAbove() && sameInstitution(resource.data.institutionId);
      allow create: if isTeacherOrAbove() && writingToMyInstitution();
      allow update: if isTeacherOrAbove() && sameInstitution(resource.data.institutionId);
      allow delete: if isAdminOrAbove() && sameInstitution(resource.data.institutionId);

      match /columns/{colId} {
        allow read: if isTeacherOrAbove() && sameInstitution(resource.data.institutionId);
        allow create: if isTeacherOrAbove() && writingToMyInstitution();
        allow update: if isTeacherOrAbove() && sameInstitution(resource.data.institutionId);
        allow delete: if isSignedIn()
          && sameInstitution(resource.data.institutionId)
          && (isAdmin() || request.auth.uid == resource.data.createdBy
              || (resource.data.get('examId', null) is string
                  && colId == 'exam_' + resource.data.examId
                  && examStaffMay(institutionId, resource.data.examId)));
      }
    }

    // ── Deny everything else ───────────────────────────────────────────────
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
