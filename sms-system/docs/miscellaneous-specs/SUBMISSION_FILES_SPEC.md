# Larger Assignment Submissions: Spec

> **Status (2026-12-14, built):** PRs A to E4b are merged (v2.93.1 to v2.103.0). PR F was split by the owner: **F1** (docs: USER_GUIDE, Privacy Notice, compliance, this close-out) and **F2** (the Assignments tours, built 2026-12-14, v2.104.0). Everything in this spec is built. Deferred items are in `docs/BACKLOG.md` (Submission files).

> **Status (2026-12-14, PR E4b built, v2.103.0):** the ungraded-work reminder on Home (S28, section 8.1), the rest of PR E4.
>
> - **Where:** at the top of the regular teacher's, senior teacher's and institution admin's Home, one banner per term in its last 14 days with ungraded work (owner, 2026-12-14). The information and warning styles, the words and the "announced once" behaviour are E4a's (`UngradedWorkBanner`).
> - **Teachers:** "{n} pieces of work in {m} assignments are not graded. {Term} ends on {date}.", with up to 5 assignments as links (the most ungraded first), then "and N more" to the Assignments list opened with "Has ungraded work" ticked (`?ungraded=1`). Senior teachers see the same count over the assignments they oversee, with that link.
> - **Admins:** "{n} pieces of work are not graded.", from one collection-group `count()` per ending term on the new index (`institutionId`, `termId`, `status`), with the link.
> - **Reads:** none unless a term is in its last 14 days (the terms come from the cached terms query). Teachers then list the term's assignments with equality filters only (no new index) and count each, sharing the list's cache; admins make one count per ending term. Everything is kept 5 minutes and refreshed after a grade or a Return.
> - **super_admin:** their account's school is `*`, so their platform Home never shows the reminder; spectators, students and parents never see it.

> **Status (2026-12-14, PR E4a built, v2.102.0):** PR E4 is split into E4a (this) and E4b (owner, 2026-12-14; section 15). E4a is the ungraded-work reminder (S28, section 8.1) on the assignment pages.
>
> - **Assignment page:** above the roster, for the people who grade, a banner from 14 days before the term's end while anything is ungraded ("{n} pieces of work are not graded. Term ends on {date}."), and from 3 days before a warning that adds "Files will be removed on {date}." It is worked out from the submissions the page already listens to, so it reads nothing. During those 14 days the roster lists ungraded students first.
> - **Assignments list:** a "{n} ungraded" badge on each affected row (table and phone cards) and a "Has ungraded work" filter, shown only while some assignment's term is in its last 14 days. One `count()` per assignment (`useUngradedCounts`), kept 5 minutes and refreshed after a grade or a Return: teachers and senior teachers count every assignment in the window they see; admins only the rows on the page shown, and every assignment in the window while the filter is on.
> - **No index and no rules change:** each count queries one assignment's `submissions` on `status`, and the existing read rules already admit the people who grade it (emulator test).
> - **Who:** regular and senior teachers, institution admins, and a super_admin inside a school; not spectators (owner, 2026-12-14). Spectators see no badges and cause no counts (pre-PR review).
> - **E4b (next):** the Home banners for each of those roles, with the admins' school-wide collection-group `count()` per ending term and its index (section 4.7).

> **Status (2026-12-14, PR E3 built):** the sweep and rebuild scripts (section 8, S41). Owner, 2026-12-14: the trim is folded into the sweep, and `trim-old-submission-attachments.mjs` is deleted, since the conversion left no inline file to trim.
>
> - **`scripts/sweep-submission-files.mjs`**, monthly, dry run unless `--live`:
>   1. files past `filesDeleteAt` in every school, with the E2 query and no cap;
>   2. superseded uploads and pending ones past 24 hours (a collection-group query on `uploads.status`, a new single-field index), freeing the assignment's gate when it names one;
>   3. records past their 182-day `deleteAt` (S41), found through the existing `attempts.deleteAt` index: a submission past it goes whole (uploads and their bytes first, then the submission with its attempts and gate, and its tombstone); a submission handed in again later loses only its old attempts;
>   4. students' hourly gates (`submissionUploadGates`) unused for 182 days.
> - **`scripts/rebuild-submission-file-usage.mjs`**, when a meter looks wrong: each counter against the sum of its upload records; `--live` sets those that are off, in a transaction that stops if any counter moved while counting.
> - **Shared:** `scripts/submissionUploadAdmin.mjs` (`removeUpload`), also used by `prune-orphan-submissions.mjs`. It deletes an upload record only if it still exists, so an upload another clean-up removed first never comes off the counters twice (pre-PR review).
> - **Guards and tests (pre-PR review, 2026-12-14):** the collection-group queries keep only documents directly under a submission, so an exam's `attempts` is never touched. The steps live in `sweepSubmissionFilesRun.mjs` and `rebuildSubmissionUsageRun.mjs`, which `rules-tests/submissionSweep.rules.test.ts` runs live against the emulator.
> - **Never touched:** grades in `results`. Firestore TTL stays off: it would leave uploads, chunks and counted bytes behind.

> **Status (2026-12-14, PR E2 merged, #194, v2.101.0):** the space meters, Free space now and the pause switch (section 15).
>
> - **Admin meter:** a **Submission space** card on the institution_admin Home: used of 75 MB (decimal, as the budgets), a warning from 80%, and "over by" past it (S11, S31). One cached read of the school's counter.
> - **Free space now (owner, 2026-12-14: at most 50 submissions per click):** one collection-group query for the school's submissions with `filesRemoved == false` and `filesDeleteAt <= now` (the 4.7 index, `limit(51)`), then E1's `removeDueFiles` per assignment. It says how many were removed and whether more remain. A due submission with no `uploadId` is marked `filesRemoved`, one write each, so it stops taking a slot in the query (pre-PR review, 2026-12-14).
> - **super_admin (owner, 2026-12-14):** a card on the super_admin Home with the global meter (300 MB) and the pause switch, which asks before pausing; and a **Submission space** column in the Institutions table, one cached counter read per school shown.
> - **Rules and index:** `match /{path=**}/submissions/{studentId}` lets admins of the school, and the super_admin, read through a collection-group query that filters on `institutionId`; senior teachers are left out (4.7). The index is `institutionId`, `filesRemoved`, `filesDeleteAt`.
> - **Code:** `submissionUpload/spaceUsage.ts`, `hooks/useSubmissionSpace.ts`, `components/submissionSpace/`.

> **Status (2026-12-14, PR E1 merged, #192, v2.100.0):** PR E is split into E1 (this), E2, E3 and E4 (owner, 2026-12-13; section 15).
>
> - **Removal date (S9, S12, S13a):** grading writes `filesDeleteAt` as 14 days after the server's time, or the term's end when that comes first (`submissionUpload/fileRemoval.ts`); a re-grade starts the 14 days again. The time is the device's clock corrected by the Realtime Database offset, less the 5-second margin, and the rules accept 14 days less up to 2 minutes. If the rules refuse it (a device clock far out with no offset), the grade is saved again without the date, which then stays as it was: never past the term's end. A Return puts the date back to the term's end. Neither moves the date of files already removed.
> - **Clean-up when the page opens (section 8), due files only (owner, 2026-12-13):** when the assignment's teacher, a senior teacher or an admin opens an assignment, each submission past `filesDeleteAt` loses its chunks, then its upload record, with its bytes off both counters and `filesRemoved: true`, in one batch (`useDueFileRemoval`, `removeDueFiles` in `uploadCleanup.ts`). It works from the submissions the page already listens to, so it reads nothing more. Superseded uploads and unfinished ones past 24 hours are left to the student's own tidy-up after each upload and to the sweep script (E3), since finding them would cost a read of every submission's uploads on each page open.
> - **What people see:** under the files, "Files kept until {date}." Once the date has passed, "Files were removed on {date} to save space.", the names and sizes stay, and Download and Download all go, even before the clean-up has run.
> - **Device cache:** a copy never outlives `filesDeleteAt` (S33).
> - **Rules:** a teacher's update may change `filesDeleteAt` as above, or set only `filesRemoved` once the date has passed. The assignment's teacher, or a senior teacher who may act on it, may delete an upload and its chunks once its submission's date has passed and it holds the current files (`staffMayRemoveDueFiles`, two more calls). The comment that named the deleted conversion script now describes the rule.
> - **Resubmission after removal (pre-PR review, 2026-12-14):** once the files are removed, a Return and resubmission commits with no previous upload to mark superseded, since it is gone; naming it would fail the commit batch.
> - **Inline files:** the code that read files handed in before v2.96.0 is removed; the conversion left none (2026-12-13).
> - **Work graded before E1:** a one-off script brought its date forward to 14 days after its grade, never past the term's end (owner, 2026-12-13). It ran on 2026-12-14 after E1's rules and build were live (dry run first): 1 submission changed, and a second dry run found none. The script was then deleted.

> **Status (2026-12-13, PR D2 built, v2.99.0):** the rest of PR D.
>
> - **Encrypted device cache (S33, section 5.2):** `submissionUpload/submissionFileCache.ts` keeps each downloaded file in the `sms_submission_files` IndexedDB database, sealed with the person's `deviceKeys/outbox` key (fetched or created on first use, for any role), with the account, upload and file stored as one-way tags, and the sealed bytes as a Blob so listing entries never reads the files. 50 MB shared, least recently used first, 14 days; expired copies of every account are also dropped at each sign-in (AuthContext), reading only their dates. Every download goes through it, students' included. It is left out of the sign-out purge on purpose, and `sessionPurge.test.ts` pins that.
> - **Memory fallback:** a module-level map for the open page, not TanStack Query, so files never reach the query cache that is persisted to sessionStorage (owner-approved plan, 2026-12-13). The reload after sign-out clears it.
> - **Download all** for teachers and admins (Grade dialog) and parents, through `useRecordFilesDownloadAll` with two new options: `gate` (submissions pass none: they are not RTDB downloads) and `store` (an in-memory ledger plus the encrypted cache, so nothing about a minor's files goes into `noteFileStore`). Phones and tablets follow `VITE_SEQUENTIAL_DOWNLOADS`, like lesson notes (owner, 2026-12-13). The zip is named "{student} - {assignment}".
> - **Removal date:** the cache accepts `filesDeleteAt` for PR E; until then a copy lasts 14 days.
> - **Docs:** the Privacy Notice and the compliance storage table describe the cache (owner: in D2, 2026-12-13).

> **Status (2026-12-13, PR D1 built, v2.98.0):** PR D is split into D1 (this) and D2 (owner, 2026-12-13; section 15).
>
> - **Several files (S7):** Choose files (several at once), Take photo and the drop zone add to a list; each row shows the name, the size and Remove, and one Submit sends the whole list (owner, 2026-12-13). Up to 12 files, 5 MB each and 15 MB in total; the pipeline and rules already took 12 files from C1, so D1 changes no rules. A resubmission still replaces every file.
> - **Photo compression (S5, section 5.1):** done in the browser when a photo is added, so the row shows "compressed from …" before Submit. **`compressedFrom` is not stored** (owner, 2026-12-13): it is shown only in the list, so the rules and the data model are unchanged. HEIC photos are refused with the section 11.8 message, both when added and when sent.
> - **Take photo** shows only on touch devices, the drop zone only with a mouse or trackpad (section 11.1). The submit bar sticks to the bottom of narrow screens. The upload controls are their own chunk in `list/assignments/[id]/upload/`, loaded for students only.
> - **Student downloads:** a student can download their own files, one read per chunk, on click only. There is no device cache yet.
> - **Pre-PR review (2026-12-13):** photos are made smaller one at a time on a queue, so a phone never decodes several 12-megapixel photos at once, and a photo removed before its turn is skipped. Retry shows only while the list still holds the files that failed; once the student changes the list, Submit sends the new one. Rows fade and grow in and out and the tick draws itself (section 11.4), all at once under reduced motion. After Remove, focus moves to a neighbouring file or to Choose files (section 11.3). The motion first needed Tailwind's `!` because of a global rule in `src/index.css`; SMS-101 fixed that rule and removed the marks (ISSUES_AND_GAPS item 93). The user guide says that photos which are not made smaller keep their metadata (section 12).
> - **Left for D2:** the encrypted device cache with its memory fallback (S33), its `sessionPurge` exception, and Download all for teachers and parents (which needs `useRecordFilesDownloadAll` reworked so minors' files never go into the unencrypted `noteFileStore`).

> **Status (2026-12-12, PR C2 built, v2.97.0):**
>
> - **Inline write removed (rules):** a submission or attempt can no longer be created with the old inline fields; a resubmission may only delete them. Web tabs from before v2.96.0, and the mobile app until it builds the chunked flow, can no longer submit.
> - **Deletion paths (section 8):** deleting an assignment removes each student's uploads, chunks and upload gate, with the bytes off both counters (`src/lib/submissionUpload/uploadCleanup.ts`; the rules let an admin delete the gate). The class's students without a submission are checked too, for a first upload never finished; the orphan prune catches the rest. Deleting an institution takes its bytes off the all-schools counter. The orphan prune finds uploads under submission documents already gone and removes them with their bytes. ISSUES_AND_GAPS item 92 is resolved.
> - **Conversion (S32), changed by the owner (2026-12-12):** `scripts/convert-legacy-submission-files.mjs` converts *every* submission's latest inline file, whatever its age, instead of only those within retention; `filesDeleteAt` is set as S9 says, so PR E removes old files on the same schedule as new ones. Attempts lose `fileDataUrl` and keep their name, type and size. The upload is `legacy-{attempt}`, so a stopped run can be started again; a submission that changes while the script runs (a resubmission) is left as it is. Dry run by default, with each school's counter after conversion against 75 MB, and `--limit` to split it over days. It ran live on 2026-12-13, after v2.97.0 went out: 3 submissions converted, all in the QA school, and a second dry run found none left. The script was then deleted from the repository, as one-time scripts are.
> - **Kept until E:** the app still reads and downloads inline files. Since the conversion ran on 2026-12-13 no inline documents are left, so PR E can remove that code.

> **Status (2026-12-12, PR C1 built, v2.96.0):** PR C is split into C1 (this) and C2 (owner, 2026-12-12; section 15).
>
> - **Upload:** one file up to 5 MB goes into Firestore chunks through the two-phase flow (section 5) in `src/lib/submissionUpload/`, with a progress bar, Cancel at any point before the commit (the reserve included), three tries per chunk, a 30-second limit on the reads before the reserve, and Retry. A download gives up after 2 minutes (`BLOB_DOWNLOAD_TIMEOUT_MS`), so offline the button comes back with an error. A cancelled or failed upload is removed in the background; the next upload waits for that removal. The previous upload is removed after the commit. The rules still accept the old inline write until old web tabs are gone; C2 removes it.
> - **Gates, counters and the pause switch (S11, S31, S34, S35, S39):** every new submission reserves its bytes on both counters in the same batch as its upload record. Large work is refused at 75,000,000 bytes per school, 300,000,000 in total, or when `appConfig/submissionFiles.largePaused` is true. A missing `appConfig` document means not paused.
> - **Reading:** teachers, senior teachers who may act, admins and linked parents download either shape; chunks are read on click only. The spectator reads no chunks (S26).
> - **Changed from sections 4.2–4.4, to fit the rules' 1,000-expression limit per batch** (a 12-file reserve and commit failed with checks per list entry):
>   - the submission and attempt keep three parallel lists, `fileNames`, `fileTypes` and `fileSizes`, instead of `files: [{…}]`; the rules check each list whole (`join()` and a regular expression, `hasOnly`, list equality);
>   - the upload record keeps `fileSizes` only; chunk counts are worked out from the sizes, and the chunk rule checks each chunk's length against its file's size;
>   - there is no stored `expiresAt`: the rules use `createdAt + 24 h`;
>   - a chunk may be rewritten while its upload is pending, so a retry after a lost reply works;
>   - the attempt is checked as a copy of its submission (`getAfter`), not field by field;
>   - the hourly gate (S39) counts forward only and records `lastStartAt`; a reset needs an hour plus the margin.
> - **Gap until C2:** deleting an assignment in the app removes its submissions and attempts but not their uploads and chunks, and leaves their bytes on both counters (seen in the e2e run, 2026-12-12; ISSUES_AND_GAPS item 92).
- **Not in C1:** the deletion paths (section 8), the conversion (S32) and removing the inline write path are C2. `filesDeleteAt` is written as `termEndAt`; its change on grading is E.

> **Status (2026-12-11, PR B2 built, v2.95.0):**
>
> - **Closing date (S23, S29, S37):** the form has an optional "Submissions close on" date, from the due day to the term's end, stored as `submissionsCloseOn`; blank means the S29 default, which the form names. A later date than the default shows the S37 warning.
> - **Cutoff (S14):** the page and `submissions.ts` refuse work after `submissionsCloseAt`, and the rules check `request.time <= submissionsCloseAt` on the submission and the attempt.
> - **Graded lock and Return (S19, S27, S36, S40):** a student can't update a graded submission. **Return for resubmission** in the grade dialog removes the grade fields, sets `returned`, `returnedAt` and `returnedBy`, and deletes the `results` document in the same batch (`returnSubmission.ts`). It is refused at attempt 20 and after closing. `filesDeleteAt` is left for PR E.
> - **Strict date rules:** see ISSUES_AND_GAPS item 91. Deviation from the status note below: `termEndAt` is checked against the term on every date change by a teacher, but not on an admin's update, so the term edit keeps its order (owner, 2026-12-11). Since SESSION_CHANGES_SPEC.md PR SC-D1, `termEndAt` may instead be the end of the class's subject end doc, when that subject's sessions run past a custom time block's end (SC7); a submission's `filesDeleteAt` follows it as before.
> - **Term edits (S24):** a teacher's closing date after the new end moves to it and is listed in the notice; a blank one follows the term.
> - **Rule calls:** a Return's result delete makes four (the assignment, the user, and `get` and `getAfter` on the submission).

> **Status (2026-12-11, later): PR A merged (v2.93.1); PR B1 built.**
>
> - **Due moment and due time:** an assignment is due at 23:59:59 Jamaica time on its due day, or at an optional due time picked in 15-minute steps.
> - **Term dates:** they are checked in both forms and in the rules (S13).
> - **The assignment form:** it hides ended terms and keeps the due date inside the term (S20).
> - **Stored with each assignment:** `termEndAt`, and the S29 default `submissionsCloseAt`, which has no UI or enforcement until B2.
> - **Term edits:** they list the assignments the new dates affect and move or recompute them on confirm (S24, S25).
> - **Backfill:** `scripts/backfill-assignment-due-times.mjs` covered S22. It ran on 2026-12-11 (214 assignments updated) and was then deleted in v2.94.1; it can be restored from commit `b8f6d8b1`.
> - **The rules are lenient until B2.** A write without the new fields is accepted. When the fields are present, they are checked.
> - **Deviation from section 4.1:** the check that `termEndAt` equals the term's end (one `get`) runs only on create or when the term changes. A term edit writes its assignments before the term, so a check on every update would refuse them.
> - **Deviation from section 9:** the term-edit confirmation is an inline notice under the form (`TermEditNotice`), and the Save button becomes **Confirm and save**, not a `DialogShell` dialog.
> - **Term-edit writes:** an assignment is rewritten only when its due date moves, or when the term's end date changes.
> - **Left for B2:** the rules don't yet compare `termEndAt` with the term on an update that keeps the term, nor `dueDateTimestamp` with `dueDate` and `dueTime`. B2 must make these strict before it enforces closing, and must extend the term-edit plan to teacher-set closing dates (S24).
>
> **Status (2026-12-11): PR A built** (limits module, the submission rule checks, the attempt cap, S30 and S38), with the five section-13 rows marked A. `uploadLimitLabel` uses `formatLimit` (whole units, "500KB"), so the forms' wording is unchanged; `formatBytes` is the old `formatFileSize`. The pre-PR review added a check that each attempt matches its submission's attempt number (`getAfter`, one call). B1 to F are not built yet.
> **Status (2026-12-09): spec only, nothing built.** The owner made decisions S1–S41 (section 2) on 2026-12-09. Only the Firestore storage reading is still open (section 16). Seven code pull requests follow (section 15).
> **Base:** written against app v2.87.0 (SMS-083). None of the twelve most recent merges (SMS-072 to SMS-083) touched assignments, submissions or file storage.
> **Review 2026-12-09:**
>
> - added S29–S35: the default closing date moves to 3 days before term end; a 2-minute window for `submittedAt`; counters count every submission; existing files are converted to chunks; an encrypted device cache; an upload rate limit; who may read the counters;
> - fixed the commit order (old files are now deleted only after the new upload is committed, with an upload status of `superseded`), the chunk count, the rule-call limit, the counter read rule, `termEndAt` replacing a date string, and the decisions table;
> - added Return's effect on results, the deletion paths, the due-date display audit, the safe-file-name rule, the old-build rollout, and the browser facts on HEIC and photo orientation.
>
> **Review 2 (2026-12-09):**
>
> - the owner confirmed S25 and settled S29 (never before the due day); added S36 (a teacher's Return deletes the result), S37 (a later closing date is allowed with a warning) and S38 (submissions checked for class and published status);
> - corrected the device key (made today for staff only, so the cache fetches it when first needed), the server clock (needs single-session), the sign-out purge, the Download all gate, the term-edit batches and the reminder's cache window;
> - fixed the closing check (`request.time`, not `submittedAt`), S24 against S29, `filesRemoved` always written, an abandoned upload blocking the next, and a meter that can pass 100%.
>
> **Review 3 (2026-12-09):**
>
> - added S39 (the upload rate limit covers all of a student's assignments), S40 (no Return once the assignment has closed) and S41 (the sweep script deletes whole records past `deleteAt`, which nothing does today);
> - fixed the `filesDeleteAt` rule, which could never match because `gradedAt` is the server's time; added the open-work checks to uploads and chunks, the class check's rule call, a `<select>` for the due time, and the new top-level rule paths.
>
> **Scope of this document:** how large a student's submitted work may be, where the files are kept on the Spark (free) plan, when they are removed, when submissions open and close, how term and due dates are checked, the Firebase cost, the rules, each role's view, the accessibility contract and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

> **Group submissions** ([GROUP_WORK_SPEC.md](GROUP_WORK_SPEC.md), since Group Work W2a; live for every school since W3b2): a group hands in once, under `groupSubmissions/{groupId}`, with the same files, limits, space counters, closing date, attempts and retention as one student's submission here.

## 1. Context

A student can hand in **one file of at most 500 KB** today. That is too small for the work students actually send:

- phone photos of handwritten pages, which are often 2–5 MB each, and several pages per piece of work;
- scanned PDFs;
- slide decks with pictures.

Teachers already have 5 MB per file (see [LARGE_ATTACHMENTS_RTDB_SPEC.md](LARGE_ATTACHMENTS_RTDB_SPEC.md)). That spec's owner decision 4 kept submissions at 500 KB. **This spec replaces that decision.**

The project must stay on the **Spark plan**:

- Since 3 February 2026, Cloud Storage for Firebase needs the Blaze plan, even for its default bucket. A Spark project has no Storage access at all, so Storage is ruled out.
- The Realtime Database (RTDB) has no per-role read rules in this app (since v2.118.0 it checks only school membership; ISSUES_AND_GAPS item 46). Students' work belongs to minors, so it must not go there.
- That leaves **Cloud Firestore**, whose 1 MiB document limit is why submissions are capped today.

While planning, five more gaps turned up. All five are fixed in this feature (S13, S14, S20, S30, S38):

- A term can be saved with no end date, or with an end date before its start.
- A teacher can set a due date outside the assignment's term, and a student can submit at any time, even long after the term has ended.
- A student can backdate a submission so that it is not marked late.
- Due dates are stored as midnight UTC, so work handed in on the due day itself counts as late in Jamaica.
- The rules don't check that a student is in the assignment's class or that the assignment is published, so any student in the school can submit to any assignment, drafts included.

### 1.1 What the app does today

| Piece            | File                                                                                                                           | What it does                                                                                                                                                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size check       | `src/lib/documentUpload.ts` (`processDocumentUpload`, `MAX_SOURCE_FILE_BYTES = 500 * 1024`)                                    | Checks the size, checks the file type by its first bytes (PDF, DOCX, PPTX, JPEG, PNG, WEBP), and turns the file into a base64 data URL of at most 700,000 characters.                                                                                                                                                                                          |
| Submit           | `src/lib/submissions.ts:23-136`                                                                                                | One batch writes `submissions/{studentId}`, `submissions/{studentId}/attempts/{n}` and `submissionTombstones/{studentId}`. **The file is stored twice**: in the submission and in the attempt. `submittedAt` is the device's clock (`Timestamp.now()`), on purpose: the rules recompute `deleteAt` and `status` from it exactly.                               |
| Student form     | `list/assignments/[id]/StudentSubmissionSection.tsx`                                                                           | A hidden file input. Only `files[0]` is used (`index.tsx:93`). It shows "Submitting…" while it works, with no progress, no Cancel and no retry. The student cannot download their own file.                                                                                                                                                                    |
| Teacher roster   | `src/hooks/useAssignmentParticipants.ts:54-70`                                                                                 | Listens to **every** submission document, **file included**: up to about 700 KB × the class size each time the page opens. Firestore cannot load part of a document, so only moving the file out of the document fixes this.                                                                                                                                   |
| Grade dialog     | `list/assignments/[id]/GradeDialog.tsx:101-114`                                                                                | A plain `<a href={fileDataUrl} download>` link. Grading (`src/lib/grading.ts`) also writes a `results` document and sets the tombstone's `wasGraded`.                                                                                                                                                                                                          |
| Parent view      | `list/assignments/[id]/ParentSubmissionSection.tsx:30-36`                                                                      | The same kind of link.                                                                                                                                                                                                                                                                                                                                         |
| Retention        | `src/lib/submissionRetention.ts` and `firestore.rules` `expectedDeleteAt`                                                      | The whole record is deleted 182 days after the due date or the submission, whichever is later. Firestore TTL was **never enabled** (owner's choice).                                                                                                                                                                                                           |
| Clean-up scripts | `scripts/trim-old-submission-attachments.mjs`, `scripts/prune-orphan-submissions.mjs`                                          | Run by hand. The first removes file data from old attempts; the second removes submissions left under deleted assignments.                                                                                                                                                                                                                                     |
| Rules            | `firestore.rules` 2443–2515                                                                                                    | Check the allowed keys, `isValidAttachmentDataUrl`, `deleteAt` and `status`. They **do not** check `fileSize`, `fileName`, that `mimeType` matches the file, the number of attempts, how close `submittedAt` is to the server's time, the term, any closing time, or even that the student is in the assignment's class and the assignment is published (S38). |
| Terms            | `TermForm.tsx`, the year wizard, `saveTermEdits` in `academicCalendarSave.ts:409-412`, `firestore.rules` 900–907 and 1621–1630 | Dates are `'YYYY-MM-DD'` strings. Only the wizard checks that the end is after the start. The term edit on the Academic Calendar page checks nothing and can save `''`. The rules check no term fields.                                                                                                                                                        |
| Due dates        | `src/lib/assignmentFormLogic.ts:263`                                                                                           | `Timestamp.fromDate(new Date('YYYY-MM-DD'))` is midnight UTC, which is 7 pm the evening before in Jamaica. The term picker lists finished terms, and the due date may fall outside the term.                                                                                                                                                                   |
| Firestore cache  | `src/lib/firebase.ts:92-108`                                                                                                   | Memory only (`memoryLocalCache`), pinned by `clientCacheHardening.test.ts`. Nothing is written to IndexedDB by Firestore.                                                                                                                                                                                                                                      |
| Device files     | `src/lib/noteFileStore.ts`                                                                                                     | Lesson-note and lesson-plan files kept in IndexedDB (50 MB, **not encrypted**), deleted at sign-out by `src/lib/sessionPurge.ts`, and wiped whole when a different account signs in (`setNoteFileOwner`).                                                                                                                                                      |
| Offline key      | `src/lib/offline/sessionKey.ts`, `offlineCrypto.ts`                                                                            | One random key per person in `users/{uid}/deviceKeys/outbox`, kept for the tab. Today it is made and read at sign-in only for regular teachers, senior teachers and institution admins (`offline/offlineStart.ts`). It encrypts offline registers.                                                                                                             |
| Server clock     | `src/lib/examClock.ts`                                                                                                         | Exams correct the device clock with the RTDB `.info/serverTimeOffset`, over the session-lock connection. Every role holds that connection when single-session is on (production); otherwise exams trust the device clock with a 60-second margin.                                                                                                              |

_(2026-12-12: the table describes the code before PR C1. Since v2.96.0 the Submit row is `src/lib/submissionUpload/`; `src/lib/submissions.ts` is deleted.)_

## 2. Decisions

Owner decisions, 2026-12-09.

### 2.1 Size and storage

| #   | Decision                                                                                                                                                                                                    | Why                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| S1  | Up to **5 MB per file**                                                                                                                                                                                     | The same as teachers' files. Covers most phone photos, scans and slide decks.                                            |
| S2  | Files are stored as **Firestore chunks** under the submission, not in RTDB or Cloud Storage                                                                                                                 | Storage needs Blaze. RTDB cannot limit reads by role. Firestore rules already guard submissions per role.                |
| S3  | **Only the latest attempt keeps its files.** Older attempts keep name, size and type only, and their files are deleted when the student resubmits                                                           | Today every attempt copies the whole file. Keeping one copy is the biggest space saving.                                 |
| S7  | **Up to 12 files, 15 MB in total** per submission                                                                                                                                                           | The same limits as lesson notes and lesson plans; several photos of handwritten pages fit.                               |
| S10 | Chunks hold **raw bytes** (Firestore `Bytes`), about 900 KiB each, not base64 text                                                                                                                          | About 25% less space and download than base64.                                                                           |
| S32 | **Existing files are converted to chunks** by a one-off script. Only each submission's latest file, and only while still within retention (S9, S18). Older files and every attempt copy are removed instead | Takes the files out of the submission documents, which makes the roster light, and brings old work under the same rules. |

### 2.2 Uploading

| #   | Decision                                                                                                                                                                                                             | Why                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| S4  | A progress bar, **Cancel** and automatic **retry**                                                                                                                                                                   | A 15 MB upload over mobile data takes a while; teachers' files already have these.                             |
| S5  | Large **photos are compressed in the browser** before the size check                                                                                                                                                 | Most phone photos then fit easily and use far less space. Re-encoding also removes location data (section 12). |
| S34 | **Upload rate limit:** one unfinished upload per student per assignment, and at most **10 upload starts an hour across all of a student's assignments** (S39). Kept in small gate documents and checked by the rules | Stops anyone from using up the project's shared 20,000 writes a day by starting and cancelling uploads.        |

### 2.3 Space budget

| #   | Decision                                                                                                                                                           | Why                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| S6  | A **per-school space budget** and a **pause switch**                                                                                                               | Firestore's 1 GiB is shared by the whole app. When it fills, every save in every feature fails.      |
| S8  | Budget for submission files: **75 MB per school, 300 MB in total**. These figures are provisional until the owner reads the current Firestore storage (section 16) | Leaves about 700 MB for everything else.                                                             |
| S31 | **The counters count every submission's bytes**, small ones included                                                                                               | The meter then shows the real space used. Small submissions are no longer an unseen, unbounded cost. |
| S11 | Once a budget is reached, a submission of **500 KB or less in total** still goes through. Larger ones are refused with a clear message                             | Students are never blocked from handing in small work, just as they can today.                       |
| S16 | **Students don't see the space meter**, only the message when the space is full                                                                                    | The meter is an admin concern.                                                                       |
| S35 | Every signed-in member of a school can **read** its counter, and every signed-in user can read the global counter. They hold byte counts only                      | The page can warn before an upload starts. The meter itself still shows to admins only.              |

### 2.4 Retention and the device cache

| #    | Decision                                                                                                                                                                                                                                                                                                                                                                     | Why                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| S9   | Files are removed **14 days after grading or at term end, whichever comes first**. The record (grade, file names, sizes) stays until its existing 182-day `deleteAt`, when the sweep script deletes it (S41)                                                                                                                                                                 | Keeps space turning over. The grade and the history are kept.                                                                 |
| S12  | A **re-grade restarts** the 14-day clock                                                                                                                                                                                                                                                                                                                                     | The student and parent get a full 14 days to see the new grade alongside the work.                                            |
| S18  | **Ungraded files are also removed at term end**                                                                                                                                                                                                                                                                                                                              | Term end is a firm limit. Teachers must grade before the term ends; S28 reminds them and S29 leaves them time.                |
| S15  | **No Firestore TTL.** Files are removed when the page is opened and by scripts                                                                                                                                                                                                                                                                                               | The owner's earlier decision stands. TTL would also not update the space counters.                                            |
| S13a | If a term somehow still has no end date, the files are removed 14 days after grading only                                                                                                                                                                                                                                                                                    | A defensive fallback. After S13, a term should always have one.                                                               |
| S33  | **Downloaded files are kept on the device, encrypted** (section 5.2): 50 MB of their own, at most 14 days and never past the file's removal date. They **survive sign-out**, but only the same account can read them again; each account's copies stay and share the 50 MB. When the device store can't be used, a memory cache serves the open session and goes at sign-out | Opening the same work again, while grading or at home, costs no Firebase reads, and minors' work is never kept in plain form. |

### 2.5 Dates, closing time and resubmission

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Why                                                                                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| S13 | A term **must always have a valid start and end date**. Both are `'YYYY-MM-DD'`, and the end is after the start. One shared check is used by TermForm, the year wizard and the Academic Calendar term edit, and the Firestore rules enforce the same                                                                                                                                                                                                                                | Every date rule below depends on the term's end.                                                                                                |
| S14 | **No submission after the assignment has closed** (S23, S29). This is enforced in the page, in `submissions.ts` and in the rules                                                                                                                                                                                                                                                                                                                                                    | Work after the term is over cannot be marked or kept.                                                                                           |
| S19 | **Resubmission is blocked once the work is graded.** The teacher has **Return for resubmission** in the grade dialog. It clears the grade and lets the student resubmit until the closing time                                                                                                                                                                                                                                                                                      | A grade stays tied to the work it was given for.                                                                                                |
| S20 | The gaps found are fixed in this feature: term dates (S13); the due date must fall inside the term, and the term picker hides finished terms; the submission time is checked against the server's (S30); and the due day is counted in Jamaica time (UTC-5)                                                                                                                                                                                                                         | Found while planning; each one undermines the closing and removal rules.                                                                        |
| S21 | **Due moment:** 23:59:59 UTC-5 on the due day by default. The teacher may pick a time instead, in 15-minute steps, shown as Jamaica time                                                                                                                                                                                                                                                                                                                                            | Work handed in on the due day counts as on time.                                                                                                |
| S22 | A **backfill script** (dry run first) moves each existing due date from midnight UTC on day D to 23:59:59 UTC-5 on day D. `late` statuses already recorded stay as they are                                                                                                                                                                                                                                                                                                         | Old assignments follow the same rule as new ones.                                                                                               |
| S23 | An optional teacher **"Submissions close on"** date. Limits: due date ≤ closing date ≤ term end. It closes at 23:59:59 UTC-5 and has no time field. The teacher may change it later within those limits                                                                                                                                                                                                                                                                             | Teachers can stop late work earlier than the default.                                                                                           |
| S29 | When the closing date is left blank, it is **3 days before term end**, but never earlier than the due day itself (owner, 2026-12-09). A teacher may still pick a later date (S37)                                                                                                                                                                                                                                                                                                   | Work handed in on the last day would otherwise lose its files at term end before anyone could grade it.                                         |
| S24 | **Moving a term's end date earlier:** first the save is refused, with a list of the assignments whose due or closing date would fall outside the term. If the admin confirms: a due date past the new end moves to it (a due time earlier that day is kept); a closing date the teacher set moves to the new end if it is later; a blank closing date is worked out again by S29. **Moving the start date later:** the same warning. On confirm, those assignments keep their dates | An admin sees what a term change breaks before it happens.                                                                                      |
| S25 | **Extending a term** moves the stored closing date of the assignments whose closing date was left blank, to the new default (S29). Closing dates a teacher set stay as they are                                                                                                                                                                                                                                                                                                     | A blank closing date means "the default", so it follows the term. Confirmed by the owner, 2026-12-09.                                           |
| S26 | **The spectator cannot download submission files.** They see names, sizes, statuses and grades only. The chunk rules refuse the spectator, and the page shows no download links to them                                                                                                                                                                                                                                                                                             | The same rule as for rubrics (no spectator downloads).                                                                                          |
| S27 | **Return for resubmission does not raise the cap of 20 attempts.** A student on attempt 20 cannot be returned: the button is disabled, with the reason shown beside it                                                                                                                                                                                                                                                                                                              | 20 is far above normal use, and the cap limits storage churn.                                                                                   |
| S28 | **Teachers get a reminder about ungraded work before term end** (section 8.1). It starts 14 days before term end and becomes a warning from 3 days before. It shows on the Home page, on the Assignments list and on the assignment page. The assignment's teacher sees their own work; senior teachers and admins see a summary for the work they oversee. **It cannot be dismissed**                                                                                              | With S18, ungraded files are removed at term end, so teachers need warning in time.                                                             |
| S30 | The rules accept `submittedAt` only **within 2 minutes before the server's time** (`request.time − 2 min ≤ submittedAt ≤ request.time`). The app corrects the device clock with the RTDB server-time offset, as exams do (`examClock.ts`). `deleteAt` and `status` are still worked out from `submittedAt`, with today's exact checks                                                                                                                                               | Backdating is limited to 2 minutes, and the exact `deleteAt` and `status` checks keep working.                                                  |
| S36 | **Return deletes the `results` document** that grading wrote. The rules let the assignment's teacher, or a senior teacher who may act on it, delete a result whose `assignmentId` is that assignment, only in the batch that returns the submission. Today a teacher may delete only results with `source == 'gradebook'`                                                                                                                                                           | The old grade must not stay in the gradebook or on report cards.                                                                                |
| S37 | A teacher may set a **closing date later than the S29 default**, up to term end. The form then warns: "Work handed in after {date} may be removed at term end before you can grade it."                                                                                                                                                                                                                                                                                             | The teacher decides; the warning makes the risk plain.                                                                                          |
| S38 | **Submissions are checked for class and published status.** The rules require the student to be in the assignment's class and the assignment to be `published`, the same test the read rule uses (`assignmentReadable`). Fixed in PR A                                                                                                                                                                                                                                              | Today any student in the school can submit to any assignment, drafts included.                                                                  |
| S39 | **The rate limit covers all of a student's assignments.** A per-student document, `institutions/{institutionId}/submissionUploadGates/{studentUid}`, counts upload starts (at most 10 an hour). The per-assignment gate keeps only the one pending upload                                                                                                                                                                                                                           | A per-assignment count would let a student start 10 uploads an hour on every assignment at once.                                                |
| S40 | **Return is disabled once the assignment has closed**, with the reason beside it. The rules refuse a Return when `request.time > submissionsCloseAt`                                                                                                                                                                                                                                                                                                                                | The student could no longer resubmit, so a Return would only erase the grade.                                                                   |
| S41 | **The sweep script also deletes whole records past their 182-day `deleteAt`**: submissions, attempts, tombstones, uploads, chunks and gates, releasing any counter bytes. Dry run by default; PR E                                                                                                                                                                                                                                                                                  | Nothing deletes them today (TTL is off, and the trim script only strips old file data), so the Privacy Notice's 182-day wording would be false. |

Since SMS-157 (session changes follow-ups), S20's term picker also offers an ended time block's term while the chosen subject's sessions for the class run past its end (SESSION_CHANGES_SPEC.md SC7).

### 2.6 Out of scope

| #   | Decision                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| S17 | **The Flutter mobile app is deferred.** Section 14 lists what it will need.                                                                  |
| —   | Viewing files inside the app (a Document Viewer) is a separate future item. This spec only makes sure such a viewer stays safe (section 12). |

## 3. Who does what

| Role                           | What they can do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Student                        | Picks up to 12 files, or uses **Take photo** on a phone. Sees each file with its size, a "compressed from X" note and a Remove button. Follows progress, can Cancel, and can retry a failed file. Submits, or resubmits until the work is graded or the assignment closes; a resubmission replaces all files. **Can download their own files** (new). Sees "Files kept until {date}" and "Closes on {date}". Sees a clear message when the school's space is full (S16) or when too many uploads were started (S34). |
| Parent (linked to the student) | Sees the child's files, downloads them one by one or with **Download all**, and sees the removal date. Cannot submit.                                                                                                                                                                                                                                                                                                                                                                                                |
| Teacher (of the assignment)    | The roster shows each student's file count and total size, with **no file data loaded**. The grade dialog lists each file with Download and Download all. **Return for resubmission** (S19). Sets the due time (S21) and the closing date (S23). The removal date shows after grading. When the page opens, it removes files already past their removal date (section 8). Sees the **ungraded-work reminder** for their own assignments (S28).                                                                       |
| Senior teacher                 | The same as a teacher, for the assignments in their department that a regular teacher set (today's `seniorTeacherMayActOnAssignment`). The reminder summary covers those assignments, counted per assignment.                                                                                                                                                                                                                                                                                                        |
| institution_admin              | Everything a teacher can do, for every assignment in the school. Sees a **meter** of the school's submission space (used of 75 MB, with a warning at 80%; small submissions still go through at the ceiling (S11), so it can show "over by {size}") and a **Free space now** button that removes files already past their removal date. Gets the refuse, then confirm, flow when editing term dates (S24). Sees the school-wide **ungraded-work reminder** (S28).                                                    |
| super_admin                    | Everything an institution_admin can do. Sees the **global meter** (used of 300 MB) and the **pause switch** (S6). Runs the conversion, counter-rebuild and sweep scripts.                                                                                                                                                                                                                                                                                                                                            |
| spectator                      | Sees names, sizes, statuses and grades but **cannot download files** (S26). Today the spectator can read submission documents, file included (`canReadAdminData()`). Rules cannot hide one field of a document, so until the conversion (S32) runs, old submissions that still hold `fileDataUrl` stay readable to the spectator; the page shows them no download link. After the conversion, no submission document holds a file.                                                                                   |

## 4. Data model

Every path is under `institutions/{institutionId}/assignments/{assignmentId}`, unless it starts at the top level.

### 4.1 Assignment (changed fields)

| Field                | Type      | Notes                                                                                                                                                                                                                        |
| -------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dueDateTimestamp`   | Timestamp | Now the due moment in UTC-5 (S21). Backfilled for existing assignments (S22).                                                                                                                                                |
| `dueTime`            | string?   | `'HH:MM'` in 15-minute steps, or absent for the 23:59:59 default. Kept so the form can show what the teacher picked.                                                                                                         |
| `submissionsCloseOn` | string?   | `'YYYY-MM-DD'` chosen by the teacher, or absent (S23).                                                                                                                                                                       |
| `submissionsCloseAt` | Timestamp | 23:59:59 UTC-5 on `submissionsCloseOn`; when that is blank, on the later of the due day and the term's end date minus 3 days (S29). Stored so the rules need no term lookup on each submission. Kept in step by S24 and S25. |
| `termEndAt`          | Timestamp | 23:59:59 UTC-5 on the term's `endDate`. The rules use it for `filesDeleteAt` (S9, S18) and the date limits. Kept in step by S24 and S25. A Timestamp, not a date string, because rules compare times.                        |

### 4.2 Submission `submissions/{studentId}` (changed fields)

| Field                                             | Type                | Notes                                                                                                                                                                                                                                                                |
| ------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                                          | string              | Gains a new value, **`returned`** (section 6). `SubmissionDocument.status` in `src/types/assessment.ts` changes with it.                                                                                                                                             |
| `uploadId`                                        | string              | The committed upload holding the current files.                                                                                                                                                                                                                      |
| `files`                                           | array               | `[{ name, mimeType, size, compressedFrom? }]`, metadata only. At most 12 entries. Names are cleaned (section 12).                                                                                                                                                    |
| `totalBytes`                                      | number              | 0 to 15,728,640.                                                                                                                                                                                                                                                     |
| `large`                                           | bool                | `totalBytes > 512000`. Only large submissions are refused at the ceiling (S11); every submission counts (S31).                                                                                                                                                       |
| `filesDeleteAt`                                   | Timestamp           | When the files go: `termEndAt` at submission time; `min(gradedAt + 14 days, termEndAt)` after each grading (S9, S12, S18). `gradedAt` is the server's time, so the client works this out from its corrected clock and the rules allow a 2-minute window (section 9). |
| `filesRemoved`                                    | bool                | `false` on every new submission (the conversion sets it too), `true` once the files are removed. Never left out: a query on a field skips documents that lack it (Free space now, 4.7). The page then shows "Files removed on {date}".                               |
| `returnedAt`, `returnedBy`                        | Timestamp?, string? | Set by Return for resubmission (S19).                                                                                                                                                                                                                                |
| `termId`                                          | string              | A copy of the assignment's `termId`; the rules check that it matches. Used by the reminder's counts (S28, section 8.1).                                                                                                                                              |
| `fileDataUrl`, `fileName`, `mimeType`, `fileSize` | —                   | **Legacy.** No longer written. The conversion (S32) removes them; until then they are read only.                                                                                                                                                                     |

_(As built in C1, 2026-12-12: `files` is three parallel lists, `fileNames`, `fileTypes` and `fileSizes`, so the rules can check them whole. `compressedFrom` is not stored (owner, 2026-12-13): D1 shows it in the file list before Submit only. See the status notes at the top.)_

### 4.3 Attempt `submissions/{studentId}/attempts/{n}`

The attempt keeps `attemptNumber`, `submittedAt`, `assignmentDueDate`, `deleteAt`, `files` (metadata) and `totalBytes`. It holds **no file data** (S3). `attemptNumber` is capped at 20, and a Return never raises the cap (S27).

### 4.4 Upload record, chunks and the upload gate (new)

```
submissions/{studentId}/uploads/{uploadId}
  status:      'pending' | 'committed' | 'superseded'
  files:       [{ name, mimeType, size, chunkCount }]
  totalBytes:  number
  large:       bool
  createdAt:   Timestamp (== request.time)
  expiresAt:   Timestamp (createdAt + 24 h, used only while pending)

submissions/{studentId}/uploads/{uploadId}/chunks/{fileIndex}_{chunkIndex}
  data: Bytes (at most 921,600 bytes = 900 KiB)

submissions/{studentId}/uploadGate/state          (S34, one per assignment)
  pendingUploadId: string | null

institutions/{institutionId}/submissionUploadGates/{studentUid}   (S39, one per student)
  windowStart:     Timestamp
  startsInWindow:  number (at most 10 per hour, all assignments)
```

- `uploadId` is a random Firestore id made in the browser.
- A 5 MB file is 6 chunks. A 15 MB submission (15,728,640 bytes) is at least 18 chunks, and at most 29 when its 12 files each end in a part-filled chunk.
- `superseded` marks the previous upload once a new one is committed, until its chunks are deleted (section 5).
- _As built in C1 (2026-12-12):_ the upload record holds `status`, `fileSizes`, `totalBytes`, `large` and `createdAt`; there is no `files` list and no `expiresAt` (the rules use `createdAt + 24 h`). The hourly gate also holds `lastStartAt`, which the reserve batch sets to `request.time`.

A group's work (GROUP_WORK_SPEC.md, PR W2a) uses the same upload record, chunks and gate under `groupSubmissions/{groupId}`, with `createdBy` on the upload record and one gate per group; see that spec's section 16.1.

### 4.5 Space counters and pause switch (new)

| Path                                                 | Fields                                 | Who writes                                                                                                | Who reads                                   |
| ---------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `institutions/{institutionId}/usage/submissionFiles` | `bytes`, `lastUploadPath`, `updatedAt` | A student's batch (reserve or release), the clean-up on page open, the conversion and the rebuild script. | Every signed-in member of the school (S35). |
| `usage/submissionFiles` (top level)                  | `bytes`, `lastUploadPath`, `updatedAt` | The same writers, in the same batches.                                                                    | Every signed-in user (S35).                 |
| `appConfig/submissionFiles` (top level)              | `largePaused: bool`, `updatedAt`       | super_admin in the app, or the script.                                                                    | Every signed-in user.                       |

- Counters hold **raw byte counts of every submission** (S31). They use decimal megabytes, like the RTDB budgets: 75,000,000 bytes per school and 300,000,000 bytes in total.
- Every change uses `increment()`, so students submitting at the same moment don't overwrite each other's change.
- One batch changes the counters for **one** upload only, because `lastUploadPath` names a single record (section 9).
- A counter can pass its ceiling, because small submissions are still accepted there (S11, S31). The meter shows that plainly.

### 4.6 Index exemption

Add a `fieldOverrides` entry in `firestore.indexes.json` for collection group `chunks`, field `data`, with no indexes. Without it, Firestore indexes the first 1,500 bytes of every chunk, which uses space and slows writes. The rubrics work did the same for its file field.

### 4.7 Collection-group indexes and rules

| Index on collection group `submissions`             | Used by                                                        |
| --------------------------------------------------- | -------------------------------------------------------------- |
| `institutionId`, `termId`, `status` (all ascending) | The admins' school-wide reminder `count()` (S28, section 8.1). |
| `institutionId`, `filesRemoved`, `filesDeleteAt`    | The admins' **Free space now** (section 8).                    |

Collection-group reads need a rule on `/{path=**}/submissions/{studentId}` that admits **admins only**, with the same institution check as the per-path rule. Senior teachers are left out: submissions hold no `departmentId`, so a collection-group rule cannot limit them to their department. They use per-assignment counts instead.

## 5. Upload flow

1. **Prepare in the browser.**
   - Check the count (at most 12) and the type by first bytes, reusing `documentUpload.ts`.
   - Compress photos (section 5.1).
   - Check the size of each file (at most 5 MB) and the total (at most 15 MB), reusing `recordFiles/recordFileLimits.ts`.
   - Read `appConfig`, the two counters (S35) and both gate documents, to warn early that a large submission won't fit or that too many uploads were started. This is a hint only; the rules decide.
   - Refuse with a clear message if the assignment is closed or the work is graded.
   - If the gate names an earlier `pending` upload of this student (a closed tab or lost signal), remove it first with the steps in 6, then start the new one. A student never waits 24 hours for an abandoned upload to expire.
2. **Reserve.** One batch:
   - creates the `pending` upload record;
   - sets `pendingUploadId` on the assignment's gate (S34) and counts the start on the student's gate (S39);
   - adds `totalBytes` to both counters, setting `lastUploadPath` to the upload's path.
3. **Send chunks.** One or two chunks per batch, so each request stays well under Firestore's 10 MiB limit and the progress bar moves steadily.
   - Each batch is retried up to 3 times with a 120-second timeout, reusing the pattern of `MAX_PUT_ATTEMPTS` and `BLOB_UPLOAD_TIMEOUT_MS` from `blobStore.ts` and `blobStoreLogic.ts`.
   - Cancel is checked between batches.
4. **Commit.** One small batch:
   - sets the new upload record to `committed`;
   - writes the submission (pointing at the new upload), the new attempt and the tombstone;
   - clears `pendingUploadId` on the gate document;
   - marks the previous upload, if any, as `superseded`.
5. **Tidy up the previous upload** (only after the commit has succeeded):
   - delete its chunks, a few per batch;
   - then, in one batch, delete its upload record and take its bytes off both counters.
6. **Cancel or failure.** Delete the chunks already sent and the pending record, release the reservation, and clear `pendingUploadId`, all in the same tidy-up order.

The previous files are deleted **only after** the new upload is committed. If anything fails part-way, the student still has their previous submission. A `superseded` upload or an abandoned `pending` one (tab closed, phone lost signal, past `expiresAt`) is finished off when a teacher or admin opens the page, or by the sweep script (section 8).

The submission time comes from the device clock corrected by the RTDB server-time offset (S30), using the RTDB connection the session lock already holds, never a new one (Spark allows 100 simultaneous RTDB connections). Every role holds that connection when single-session is on (`VITE_SINGLE_SESSION_ENABLED` and a database URL, both set in production). Where it is off, or the offset can't be read, the device clock is used. A refusal then shows "Your device clock looks wrong. Check the date and time, then try again."

### 5.1 Photo compression (S5)

- Applies to JPEG, PNG and WEBP photos over 1 MB or over 2,400 px on the long side.
- The photo is resized to at most 2,400 px on the long side and saved as JPEG at quality 0.85. The compressed copy is kept only if it is smaller.
- It uses `createImageBitmap(file, { imageOrientation: 'from-image' })` so photos come out the right way up, and a canvas (`OffscreenCanvas` where supported). Safari has supported this since about version 15.2, but has had bugs rotating photos that carry orientation data. Test it on a real iPhone. If it misbehaves, draw from an `<img>` element instead, which browsers turn the right way by default.
- It reuses the resize approach of `src/lib/imageUpload.ts`, but with its own limits. Profile photos stay at 180 px.
- The code loads with a dynamic `import()`, only when a photo needs it.
- **HEIC photos (iPhone):**
  - Safari on iOS hands HEIC photos to the page as JPEG.
  - Safari on macOS converts only when the `accept` list leaves out HEIC.
  - **Never list `image/heic`**: since Safari 17 that makes Safari convert other photos to HEIC.
  - List `image/jpeg` first in `accept`.
  - Chrome or Firefox on a computer pass a `.heic` file through unchanged; the first-bytes check refuses it with "This photo is in HEIC format. Save it as JPEG and try again."
- PDFs, Word files and PowerPoint files are never changed.

### 5.2 Device cache of downloaded files (S33)

- **Where:** a new IndexedDB database, separate from `noteFileStore.ts`. Each file is stored **encrypted** with the person's own key (`offline/offlineCrypto.ts`). Entries are labelled with the account and the `uploadId`.
- **Key:** the same `users/{uid}/deviceKeys/outbox` key as offline registers (`offline/sessionKey.ts`). Today only staff who take registers have one, so the cache fetches it **when first needed**: on the first download it would keep, and it creates the key then if it is missing. That is one read, plus one write the first time, never a read at every sign-in. The current rule already lets any owner create it, so no rule change is needed. The code and docs say the key now protects both.
- **Size and age:**
  - at most 50 MB in total, shared by every account on the device;
  - the least recently used files are dropped first;
  - nothing older than 14 days, and nothing past the file's `filesDeleteAt`.
- **Sign-out:**
  - the files stay, but without the key they cannot be read;
  - the same account signing in again gets its key back from Firestore and can use them;
  - other accounts' copies stay too, unreadable to anyone else.
  - This is a deliberate exception to `sessionPurge.ts`, which today deletes the `sms_note_files` and `sms_offline` databases at sign-out. The new database is left off that list on purpose, and the file's header says so.
  - Unlike `noteFileStore.ts`, which wipes its whole store when a different account signs in (`setNoteFileOwner`), this cache keeps other accounts' copies.
- **Fallback:**
  - if IndexedDB is missing or full, or the key can't be read, files are kept in memory for the open page (a 50 MB map in the cache module; not TanStack Query, whose cache is persisted to sessionStorage, D2);
  - chunks never change, so they never go stale; they are keyed by `uploadId`;
  - the memory copy goes at sign-out, as it does today.
- **Who:** every role that may download (students, parents, teachers, senior teachers, admins). Never the spectator (S26).
- **Downloads are not counted** by the RTDB `downloadGate.ts` counters, which exist for teachers' RTDB files. `useRecordFilesDownloadAll` takes the gate as an option (`gate`, defaulting to the RTDB limit), and submissions pass none; its ledger and device check are an option too (`store`, defaulting to `noteFileStore`), and submissions pass their own (D2). `DownloadAllPanel` itself needs no change.

## 6. Closing time and resubmission

- **Open:** the assignment is published, the work is not graded, and `request.time <= submissionsCloseAt`.
- **Late:** submitted after `dueDateTimestamp` but before closing. The status is worked out from `submittedAt`, which the rules hold to within 2 minutes of the server's time (S30).
- **Closed:** the page shows "Submissions closed on {date}" and no file picker. The rules refuse any write.
- **Graded:** the page shows the grade and "Resubmission is closed because this work has been graded". The rules refuse a student update while `status == 'graded'`.
- **Return for resubmission:**
  - The teacher's update clears `grade`, `feedback`, `rubricScores`, `rubricTotal`, `rubricMax`, `gradedBy`, `gradedByName` and `gradedAt`. It sets `status` to `returned`, sets `returnedAt` and `returnedBy`, and (from PR E) resets `filesDeleteAt` to `termEndAt`.
  - In the same batch it **deletes the `results` document** that grading wrote (`src/lib/grading.ts`; in gradebook mode the result carries the gradebook column fields), so the old grade doesn't stay in the gradebook or on report cards. The rules allow that delete for the assignment's teacher or senior teacher only in a Return batch (S36).
  - The tombstone's `wasGraded` stays `true`: it records that the work was graded at some point, not that it is graded now.
  - The student can then resubmit until the closing time. The resubmission sets `status` to `submitted` or `late` again.
  - Every place that reads `status` must handle `returned`: the roster, the gradebook link, the student and parent views, the reminder counts and any status filters. Returned work does not count as ungraded in the reminder, because the next step is the student's.
- **Attempt cap (S27):** when `currentAttemptNumber` is 20, the Return button is disabled and shows "This student has used all 20 attempts". The rules refuse a Return in that case too, and a student write above 20 is always refused.

## 7. Terms and due dates

1. **One shared term-date check**, `validateTermDates(startDate, endDate)`, used by TermForm, the year wizard (`validateTerms`) and `saveTermEdits`. Both dates must be real `'YYYY-MM-DD'` dates, and the end must come after the start.
2. **Rules** for `institutions/{institutionId}/terms/{termId}`, and the old flat `/terms` path, which no app code uses: on create and update, both dates are strings matching `^\d{4}-\d{2}-\d{2}$`, and `endDate > startDate` (string comparison works for this format).
3. **Assignment form:**
   - the term picker hides finished terms, except the assignment's own term when editing;
   - the due-date input gets `min` and `max` from the term;
   - an optional due time is offered in 15-minute steps (S21), as a labelled `<select>` ("End of day" first, then 00:00 to 23:45). Browsers don't all show 15-minute steps in `<input type="time" step="900">`, and a select is easier with a keyboard and a screen reader;
   - an optional "Submissions close on" date is offered (S23), with the default (S29) shown when it is blank;
   - a closing date later than the default shows the S37 warning beside the field (text, not colour alone); the teacher can still save;
   - the schema rejects dates outside these limits, and the rules check `dueDateTimestamp <= submissionsCloseAt <= termEndAt`;
   - once the assignment's term has ended, its due and closing dates can no longer change.
4. **Due moment in UTC-5:** one helper, `jamaicaEndOfDay('YYYY-MM-DD')`, and a `jamaicaDateTime(date, 'HH:MM')` partner, beside the existing Jamaica date helpers in `src/lib/isoDate.ts`. Jamaica has no daylight saving, so a fixed −05:00 offset is right all year.
5. **Showing due dates:** 23:59:59 UTC-5 is 04:59:59 UTC the next day, so any screen that formats `dueDateTimestamp` in the browser's own time zone shows the wrong day outside Jamaica. PR B1 lists every place that shows a due date or closing date, and makes each one format in `America/Jamaica`.
6. **Term edits (S24, S25):**
   - Before saving, the admin page loads the term's assignments with one query.
   - It lists any whose due or closing date would fall outside, and asks for confirmation.
   - On confirm, the affected assignments get new `dueDateTimestamp`, `submissionsCloseAt` and `termEndAt` values as S24 and S25 set out, then the term is saved.
   - Each assignment update must pass the full assignment rule, which can call `get` (gradebook mode), and a batch allows 20 rule calls in all. So the updates go in small batches of a few assignments each, sized by the calls per write, not hundreds at once. The term is saved last, so a failure part-way leaves the old term and can be retried.
7. **Backfill (S22):** `scripts/backfill-assignment-due-times.mjs`, a dry run unless `--live`. Done: it ran on 2026-12-11, then was deleted in v2.94.1.
   - It changes only due dates at **exactly** midnight UTC. Any other value (seeded or imported) is listed for the owner instead.
   - It also sets `submissionsCloseAt` and `termEndAt` on every assignment.
   - It lists any assignment whose term is missing or has no valid end date, for the owner to fix by hand.

## 8. Removing files (S9, S12, S15, S18)

Without Cloud Functions or TTL, files are removed in two ways:

1. **When the page opens.** When a teacher, senior teacher or admin opens an assignment, the page looks for:
   - submissions with `filesDeleteAt <= now` and `filesRemoved == false`;
   - `superseded` uploads;
   - `pending` uploads past `expiresAt`.

   For each one, in the background, it deletes the chunks a few per batch. Then, in a batch of its own, it deletes the upload record, sets `filesRemoved: true` on the submission where that applies, and takes the bytes off both counters. One upload per counter batch (section 4.5).

   _(As built in E1, owner 2026-12-13: the page removes due files only, from the submissions it already has. Superseded uploads and pending ones past their expiry are left to the student's own tidy-up and to the sweep script, because finding them costs a read of every submission's uploads.)_

   There are at most 30 submissions per class, so this is cheap. The admin's **Free space now** button does the same for the whole school, using the index in 4.7. _(As built in E2, owner 2026-12-14: due files only, at most 50 submissions per click.)_

2. **Scripts, run by hand:**
   - `convert-legacy-submission-files.mjs` (S32), once, after PR C is live. It is a dry run unless `--live` _(it ran live on 2026-12-13, then was deleted from the repository)_:
     - for each old submission, it converts the latest file into chunks if it is still within retention, otherwise removes it; _(changed by the owner, 2026-12-12: every latest file is converted, whatever its age; see the C2 status note)_;
     - it removes `fileDataUrl` from the submission and from every attempt;
     - it sets `filesDeleteAt` and the counters.
   - `trim-old-submission-attachments.mjs` is extended to the new format (chunks plus counters). Its legacy part stays until the conversion has run. _(As built in E3, owner 2026-12-14: the conversion left nothing to trim, so the script is deleted and the sweep removes due files in every school.)_
   - A new `rebuild-submission-file-usage.mjs` recalculates both counters from the upload records. It is a dry run unless `--live`.
   - `sweep-stale-submission-uploads.mjs` _(built as `sweep-submission-files.mjs`, E3)_ finishes off `superseded` uploads and removes `pending` ones past their expiry. It also deletes whole records past their `deleteAt` (S41): the submission, its attempts, tombstone, uploads, chunks and gate, releasing any counter bytes. It is a dry run unless `--live`, and the owner runs it regularly (monthly is enough).

When a submission is written, `filesDeleteAt` is `termEndAt`. After each grading or re-grading it becomes `min(gradedAt + 14 days, termEndAt)`, or `gradedAt + 14 days` if the term has no end date (S13a).

**Other deletion paths** must also remove uploads, chunks, gate documents and counter bytes:

- `src/lib/assignmentDelete.ts` (deleting an assignment, admin only): it deletes attempts, submissions, tombstones and the frozen rubric, then the assignment. Uploads, chunks and gate documents go before the submissions, and the counter bytes come off with each upload. It does not touch `results` today, and this feature does not change that;
- `scripts/deleteInstitutionLogic.mjs` (its delete tree, plus the school's counter document, and the matching amount off the global counter);
- `scripts/prune-orphan-submissions.mjs`.

### 8.1 Ungraded-work reminder (S28)

**What counts:** a submission whose `status` is `submitted` or `late`, in an assignment whose term ends within 14 days. Graded and returned work does not count.

**When:** from 14 days before term end (an information style) and from 3 days before (a warning style with "Files will be removed on {date}"). With S29, most assignments have closed by the time the warning starts. It disappears once nothing is ungraded or the term has ended. **There is no Dismiss button.**

**Where and for whom:**

| Place                                                                              | Teacher (own assignments)                                                                                               | Senior teacher (assignments they oversee) and institution_admin / super_admin (school)                                                         |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Home page banner (`RegularTeacherPage`, `SeniorTeacherPage`, the admin Home pages) | "{n} pieces of work in {m} assignments are not graded. Term ends on {date}." Each assignment is a link.                 | The same, as a summary across the assignments they oversee or the school, with a link to the Assignments list filtered to "Has ungraded work". |
| Assignments list                                                                   | A badge on each affected row: "{n} ungraded".                                                                           | The same badges, plus the "Has ungraded work" filter.                                                                                          |
| Assignment page                                                                    | A banner above the roster naming the count and the removal date, with the ungraded students listed first in the roster. | The same.                                                                                                                                      |

The "Has ungraded work" filter is new: the Assignments list has only a subject filter today. The Home count follows the existing pattern of `SeniorTeacherQuickActions` and `useLessonPlanReviewCount`.

**How it is counted (read cost):**

- Nothing is read outside the last 14 days of a term. The term's end date comes from the cached terms query (`useInstitutionTerms`).
- Teachers and senior teachers: one `count()` per affected assignment (`submissions` where `status` in `['submitted','late']`). A `count()` costs one read per 1,000 matches, so about one read per assignment. Results are cached for 5 minutes (`COUNT_STALE_MS` in `src/lib/queryPolicies.ts`) and refreshed after a grade is saved.
- Admins: one collection-group `count()` for the school (index in 4.7), plus per-assignment counts only for the rows the Assignments list is showing.
- A teacher with 20 assignments in the term spends about 20 reads every 5 minutes while the banner shows, which is a very small share of the 50,000 a day.

_(As built in E4a, 2026-12-14: the assignment page banner counts from the loaded roster, with no reads; the list counts one assignment at a time. The Home banners and the admins' school-wide count are E4b.)_

_(As built in E4b, 2026-12-14: one Home banner per ending term; a teacher's lists up to 5 assignments, then "and N more"; a super_admin, whose school is `*`, never sees it on their platform Home.)_

**Accessibility:** the banner is a landmark region with a heading. The warning style uses an icon and words as well as colour. It is announced once per page load (`aria-live="polite"`), not on every refresh. Badges carry text, not colour alone.

## 9. Firestore rules (sketch)

These are written in the final PRs; this section sets what they must do.

- **Submission, student create or update:**
  - only their own submission; the allowed keys (section 4.2);
  - `submittedAt` between `request.time − 2 minutes` and `request.time` (S30); `deleteAt` and `status` checked exactly against `submittedAt`, as today;
  - `request.time <= assignment.submissionsCloseAt` (not `submittedAt`, so the 2-minute window can't stretch the closing time);
  - the assignment is `published` and the student is in its class (S38, the same test as `assignmentReadable`);
  - on update, `resource.data.status != 'graded'`;
  - `files.size() <= 12`, each `size <= 5242880`, `totalBytes <= 15728640`, each `name.size() <= 200`, each `mimeType` in the allowed list;
  - `uploadId` names an upload record of this student that is `committed` after the batch (`getAfter`), with the same `totalBytes`;
  - `currentAttemptNumber <= 20`;
  - `termId` equals the assignment's `termId`.
- **Submission, teacher update:**
  - today's grade fields, plus `filesDeleteAt`: when `termEndAt` comes first it must equal `termEndAt`; otherwise it must lie between `request.time + 14 days − 2 minutes` and `request.time + 14 days`, because `gradedAt` is `serverTimestamp()` (`grading.ts`) and the client cannot know `request.time` exactly (the S30 pattern);
  - the Return fields (section 6); a Return is refused when `currentAttemptNumber >= 20` (S27) or when `request.time > submissionsCloseAt` (S40); on a Return, `filesDeleteAt` equals `termEndAt` exactly;
  - `filesRemoved: true`, only once `filesDeleteAt <= request.time` (the clean-up on page open).
- **Results (S36):** besides today's rules, the assignment's teacher, or a senior teacher who may act on it, may delete a result whose `assignmentId` is that assignment, only when the same batch returns that student's submission (`getAfter` shows `status == 'returned'`).
- **Upload record:**
  - Create: only the owning student; `status == 'pending'`; `createdAt == request.time`; `expiresAt == request.time + 24 h`; the same size limits as above; `large == (totalBytes > 512000)`.
  - On create, the work must be open: the assignment is `published`, the student is in its class (S38), `request.time <= submissionsCloseAt`, and the submission is not `graded`. Otherwise a student would spend writes on an upload that can never commit.
  - On create, the assignment's gate (S34) must show this upload as the only pending one, and the student's gate (S39) at most 10 starts in the current hour.
  - On create, both counters must go up by exactly `totalBytes` in the same batch. When `large`, the pause switch must be off and the counters must stay at or under 75,000,000 and 300,000,000 (S11, S31).
  - Update: `pending` to `committed`, or `committed` to `superseded`, by the owning student.
  - Delete: the owning student (own `pending` or `superseded` upload); a teacher or admin once the files are due for removal, superseded or expired; an admin at any time. Both counters must go down by exactly `totalBytes` in the same batch.
- **Chunks:**
  - Create: only the owning student; the upload is `pending` and not past `expiresAt`; `data is bytes && data.size() <= 921600`; and the chunk id falls within the upload's `files[fileIndex].chunkCount`.
  - Read: the student, the assignment's teacher, a senior teacher who may act on the assignment, an admin, and a linked parent. **Not the spectator** (S26).
  - Update: never.
  - Delete: the same as the upload record.
- **Upload gates:** only the owning student writes them, and only in the batch that creates, commits or removes an upload (including an abandoned one of their own). On the student's gate (S39), `startsInWindow` goes up by exactly 1 per start, and resets only when `windowStart` is more than an hour old.
- **New paths.** `usage/submissionFiles`, `appConfig/submissionFiles` and `submissionUploadGates` have no match in the rules today. Each gets its own `match`; every other path stays denied by default.
- **Counters:**
  - An update is allowed only when `lastUploadPath` names an upload record that this batch creates (increase) or deletes (decrease), and the change equals that record's `totalBytes`.
  - They can never go below 0, and they cannot be deleted.
  - Read access follows S35.
- **appConfig:** every signed-in user can read it; only a super_admin can write it.
- **Rule-call limit.** Firestore allows 10 `get`/`exists`/`getAfter` calls for a single write and 20 for a batch. The calls of every write in the batch are added together, and a repeated read of the same document is not guaranteed to count only once. So:
  - every rule helper used here states how many calls it makes;
  - the commit batch stays small (section 5, step 4);
  - the class check (S38) reads the user's document through `me()`, one more call to count;
  - a rules test of a 12-file commit that replaces a previous upload must pass before PR C ships.

## 10. Free-tier budget (Spark)

| Quota                   | Spark limit                    | This feature                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore stored data   | 1 GiB, shared by the whole app | At most 300 MB for submission files counted together (S8, S31), and only small submissions go past it (S11). Retention (S9) keeps it turning over. The index exemption (4.6) stops index entries adding to it.                                                                                                                                       |
| Writes per day          | 20,000                         | A 5 MB submission: 6 chunks, the upload record (create and commit), the assignment's gate (twice), the student's gate, the submission, attempt and tombstone, and 2 counters: about 15 writes. A 15 MB one is about 39. The rate limit (S34) stops one person using up the day.                                                                      |
| Deletes per day         | 20,000                         | About 6–29 per resubmission or removal.                                                                                                                                                                                                                                                                                                              |
| Reads per day           | 50,000                         | Downloading a 5 MB file is 6 reads, and none when it is already in the device cache (S33). The roster stops loading file data, so opening an assignment gets cheaper. The page-open clean-up reads nothing of its own (it uses the submissions the page already has; as built in E1), though its deletes cost about three rule reads per chunk. The ungraded-work reminder (8.1) adds about one read per affected assignment every 5 minutes, only in the last 14 days of a term. |
| Outbound data per month | 10 GiB                         | Raw bytes cost about 25% less than base64 today, and the device cache saves repeat downloads. Download all is only run when asked.                                                                                                                                                                                                                   |
| Size of one request     | 10 MiB                         | One or two chunks per batch (section 5).                                                                                                                                                                                                                                                                                                             |
| Size of one document    | 1 MiB                          | Chunks are at most 900 KiB of data.                                                                                                                                                                                                                                                                                                                  |
| Writes to one document  | about 1 per second, sustained  | The global counter is shared, so a busy moment causes short retries. `increment()` keeps the counts right. Acceptable at the current scale; split the counter if it ever matters.                                                                                                                                                                    |
| One-off conversion      | —                              | The script (S32) reads each old submission and attempt once, writes about 1 + chunks per file kept, and deletes the attempt copies. The dry run reports the counts so it can be split over several days if needed.                                                                                                                                   |

**What fits:** 300 MB is about 60 submissions at 5 MB, or 20 at 15 MB. Compressed phone photos are usually 300–800 KB, so a typical five-photo submission is 2–4 MB.

**What happens when Spark limits are hit:** daily limits reset the next day. Stored data does not reset. If Firestore storage passes 1 GiB, writes across the app fail until space is freed, which is why S8 caps this feature well below it.

## 11. UX and accessibility

### 11.1 Layout

- **Mobile first.** File rows stack in one column. The Cancel and Submit buttons sit in a bar that sticks to the bottom of the screen on narrow viewports and sits inline on wider ones.
- Text, spacing and icons use the app's existing tokens and `clamp()` sizes, so they scale from small phones to large monitors and TVs. The file list has a maximum line length on very wide screens.
- **Take photo** (`<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment">`) shows only on touch devices (`@media (pointer: coarse)`). **Choose files** is always there.
- The drop zone only shows on devices with a mouse (`@media (hover: hover) and (pointer: fine)`). The button works everywhere.
- Touch targets are at least 44 × 44 px.

### 11.2 States

| Element                         | States, each looking different                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Buttons                         | default, hover, active (pressed), focus-visible, disabled                                                                                          |
| File row                        | waiting, compressing, uploading (with its own small bar), done (tick), failed (error text and Retry), removed                                      |
| Section                         | loading (skeleton rows), error (message with Try again), success ("Submitted {date}. Files kept until {date}."), default                           |
| Assignment                      | open, late (warning colour and text, never colour alone), closed, graded, returned, at the attempt cap or closed (Return disabled with its reason) |
| Due-time and close-date pickers | default, hover, focus-visible, **selected** (the chosen time or date), disabled (outside the term); the due time is a `<select>`                   |
| "Has ungraded work" filter chip | default, hover, focus-visible, **selected** (filter on), disabled (no ungraded work)                                                               |
| Reminder                        | hidden, information (14 to 4 days before term end), warning (3 days or fewer)                                                                      |

### 11.3 Screen readers and keyboard

- The file list is a `<ul>`. Each row's text reads "{name}, {size}, {state}".
- Each Remove button is labelled "Remove {name}".
- The overall bar is `role="progressbar"` with `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext` ("3 of 7 files, 40%").
- One `aria-live="polite"` region announces milestones only ("File 3 of 7 uploaded", "Submitted", "Upload cancelled"). Errors use `role="alert"`.
- Each file's error is tied to its row with `aria-describedby`.
- The filter chip is a toggle button with `aria-pressed`.
- The tab order follows the visual order, Escape cancels an open confirmation, and focus returns to the Submit button after Cancel.
- After Remove, focus moves to the next file's Remove button, else the previous one, else Choose files.
- Return for resubmission and the term-edit confirmation use the existing `DialogShell` (native `<dialog>`, `showModal()`).

### 11.4 Motion

- The progress bar grows with `transform: scaleX()`.
- Rows fade and slide in and out (opacity and height, about 150 ms).
- The done state draws a short tick.
- Under `@media (prefers-reduced-motion: reduce)` all three change instantly, with no movement.

### 11.5 Colour and contrast

- Every state meets WCAG 2.2 AA in light and dark mode: 4.5:1 for text, 3:1 for the bar and for focus rings.
- Late, closed and error states always carry text or an icon as well as colour.

### 11.6 No JavaScript

The app is a single-page app, and `index.html` already shows a `<noscript>` message for the whole app. Nothing in this feature can work without JavaScript. The user guide says so; no extra `<noscript>` block is needed.

### 11.7 Browser support

- Chrome, Edge, Firefox and Safari (desktop and iOS) support Firestore `Bytes`, `createImageBitmap`, the `capture` attribute, `AbortController` and the Web Crypto API used by the device cache.
- `imageOrientation: 'from-image'` and HEIC handling vary by browser (section 5.1); both need a real-device check.
- `OffscreenCanvas` falls back to a normal canvas where it is missing.
- Private browsing can block or limit IndexedDB; the memory fallback (section 5.2) covers it.

### 11.8 Messages (plain words)

- "This file is over 5 MB. Try a smaller file, or take the photo again at a lower size."
- "You can add up to 12 files, 15 MB in total."
- "This photo is in HEIC format. Save it as JPEG and try again."
- "Your school's space for large files is full. You can still hand in files up to 500 KB in total. Ask your teacher."
- "You've started a lot of uploads in the last hour. Please wait a few minutes and try again."
- "Your device clock looks wrong. Check the date and time, then try again."
- "Submissions for this assignment closed on {date}."
- "This work has been graded, so it can't be resubmitted. Your teacher can return it if you need to resubmit."
- "Upload cancelled. Nothing was submitted."
- "Files were removed on {date} to save space. Your grade and the file names are kept."
- "{n} pieces of work in {m} assignments are not graded. The term ends on {date}, and ungraded files are removed then."
- "This student has used all 20 attempts, so the work can't be returned."
- "Submissions closed on {date}, so the student couldn't resubmit. Return isn't available."
- "Your teacher returned this work. You can resubmit until {date}."
- "Work handed in after {date} may be removed at term end before you can grade it."

## 12. Security and privacy

- **File contents.** Firestore rules cannot look inside bytes, so the file-type check by first bytes stays in the browser. On download, a file is always **saved, never shown in the page**: a `Blob` with the detected type, the `download` attribute, and a cleaned file name. A future Document Viewer must show only PDFs (with pdf.js) and pictures (with `<img>`), never Office files or HTML.
- **No malware scanning.** Nothing on Spark can scan uploads. The user guide tells teachers and parents to open files with up-to-date software, and never to enable macros in a student's file.
- **Safe file names.** Names are cleaned before they are stored and again before a download:
  - path separators and control characters are removed;
  - bidirectional-override characters (such as U+202E, which can make `cod.exe` look like `exe.doc`) are removed;
  - names are trimmed to 200 characters;
  - the extension is set from the detected type.
- **Location data.** Re-encoding photos (S5) strips EXIF, including GPS location, from minors' photos. Files that are not compressed keep their metadata, and the user guide should say so.
- **Device cache (S33).** Copies are encrypted with a key that only the signed-in account can fetch, so another person on a shared device cannot read them, even after sign-out. They still take space and stay up to 14 days. The Privacy Notice must say that encrypted copies of downloaded work may remain on a device after sign-out.
- **Counter abuse.** A hostile student could inflate the counters to block large uploads for the whole school. The rules tie every change to an upload record of the exact size, and pending records expire after 24 hours. The rate limit (S34) caps how fast a student can try, the admin meter makes such abuse visible, and the rebuild script repairs the counters. A student cannot lower a counter without deleting a matching upload.
- **Quota abuse.** The rate limit (S34, S39), counted across all of a student's assignments, stops one account from using up the project's shared daily writes by starting and cancelling uploads.
- **Backdating.** The 2-minute window (S30) limits backdating to 2 minutes.
- **Enumeration.** Upload and chunk paths sit under the student's own submission, and the rules check the student id, so no one can list or read another student's uploads.
- **Pause switch.** If abuse or a cost problem appears, a super_admin turns off large submissions at once without a deploy.
- **Data protection (Jamaica DPA).** The Privacy Notice and the compliance matrix in `docs/compliance/` must state:
  - the new retention: files are removed 14 days after grading or at term end, and records after 182 days. That is true only while the sweep script runs regularly (S41);
  - the device cache (S33).
  - Minors' files stay under per-role Firestore rules.
- **Repository is public.** No school names, ids or real files in specs, tests or fixtures.

## 13. Clean-up done along the way

| Item                                                                                                                                                                                     | Where                                                                  | PR  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --- |
| One limits module `src/lib/fileLimits.ts` with a shared `formatBytes`. `MAX_SOURCE_FILE_BYTES` means 500 KB in `documentUpload.ts` but 5 MB in `imageUpload.ts`; give each its own name. | `documentUpload.ts`, `imageUpload.ts`, `rubricFileKinds.ts`            | A   |
| The 15 MB lesson-plan limit repeats the lesson-note number. Use one constant.                                                                                                            | `lessonPlanFiles.ts:14`, `lessonNoteFiles.ts:19-21`                    | A   |
| The 2 MB logo and 1 MB signature checks are written inline twice.                                                                                                                        | `BrandForm.tsx:294`, `institution-profile/WizardSteps.tsx:156,277`     | A   |
| `uploadLimitLabel` returns hardcoded "500KB" and "5MB". Build it from `formatBytes`.                                                                                                     | `documentUpload.ts:71-72`                                              | A   |
| Doc fixes: the README says Storage is "not used" with 5 GiB (Spark has no Storage access); `MISCELLANEOUS_INFO.md` says logos are in Storage.                                            | `README.md` 217–225, `docs/firebase/MISCELLANEOUS_INFO.md` 90, 949–972 | A   |
| Split `submissions.ts` into a pure planner (unit-tested, like `submissionRetention.ts`) and the Firestore writes.                                                                        | `src/lib/submissions.ts`                                               | C   |
| Move the student upload UI into its own folder, `list/assignments/[id]/upload/`, as its own lazy chunk.                                                                                  | assignment page                                                        | D   |
| Load photo compression, the device cache and the zip code with dynamic `import()`.                                                                                                       | `recordFileZip.ts` if not already dynamic                              | D (done: D1 and D2) |
| The unused `storageBucket` setting in `src/lib/firebase.ts:13` and the `.env` files. Harmless; remove only if the owner agrees.                                                          | —                                                                      | ask |

## 14. Mobile app (deferred, S17)

The Flutter app (students and parents, v1) may read `fileDataUrl`. When it takes on submissions, it needs:

- to read `files` and download through `uploads/{uploadId}/chunks`, ordered by `fileIndex` and `chunkIndex`;
- to show the closing date and the graded and returned states;
- to submit with the two-phase flow (section 5), both gate documents (S34, S39) and the same rules.

_(2026-12-12, C1: the files are in `fileNames`, `fileTypes` and `fileSizes`, chunks ordered by the two numbers in the id. The rules accept the app's inline submit only until C2; after C2 the mobile app can't submit until it implements the chunked flow. The hand-over notes must say so. C2 (v2.97.0) removed the inline submit from the rules.)_

Until then, new submissions show in the mobile app without their files. **Once the conversion (S32) runs, old submissions lose `fileDataUrl` too**, so the mobile app shows no submission files at all. The handoff docs must say this when PR C ships. _(2026-12-11: since PR A, a mobile submit must also set `submittedAt` from the server-time offset a few seconds early, and write each attempt in the same batch as its submission; the hand-over docs were updated.)_

## 15. Pull requests

Ask the owner for a version bump before each pull request.

| PR   | Contents                                                                                                                                                                                                                                                                                                                                                                      | Suggested bump |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Docs | This spec.                                                                                                                                                                                                                                                                                                                                                                    | none           |
| A    | The limits module and `formatBytes` (section 13); rule checks on today's submission fields (`fileSize`, `fileName`, `mimeType`); the attempt cap; the 2-minute window for `submittedAt` with the server-clock offset (S30); the class and published checks (S38).                                                                                                             | patch          |
| B1   | Terms and due dates: S13 (shared check and rules), S20 (picker, `min`/`max`), S21 (UTC-5 and the due time), the due-date display audit (7.5), S22 (backfill script), S24 and S25 (term-edit flow), `termEndAt`. _(Built 2026-12-11, v2.94.0; also stores the S29 default `submissionsCloseAt`.)_                                                                                | minor          |
| B2   | _(Built 2026-12-11, v2.95.0.)_ Closing and resubmission (also: make B1's lenient date checks strict, see the status note): S23, S29 and S37 (closing date, `submissionsCloseAt` and the late-close warning), S14 (cutoff in the page and rules), S19 (blocked once graded, Return for resubmission with its result removal and rule change (S36) and its close-time limit (S40), the new `returned` status), S27 (attempt cap applies to Returns).                             | minor          |
| C1   | _(Built 2026-12-12, v2.96.0; PR C split by the owner.)_ Upload records with `superseded`, chunks, the gate documents (S34, S39), counters for every new submission (S31, S35), `appConfig` (read only), the two-phase upload with progress, Cancel and retry, 5 MB for one file, reading and downloading both shapes, the chunk index exemption, S11. The rules accept both shapes. | minor          |
| C2   | _(Merged 2026-12-13 as #187, v2.97.0.)_ The deletion paths (section 8: assignment delete, institution delete, the orphan prune), the conversion script (S32), and removing the inline write path from the rules once old web tabs are gone.                                                                                                                                                                         | patch or minor |
| D1   | _(Built 2026-12-13, v2.98.0; PR D split by the owner.)_ Several files (S7) built as a list with Remove and one Submit, photo compression (S5) before Submit, the HEIC message, Take photo, the drop zone, student downloads, and the `upload/` folder as its own chunk. No rules change.                                                                                                | minor          |
| D2   | _(Built 2026-12-13, v2.99.0.)_ Download all for teachers and parents, and the encrypted device cache with its memory fallback (S33) and its `sessionPurge` exception.                                                                                                                                                                                                                                        | minor          |
| E1   | _(Merged 2026-12-14, #192, v2.100.0; PR E split by the owner, 2026-12-13.)_ Removal: `filesDeleteAt` on grading and Return (S9, S12, S18), clean-up of due files when the page opens, "Files kept until" and "Files removed on", the cache's removal date, removing the inline read code, and the one-off date script for earlier grades. | minor |
| E2   | _(Built 2026-12-14.)_ The admin and super_admin meters (with each school's share in the Institutions table), Free space now with its index (50 submissions per click), and the pause switch UI. | minor |
| E3   | The extended trim script, and the rebuild and sweep scripts (with record deletion, S41). The sweep also finishes superseded and expired uploads, which E1's page-open clean-up leaves. _(Built 2026-12-14: the trim is folded into `sweep-submission-files.mjs`.)_ | patch |
| E4a  | _(Built 2026-12-14, v2.102.0; PR E4 split by the owner, 2026-12-14.)_ The ungraded-work reminder on the assignment page (banner, ungraded first) and the Assignments list (badges, "Has ungraded work" filter). No index. | minor |
| E4b  | _(Built 2026-12-14, v2.103.0.)_ The Home banners for teachers, senior teachers and admins, with the admins' collection-group count and its index (section 4.7). | minor |
| F1   | _(Built 2026-12-14; PR F split by the owner.)_ USER_GUIDE (the reminder, the monthly clean-up, safe opening of files), the Privacy Notice and compliance wording, the Assignments spec note, BACKLOG and this close-out. Docs only. | none |
| F2   | _(Built 2026-12-14, v2.104.0.)_ Tours for the Assignments list and the assignment page, worded per role (none for a super_admin), started only by "Take a tour".                                                                                                                                                                                                                                                                                                                                     | minor          |

Since session changes PR SC-D4 (SMS-156), the Assignments list tour's + step also says a due date may run to the subject's last session when its sessions run past a time block's end.

**Deploy notes:**

- **Rules:** A, B1, B2, C1, C2, E1 and E2 change `firestore.rules`. Deploy them **before** the new build goes live.
- **Indexes:** C1, E2 and E4 change `firestore.indexes.json`. Deploy them before the new build too.
- **Old builds:** each rules change must still accept what the previous build writes until that build is gone, or the deploy is done in two steps (as for exam paper review C1). In particular:
  - PR A's 2-minute window refuses a submission from an old build on a device whose clock is far out; _(2026-12-11 review: also one whose clock runs fast at all, by more than the write's network time, because the old build sends `Timestamp.now()` with no margin and the rules refuse a `submittedAt` after `request.time`. The rules went live on 2026-12-11 and PR A is merged soon after; the new build sets the time 5 s early from the server offset.)_
  - PR A's class and published checks refuse submissions that an old build would have let through; that is the intent;
  - PR C's rules must accept both submission shapes until the old build is gone;
  - after B2, an old build doesn't know the `returned` status and shows it as unknown until it updates.
- **Backfill and conversion:** the B1 backfill (S22) ran on 2026-12-11, after B1's rules and build were live (dry run first). The C conversion (S32) ran on 2026-12-13, after C2's rules and build were live (dry run first): 3 submissions converted, none left. The E1 date fix ran on 2026-12-14, after E1's rules and build were live (dry run first): 1 submission changed, none left.
- **sessionPurge:** D2 leaves the encrypted file cache out of the sign-out purge (S33). Today's `sessionPurge.test.ts` pins only storage, filters and the query cache, so D2 adds a test that the file cache survives sign-out while `sms_note_files` and `sms_offline` are still deleted.
- Ask the owner before each deploy.

## 16. Open items

1. **Current Firestore storage.** The owner reads it so the 75 MB and 300 MB figures can be confirmed or changed. How to read it:
   - Google Cloud console → the project → **Monitoring → Metrics explorer** → metric **Firestore Database › Data and Index Storage Size** (`firestore.googleapis.com/storage/data_and_index_storage_bytes`).
   - Or Google Cloud console → **Firestore → Databases → (default) → Usage**.
   - The Firebase console's Usage tab shows reads, writes and deletes, but not stored size.
2. ~~S29 detail~~: settled, the default closing date is never earlier than the due day, 2026-12-09.
3. ~~S25~~: confirmed by the owner, 2026-12-09.
4. ~~Spectator downloads~~: settled as S26 (no downloads), 2026-12-09.
5. ~~Term-end warning for teachers~~: settled as S28 (reminder from 14 days, warning from 3, no dismiss), 2026-12-09.
6. ~~Return for resubmission and the attempt cap~~: settled as S27 (no extra attempts), 2026-12-09.
7. **Running the sweep.** S41 holds only if someone runs the sweep script. Until there is a scheduler (none on Spark), the owner runs it by hand, monthly. _(2026-12-14: a workflow opens a reminder issue on the 1st; see `docs/maintenance/RECURRING_TASKS.md`.)_

## 17. Tests

- **Unit:**
  - `fileLimits`, `formatBytes`, `validateTermDates`, `jamaicaEndOfDay` and `jamaicaDateTime` (boundaries at 23:59:59 and midnight);
  - the closing-date limits, the S29 default (including an assignment due in the last 3 days) and when the S37 warning shows;
  - the term-edit plan (S24, S25): due dates moved, teacher closing dates capped, blank ones recomputed, and the batch sizes;
  - the server-clock correction and its fallback (S30);
  - the reminder window (15, 14, 4, 3 and 0 days before term end) and what counts as ungraded (graded and returned excluded);
  - the upload planner (chunk counts, the large flag, the total);
  - the order of commit and tidy-up, including a failure between them (`superseded` left for the sweep);
  - the `filesDeleteAt` calculation, including a re-grade, a missing term end and the 2-minute window;
  - the sweep planner: records past `deleteAt` chosen with all their subcollections, others left;
  - photo compression (sizes, orientation, keeping the original when the copy is bigger, HEIC refused);
  - file-name cleaning (separators, control and bidi-override characters, length);
  - the device cache: encryption, the 50 MB limit, the 14-day and removal-date expiry, survival across sign-out for the same account, unreadable to another, and the memory fallback;
  - the conversion planner (within retention converted, past it removed, attempt copies dropped).
- **Rules (emulator, `rules-tests/`):**
  - reading by role (spectator refused for chunks);
  - chunk size;
  - `pending` to `committed` to `superseded` only;
  - counter changes that are exact, and refused when they are not; counter reads per S35;
  - budget ceilings and the 500 KB fallback;
  - the pause switch;
  - the gates: a second pending upload on one assignment refused; the 11th start in an hour refused even when spread across assignments (S39);
  - an upload or chunk refused for a closed, graded, draft or other-class assignment;
  - the closing time;
  - a graded submission refused;
  - a Return refused at attempt 20 or after the closing time (S40);
  - `filesDeleteAt` outside the 2-minute window refused;
  - `termId` must match the assignment's;
  - a student outside the assignment's class, or a draft assignment, refused (S38);
  - a teacher deletes a result only in a Return batch, and another teacher is refused (S36);
  - a student may remove their own abandoned pending upload and then start a new one;
  - collection-group counts for admins only;
  - `submittedAt` more than 2 minutes old, or in the future, refused;
  - term date checks;
  - the call count for a 12-file commit that replaces a previous upload (a gate for PR C).
- **Pins to update** (compare through `flat()` from `src/lib/__tests__/sourceText.ts`, never weaken a guard):
  - `documentUpload.test.ts`;
  - `assignmentLargeFiles.test.ts:125-131` (keep "no blobStore in submissions" and add the chunk path);
  - `largeAttachmentRules.test.ts:147-162`;
  - `sessionPurge.test.ts` (add the survival test above; nothing pins the IndexedDB purge today);
  - `clientCacheHardening.test.ts` (unchanged; the Firestore SDK cache stays in memory).
- **e2e** (production quota, so only these):
  - `08-assignments-workflow.spec.ts` (submit, grade, Return, resubmit, closed);
  - `17-large-attachments.spec.ts` (the 500 KB message changes to the new limits).
- **By hand:**
  - a 12-file, 15 MB submission from a phone on mobile data, with a Cancel part-way and a retry after going offline;
  - an iPhone photo (HEIC and orientation);
  - reaching the ceiling, then the 500 KB fallback;
  - removal after grading and at term end;
  - the conversion dry run against production counts;
  - the device cache across sign-out on a shared browser;
  - NVDA and VoiceOver passes;
  - reduced motion, and light and dark contrast;
  - phone, tablet and very wide screen layouts.

## 18. Docs to update when the code ships

_(2026-12-14, PR F1: all done. The README, the RTDB, offline and Assignments specs, ISSUES_AND_GAPS item 46, the compliance docs and the USER_GUIDE were updated along the way and finished in F1; the deferred items are in `docs/BACKLOG.md`. The code comments were written with each PR.)_

- `docs/miscellaneous-specs/ASSIGNMENTS_FEATURE_SPEC.md`: line 5, decision 13 (line 54), §9 retention, and line 758.
- `docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md`: mark owner decision 4 and line 286 as replaced by this spec.
- `docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md`: the person's key now also protects the submission-file cache, and every role may now have one.
- `docs/ISSUES_AND_GAPS.md` #46: the submission limit.
- `docs/BACKLOG.md`: add the deferred items (mobile app, Document Viewer).
- `docs/compliance/`: the retention wording and the device cache (S33).
- `README.md`: the feature line, added only once the code ships (owner, 2026-12-09), and the Storage row.
- USER_GUIDE: the student, parent, teacher and admin sections, the HEIC note and the malware advice.
- Code comments:
  - the reason for every new rule helper and the number of calls it makes;
  - the chunk size;
  - the commit and tidy-up order (why the previous files go last);
  - the UTC-5 constant (Jamaica has no daylight saving);
  - the 2-minute window;
  - the `sessionPurge.ts` exception for the encrypted file cache.

## Sources

- Cloud Storage and the Blaze plan: [Firebase FAQ on Storage changes](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024)
- Firestore limits, including rule calls: [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
- RTDB limits: [Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)
- Storage size metric: [Monitor Cloud Firestore](https://firebase.google.com/docs/firestore/monitor-usage)
- HEIC in Safari: [WebKit bug 303803](https://bugs.webkit.org/show_bug.cgi?id=303803), [Apple developer forums](https://developer.apple.com/forums/thread/743049)
- Photo orientation: [caniuse](https://caniuse.com/mdn-api_createimagebitmap_options_imageorientation_parameter_from-image), [WebKit bug 231063](https://bugs.webkit.org/show_bug.cgi?id=231063)
