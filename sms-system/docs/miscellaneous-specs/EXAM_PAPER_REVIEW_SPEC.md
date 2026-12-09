# Online Exam Paper Review: Spec

> **Status (2026-12-09): PR A shipped** as v2.83.0 (papers kept at grading and Finalize, the key lock, the staff paper view; section 13 item 1). **PR B shipped** as v2.84.0 (the PDFs and the download audit; section 13 item 2), with three owner changes to R27 and section 8.2 made on 2026-12-08: a spectator has no PDF, the PDF downloads directly with no viewer, and a download whose audit entry cannot be written saves no file. **PR C1 shipped** as v2.85.0 (the student review without the tours; section 13 item 3), with both rules deploy steps done on 2026-12-09. **PR C2 built** (the tours, section 8.5), with three owner choices made on 2026-12-09: a minor version, the review tour only with a paper, and a read-only results tour for spectators. On 2026-12-08 the owner split PR C in two, chose a two-step rules deploy for C1, and kept the 14-day window of the student's Exams list for the Review action (an accepted gap in ISSUES_AND_GAPS). The owner made decisions R1–R28 (section 3.1) on 2026-12-08. Section 3.2 lists design choices (D1–D9) made while writing this spec; the owner has not ruled on them one by one. The work ships as this docs pull request, then four code pull requests (PR C split in two; section 13).
> **Base:** app v2.82.1. Where this spec says "today", it means the app as of that version.
> **Extends:** [EXAMS_FEATURE_SPEC.md](EXAMS_FEATURE_SPEC.md) (online multiple-choice exams) and [EXAM_IMAGES_AND_INTEGRITY_SPEC.md](EXAM_IMAGES_AND_INTEGRITY_SPEC.md) (pictures, activity log). It changes two of that spec's decisions (§3 rows 9 and 12); section 12 lists the edits.

## 1. Context

A school administrator who also teaches set an online exam and asked to see each student's paper after it: every question and the options that student chose. Today nobody can, once the exam is finalized, and a student never can.

The owner wants a review after the exam:

- **Staff** (administrator, the exam's teacher, a senior teacher of its department) see any student's paper, with the key, the points and the activity report, on screen and as a PDF, one student or the whole class.
- **Spectator** sees the same, read only.
- **Student** sees their own paper: each question, what they chose, and whether it was correct.
- **Parent** sees the final score only, as today.

### 1.1 What the app does today

| Data                                                    | Path under `institutions/{id}/exams/{examId}` | Who can read it today                                                                                                                                         | Lifetime                  |
| ------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Schedule and settings                                   | the exam document                             | everyone in the institution                                                                                                                                   | until the exam is deleted |
| Questions                                               | `content/questions`                           | admin, spectator, exam staff; a student of the class **only while their own attempt is in progress**, from the opening to 2 h after the close; never a parent | until the exam is deleted |
| Pictures                                                | `content/images_{n}`                          | as the questions                                                                                                                                              | until the exam is deleted |
| Answer key                                              | `private/key`                                 | admin, spectator, exam staff                                                                                                                                  | until the exam is deleted |
| Attempt: `answers`, `flags`, `events`, `answeredAt`     | `attempts/{studentUid}`                       | the student (own), admin, spectator, exam staff                                                                                                               | **deleted by Finalize**   |
| Grade: score, method, reason, comment, activity summary | `grades/{studentUid}`                         | admin, spectator, exam staff; the student and a linked parent once `releaseAt` has passed                                                                     | until the exam is deleted |

"Exam staff" is `examStaffOf` in `firestore.rules` and `canManageExam` in `src/lib/examAccess.ts`: any administrator, the exam's `teacherId`, and a senior teacher of the exam's `departmentId`.

How scores are made today (`src/lib/examGrading.ts`, `src/lib/examGradingLogic.ts`):

- **Automatic** (`gradeAttempts`, `regradeStudent` → `autoGradeFields`): only when the exam's **Auto-Grade** is ticked and the key is complete. `method: 'auto'`.
- **By hand** (`saveManualGrade` → `manualGradeFields`): a first score, or an override of an existing one. An override needs a reason (`manualReason`); a first score does not. `method: 'manual'`. With Auto-Grade off, every score is made this way.
- A grading run re-grades only `method: 'auto'` grades made with an older key (`planGrading`); a hand score is never touched by a run.

### 1.2 What is wrong today

- **P-1: Finalize destroys the papers.** `finalizeExam` deletes every attempt, and the attempt is the only place the chosen options are stored. A finalized exam's papers cannot be recovered. This is also why exams finalized before this feature cannot be reviewed (R16).
- **P-2: No staff screen shows one student's answers**, even before Finalize. The results page reads attempts only to grade them.
- **P-3: A student never sees the questions again** after handing in: the questions rule requires an attempt in progress.
- **P-4: The key can change after Finalize.** The `private/key` write rule does not look at the exam's status, so a paper could show a key different from the one its score was computed with.
- **P-5: Extra time has no ceiling in the rules.** `isValidAttemptStaffUpdate` lets staff move a running attempt's `deadlineAt` forward by up to 120 minutes **per update**, with `extraMinutes` only required to be `>=` its old value. The app (`extraTimePlan`, `src/lib/examExtraTime.ts`) never goes past `closesAt` + 120 minutes, but a crafted client could, and section 6's opening time relies on that bound.

## 2. Glossary

- **Paper:** one student's record of an exam: what they chose for each question and the result of each question. Stored in `papers/{studentUid}` (section 4.1).
- **Result of a question:** one of
  - `correct`: the chosen options are exactly the key's;
  - `incorrect`: anything else, including a multiple-answer question only partly right (R6), even where partial credit gave it points;
  - `unanswered`: nothing chosen (R7), whether or not the question has a key answer (R25);
  - `unmarked`: something chosen, but the question has no key answer, so it cannot be marked (R23).
- **Hand-marked exam:** an online exam with **Auto-Grade** off.
- **Review:** the student's read-only view of their paper. It is **open** when the conditions of section 6 hold.

## 3. Decisions

### 3.1 The owner's decisions

| #   | Decision                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Staff who may review a paper are exactly those who manage the exam today: any administrator, the exam's **assigned** teacher (`teacherId`, not `createdBy`), and a senior teacher of the exam's department. A spectator sees the same, read only. |
| R2  | **Parents see the final score only**, as today. They never read a paper, the questions or the key.                                                                                                                                                |
| R3  | Questions are shown in the **teacher's order** (the order of `content/questions`), not the student's shuffled order.                                                                                                                              |
| R4  | Papers are **kept as long as the exam record exists**. They go only when the exam, the student or the institution is deleted (section 9).                                                                                                         |
| R5  | A student's review shows each question (with its picture), the option or options they chose, and the result: **Correct**, **Incorrect**, **Not answered** or **Not marked**. It never shows the correct option or the points.                     |
| R6  | A multiple-answer question that is only partly right shows **Incorrect**.                                                                                                                                                                         |
| R7  | A question left blank shows **Not answered** and counts as incorrect.                                                                                                                                                                             |
| R8  | On a partial-credit exam, when any incorrect question earned points, the review adds one line: **"Some incorrect answers earned part marks."**                                                                                                    |
| R9  | When a teacher **changed** an existing score (an override, which carries a reason), the review says **"Your teacher changed this score."**                                                                                                        |
| R10 | A student who never sat the exam but has a score entered by hand sees the questions only, with the note **"Your score was entered by your teacher."** and no results. A student with no score sees no review.                                     |
| R11 | Review is a per-exam setting, `review` on the exam document.                                                                                                                                                                                      |
| R12 | A **new exam has review on**, and it can **never be turned off**, at any status.                                                                                                                                                                  |
| R13 | The exam form shows a **fixed note**, "Students can review their paper after the exam.", with no checkbox.                                                                                                                                        |
| R14 | An exam from before this feature has review **off** until staff turn it on. Staff may turn it on at any status, **after the close and after Finalize included**, with a **Turn on review** button. Off to on only.                                |
| R15 | Review opens no earlier than the later of the student's score release (`releaseAt`) and the close plus 120 minutes (section 6).                                                                                                                   |
| R16 | An exam finalized before this feature has no papers. Its **Turn on review** button is disabled, with the reason shown.                                                                                                                            |
| R17 | Staff see, for each question, the student's choice, the result, the **correct options** and the **points earned out of the points**, plus the student's **activity summary: the totals and the timeline** (up to 50 entries).                     |
| R18 | Staff can download **one student's paper as a PDF**, and **all papers of the class in one PDF**.                                                                                                                                                  |
| R19 | The class PDF starts with a **cover page**: the average, minimum and maximum, the number of students graded, and the question difficulty table.                                                                                                   |
| R20 | Papers live in their **own document per student**, `papers/{studentUid}`, not on the grade, so a parent's read of the grade never carries the chosen options.                                                                                     |
| R21 | The Privacy Notice's retention line for papers reads **"kept as long as the exam record exists"**.                                                                                                                                                |
| R22 | On a **hand-marked exam**, questions that have a key answer show **Correct** or **Incorrect**, and questions with no key answer show the student's answer and **Not marked**.                                                                     |
| R23 | A hand-marked exam's review adds the note **"Your teacher marked this exam by hand."** It depends on the exam (Auto-Grade off), not on the student.                                                                                               |
| R24 | The summary line counts unmarked questions: for example "12 correct, 5 incorrect, 2 not answered, 6 not marked". A count of 0 is left out.                                                                                                        |
| R25 | A blank question with no key answer shows **Not answered**.                                                                                                                                                                                       |
| R26 | When a teacher entered a student's **first** score by hand and the student sat the exam, the review says **"Your score was marked by your teacher."** (R9 is only for a changed score.)                                                           |
| R27 | **Downloading** a paper PDF, one student or the class, is recorded in the audit log. Viewing a paper on screen is not. _Changed 2026-12-08:_ only staff who manage the exam can download (a spectator views papers on screen only, because the spectator role writes nothing), and a download whose entry cannot be written saves no file.                                                                                                                            |
| R28 | The feature adds **guided tours**: one for the staff results page and one for the student's review.                                                                                                                                               |

Where R22, R23 and R26 apply together (a hand-marked exam whose student sat it and got a first score by hand), the review shows R23's note and not R26's: one note about marking is enough. R9 is shown in addition when the score was later changed.

### 3.2 Design choices made in this spec

| #   | Choice                                                                                                                                         | Why                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| D1  | The answer key **cannot change after Finalize** (fixes P-4).                                                                                   | A paper's results must match the key they were worked out with, for good.                              |
| D2  | A paper's results follow the **key**, not the score: every paper is rewritten when the key changes, whatever the grade's method (section 5.4). | Otherwise a student whose score was changed by hand keeps results from an old key.                     |
| D3  | A paper is written whenever there is a submitted attempt and the results page grades or marks it, **by hand or automatically** (section 5).    | Hand-marked exams would otherwise get no paper until Finalize.                                         |
| D4  | An exam field **`papersKept`**, set by Finalize; the finalizing update must carry it (section 7).                                              | Shuts out a browser on the old app, which would delete attempts without writing papers, and marks R16. |
| D5  | A **backfill** when staff who manage the exam open its results page (section 5.3).                                                             | Exams graded before this feature have no papers yet.                                                   |
| D6  | `STUDENTS_PER_BATCH` drops from 200 to **150**.                                                                                                | One more write per student in a grading batch; a batch holds 500 writes.                               |
| D7  | Routes: `/dashboard/list/exams/:examId/results/:studentId` (staff) and `/dashboard/list/exams/:examId/review` (student).                       | Beside the existing `/results` and `/take`.                                                            |
| D8  | The extra-time rule gains a ceiling: a running attempt's `deadlineAt` may not pass the exam's `closesAt` + 120 minutes (fixes P-5).            | Section 6's opening time depends on it.                                                                |
| D9  | Staff **Previous / Next student** and the class PDF go in student-name order.                                                                  | The results table's order.                                                                             |

## 4. Data model

### 4.1 New: `exams/{examId}/papers/{studentUid}`

```ts
// src/types/exams.ts
export type ExamQuestionResult =
  | "correct"
  | "incorrect"
  | "unanswered"
  | "unmarked";

export type ExamPaperDocument = {
  institutionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  /** Question id -> the option ids chosen, copied from the attempt. At most EXAM_LIMITS.maxQuestions keys. */
  answers: Record<string, string[]>;
  /** Question id -> the result, worked out with the key at keyRevision (glossary). One key per question of the exam. */
  results: Record<string, ExamQuestionResult>;
  /** True when some incorrect question earned points under partial credit (R8). */
  partialMarks: boolean;
  keyRevision: number;
  writtenBy: string;
  writtenAt: Timestamp;
};
```

- **Results** come from `scoreQuestion` (`src/lib/examScoring.ts`), with one change of reading: `unanswered` when `!answered`; else `unmarked` when the key has no usable answer for the question; else `correct` when `QuestionScore.correct`; else `incorrect`. (`scoreQuestion` itself returns `correct: false` for a question with no key; the paper must not turn that into `incorrect`.)
- `partialMarks` is true when some question is `incorrect` with `earned > 0`.
- **A pure builder** `paperFields(...)` goes in `src/lib/examGradingLogic.ts` beside `autoGradeFields`, so the app and the rules tests build the same document.
- **Size:** about 30 bytes per question for `answers` and 15 for `results`. A 100-question paper is under 6 KB.
- **Indexes:** `answers` and `results` are exempt from indexing (`fieldOverrides` in `firestore.indexes.json`). Left indexed, each question would add four or five index entries of about 150 bytes (ascending, descending, and array-contains for each chosen option), about 35 KB for a 50-question paper, and papers are never deleted. No query filters on them; `keyRevision` stays indexed for the sync query.

### 4.2 Exam document: two new fields

| Field        | Type    | Meaning                                                                                                                                                                       |
| ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `review`     | boolean | Students may review their papers (R11). `true` on every new online exam (R12). Absent on an exam from before this feature, which means off.                                   |
| `papersKept` | boolean | Written `true` by Finalize after every paper is in place (section 5.5, D4). An exam finalized before this feature lacks it, which is how the rules refuse R14's switch (R16). |

`ExamDocument` in `src/types/exams.ts` and `isValidOnlineExam` gain both keys. The form sets `review: true` in `onlineFields` (`src/lib/examFormLogic.ts`), in the branch that already gives a new online exam its draft status and key revision 1. That one place covers a new exam, a duplicate (`examDuplicate.ts` opens the same form) and a plain exam turned online.

### 4.3 What does not change

- `grades/{studentUid}`: same shape, same rules. The parent reads it as today (R2, R20). The review reads its `method`, `manualReason` and `submittedAt` to choose the notes of R9, R10 and R26.
- `attempts/{studentUid}`: same; still deleted by Finalize (EXAMS_FEATURE_SPEC §3 row 12, now with the papers kept).
- `content/questions`, `content/images_{n}`: same documents; only their read rules gain a clause (section 7).

## 5. Writing the papers

The results page already reads the questions, the key and, when it grades, the attempts (`loadResultsData`, `src/lib/examResultsData.ts`). Papers are written only by staff who manage the exam, never by a spectator.

### 5.1 With an automatic grade

`gradeAttempts` and `regradeStudent` set the paper in the same batch or transaction as the grade. A grading batch then writes the grade, the paper, sometimes a `results` entry, and one audit entry, so `STUDENTS_PER_BATCH` drops to 150 (D6: 3 × 150 + 1 < 500).

### 5.2 With a score entered by hand

`saveManualGrade` also sets the paper in its transaction **when the student has a submitted attempt** and no paper at the current `keyRevision` yet. A student with no attempt gets no paper (R10). The paper records what the student chose and how it compares with the key; the grade records the score (R9, R26).

### 5.3 Backfill for exams graded before this feature (D5)

An exam graded but not finalized before this feature has grades and attempts but no papers. When staff who manage the exam open its results page and the exam is not finalized, the page counts the papers (`getCountFromServer`, one read). If there are fewer papers than submitted attempts, it reads the attempts (one read each, as a grading run does) and writes the missing papers. No score changes.

### 5.4 When the key changes (D2)

A key fix bumps `keyRevision`. **Grade now** with re-grading, and **Re-grade** for one student, rewrite the paper of every student whose paper's `keyRevision` is below the exam's, **including students whose score was entered or changed by hand**. Their scores are left alone, as today; only the paper's results move to the new key.

### 5.5 At Finalize

`finalizeExam` already reads every attempt. Before it writes the exam's `finalized` status it:

1. writes or rewrites a paper for every submitted attempt whose paper is missing or has a `keyRevision` below the exam's (normally none, after 5.1 to 5.4). It reads the paper ids and compares them with the attempts student by student (about one read per paper, once), not by count, so a paper left from a reset attempt cannot hide a missing one;
2. then, in the batch that sets `status: 'finalized'`, also sets `papersKept: true`;
3. then deletes the attempts, as today.

If step 1 fails, Finalize stops before anything is deleted. The Finalize dialog's text (`FinalizeDialog.tsx`) changes from "removes the student attempts (the answers each student gave)" to say the answers are kept as papers.

### 5.6 Lock the key after Finalize (D1)

`private/key` create and update also require the exam's status not to be `finalized`. The builder already refuses edits on a finalized exam; the rule makes it hold.

## 6. When a student's review is open

All of these, checked by the rules (section 7) and mirrored by a pure `reviewOpen(...)` in a new `src/lib/examReview.ts`:

1. the exam has `review == true`;
2. the student has a grade, `grades/{studentUid}`, and its `releaseAt` is a time that has passed: the score has been released, under any of the three release modes (`releaseAtFor`, `src/lib/examRelease.ts`);
3. the time is at least `closesAt` + 120 minutes, so nobody can still be sitting it.

The 120 is `EXAM_LIMITS.maxExtraMinutes` in `src/types/exams.ts`; the rule writes it as a number, as the attempt rules already do, and a source pin keeps the two equal.

Why condition 3: with release mode "as soon as graded", **Grade now** can release a score before the window closes (`gradeNowState` does not look at the phase), and a student with extra time may sit until `closesAt` + their extra minutes. D8 makes that bound hold in the rules too.

Before the review opens, the student's finished screen and Exams list say when it will (section 8.4), when the score is already released; otherwise they say nothing new.

## 7. Firestore rules

All in `firestore.rules`, around the exam rules (today lines 1810–2220).

```
// The student's review of their own paper (EXAM_PAPER_REVIEW_SPEC.md §6).
function examReviewOpenFor(institutionId, examId, e) {
  let g = /databases/$(database)/documents/institutions/$(institutionId)/exams/$(examId)/grades/$(request.auth.uid);
  return myRole() == 'student'
    && e.get('review', false) == true
    && request.time >= e.closesAt + duration.value(120, 'm')
    && exists(g)
    && get(g).data.releaseAt is timestamp
    && get(g).data.releaseAt <= request.time;
}
```

- **`papers/{studentUid}`:**
  - read: `inMyInstitution && (canReadAdminData() || examStaffOf(examData(...)) || (studentUid == request.auth.uid && examReviewOpenFor(...)))`. **No parent clause** (R2).
  - create, update: `examStaffMay(...)`, `examData(...).status != 'finalized'`, and the shape: `keys().hasOnly(...)` / `hasAll(...)`, `institutionId` and `studentId` match the path, `answers` and `results` are maps of at most 100 keys, `partialMarks` is a bool, `keyRevision` an int, `writtenBy == request.auth.uid`, `writtenAt == request.time`.
  - **The write rule reads only `me()` and the exam document**, never a per-student document such as the grade or the attempt. A batched write allows 20 `get`/`exists` calls in all (10 per operation), and calls to a document already read are cached and do not count. A grading batch of 150 students writes 150 papers, so one per-student `get` would break it.
  - delete: `examStaffMay(...)` (the cascades of section 9).
- **`content/questions` and `content/images_{n}` read:** add `|| examReviewOpenFor(institutionId, examId, examData(institutionId, examId))`. A student with a hand-entered score (R10) passes too, because the clause keys on the grade, not the attempt. A student who changed class since still passes, for the same reason. The questions read then makes at most four document reads (`me()`, the exam, the attempt, the grade), under the limit of 10.
- **`private/key`:** read unchanged (never a student or parent; the pin in `examRules.test.ts` stays). Create and update add `examData(...).status != 'finalized'` (D1).
- **`attempts/{studentUid}` staff update** (`isValidAttemptStaffUpdate`, D8): the extend branch adds `d.deadlineAt <= examData(institutionId, examId).closesAt + duration.value(120, 'm')`.
- **The exam document:**
  - `isValidOnlineExam`: `review` and `papersKept` allowed, both bool.
  - `isValidNewOnlineExam`: `review == true`, no `papersKept`.
  - `isValidExamUpdate`:
    - an exam **becoming** online in an update (the `o.online != true` branch) must also carry `review == true`;
    - `review` never goes from `true` to anything else (R12);
    - `papersKept` only from absent to `true`, and only in the update that finalizes;
    - a finalized exam may change only `releaseAt`, or `review` from off to on **when `papersKept == true`** (R14, R16).
  - **The update that finalizes must carry `papersKept: true`.** So a browser still running the previous version of the app, which would delete the attempts without writing papers, cannot finalize. Its Finalize is refused before any attempt is deleted, because it writes the status first.
  - The status graph is unchanged.
- **Audit log** (R27): a new event type `exam_paper_download` in both `validAuditEntry` lists, for staff and spectators (section 8.2).
- **Old app versions after the deploy:**
  - A browser on the previous version cannot create an online exam (it sends no `review`) or finalize one, until it loads the new version.
  - It can still edit an exam: the form sends only the fields it knows, so `review` stays as it is.
  - Its grading still works but writes no papers; the backfill (5.3) and Finalize (5.5) write them later.

**Rule reads** (each `get`/`exists` of a document is a billed read, once per request even if called again): a papers read costs `me()`, the exam and the grade, so 3 at most besides the paper itself; the questions read the same, plus the attempt.

## 8. Screens

### 8.1 Staff: a student's paper

- **Route** (D7): `/dashboard/list/exams/:examId/results/:studentId`, lazy, in `src/routes/academicRoutes.tsx` and `src/routes/lazyPages.ts`, behind `hasStaffView(role)` like `/results`. Staff without access to the exam are refused before any private read, as the results page does (`loadResultsData`'s `refuse`).
- **Entry:** a **View paper** button on each row of the results table and each card on a phone (`ResultsTable.tsx`), for students with a paper or an attempt. 44 px on a phone.
- **Data:** the questions, key and grade the results page already loaded (passed on or re-read once), plus the paper (1 read). Before the student is graded or marked, the attempt (1 read) is shown with "Not graded yet" and no results.
- **Content, in the teacher's order (R3):**
  - a header: the student's name, class, score / maximum and percentage, method (automatic; entered by a teacher; or changed by a teacher, with the reason), submit time and reason;
  - a summary line, as R24;
  - for each question: number, text, picture (with its alt text), the options as a list, each marked **Chosen**, **Correct answer**, or both; the result word; "Points: earned / points" (worked out with `scoreQuestion` from the paper's answers and the key);
  - when the paper's `keyRevision` is below the exam's: "These answers were marked with an earlier answer key." (before Grade now has caught up);
  - the **activity summary**: the totals (times away, time away, longest time away, other actions, fast answers, the Review mark) and the **timeline** (up to 50 entries) from `grade.integrity`, reusing the words of `ActivityTimelineDialog` (`EXAM_ACTIVITY_KIND_LABELS`). Before grading, from the attempt's `events` (`summarizeActivity`).
- **Actions:** **Download PDF** (8.2), **Previous / Next student** (D9), **Back to results**. Nothing to change, so a spectator sees the same screen, without Download PDF (R27).
- **No paper:** "This student's answers were not kept: the exam was finalized before papers were saved." (exam finalized without `papersKept`), or "Score entered by a teacher; this student did not sit the exam online." (R10).

### 8.2 Staff: PDFs

- Built with the app's lazy `@react-pdf/renderer` (`src/components/exam/paper/ExamPaperPDF.tsx`, `src/lib/examPaperDownload.ts`) and **saved directly, as the rubric PDF is** (`src/lib/rubricDownload.ts`), with no `PdfViewerModal`: the viewer's own save button would bypass the audit entry. No new dependency, nothing loaded until asked.
- **Who:** staff who manage the exam (`canManageExam`). A spectator sees no PDF button (R27, changed 2026-12-08).
- **One student (R18):** the content of 8.1, a page header with the exam title, class, subject and date, and the student's name on every page; the file name `<exam title> - <student name>.pdf`.
- **The class (R18, R19):** from the results page's **More** menu, **Download all papers (PDF)**:
  - a **cover page**: the exam's title, class, subject, date and teacher; the average, minimum and maximum and the number graded (`classStats`, `src/lib/examStats.ts`); the question difficulty table (the `DifficultyTable` figures: `questionStats` after Finalize, else counted from the papers' results);
  - then each student in name order (D9), each starting on a new page, as the one-student PDF;
  - reads: the papers subcollection, one read each, and the picture packs once. The packs are one React Query entry per exam (`paperPacksQuery`, fresh for `LIST_STALE_MS`) shared with the paper screen, so opening papers and downloading the class, or downloading twice, reads them once.
- **Fonts:** the PDF engine's built-in Helvetica has Western European letters only, so the paper PDFs use **Noto Sans** (regular and bold) and fall back to **Noto Sans Math** for the operators Noto Sans lacks (√ ≤ ≥ ∑ ∞ ≈ ≠, arrows). Both are SIL Open Font License fonts in `src/assets/fonts/`, licences in `public/licenses/`, registered by `src/lib/examPaperPdfFont.ts` and fetched only when a PDF is made (about 1.5 MB, once per page load; a failed font download is retried on the next press, because the engine would otherwise keep the failure). No CJK or right-to-left scripts. The app's other PDFs still use Helvetica.
- **Pictures:** from the image packs, each with its alt text under it. `@react-pdf/renderer` draws only PNG and JPEG, and an exam picture may be WebP (`ExamImagePackDocument`). A WebP picture is drawn to a canvas and exported as PNG first, in the browser, as `src/lib/examImageCanvas.ts` already decodes pictures for the import.
- **Audit** (R27): each download writes one `exam_paper_download` entry: who, the exam, and the student's name or the class's paper count. The PDF is made first, then the entry is written, and only then is the file saved; when the entry cannot be written (offline, or rules not deployed) no file is saved and the screen says why.
- **Disabled:** Download all papers (PDF) is off, with the reason, for an exam finalized before papers were kept; with no papers yet it says so after the read.

### 8.3 Staff: turning review on (R14, R16)

- **Exam form** (`src/components/forms/exam/OnlineExamFields.tsx`): for a new exam or one with review on, the fixed note of R13, no control.
- **Results page toolbar** (`ResultsToolbar.tsx`), for an exam with review off: a **Turn on review** button (in **More** on a phone), with a confirmation: "Students will be able to see each question, what they chose and whether it was correct, once their score is released. This cannot be turned off." It writes `review: true` and an `exam_edit` audit entry.
- **Disabled** for an exam finalized without `papersKept`, with the reason as its tooltip and visible text: "This exam was finalized before answers were kept, so there is nothing to review."
- A spectator sees neither.

### 8.4 Student: reviewing a paper

- **Route** (D7): `/dashboard/list/exams/:examId/review`, lazy, guarded `role === "student"` like `/take` (others go to `/dashboard`).
- **Entries:** a **Review your paper** button on the finished screen (`ExamFinishedScreen.tsx`) and a **Review** action on the student's Exams list row and card (`StudentExamList.tsx`, `examStudentRows.ts`), shown when `reviewOpen` holds. When the score is released but the review is not open yet: "You can review your paper from <date, time>." in Jamaica time (`examDateTime.ts`). When the exam has review off: nothing.
- **Data:** the grade (already read for the score), the paper (1 read), the questions (1 read) and the picture packs the questions use.
- **Content, in the teacher's order:**
  - the score, maximum and percentage, and the teacher's comment, as on the finished screen;
  - the notes, in this order, each only when it applies:
    - R23 "Your teacher marked this exam by hand." (exam's `autoGrade` is false);
    - R26 "Your score was marked by your teacher." (grade `method` is `manual`, no `manualReason`, a paper exists, and R23 does not apply);
    - R9 "Your teacher changed this score." (grade has `manualReason`);
    - R8 "Some incorrect answers earned part marks." (paper `partialMarks`);
  - a summary line as R24, and a **Show only incorrect and not answered** filter;
  - for each question: number, text, picture, the options as a list with the chosen ones marked **Your answer**, and the result: **Correct**, **Incorrect**, **Not answered** or **Not marked**.
  - Never the correct option, never the points (R5).
- **R10:** a grade with no paper shows the questions only, with "Your score was entered by your teacher." and no results.
- **Parents:** no route, no button (R2).

### 8.5 Tours (R28)

Two page tours, built like the existing ones (`src/lib/scheduleTourSteps.ts`, `src/lib/lessonPlanTourSteps.ts`), started from `TourButton` and remembered with `markTourSeen` (`users/{uid}.toursCompleted.{name}`, already allowed by the rules):

As built in C2 (2026-12-09). Each tour starts only from its page's **Take a tour** button, which shows only once every spotlighted part is on the page; what shows only sometimes is explained in a centred step instead. The steps come from the role alone.

- **Results page** (`examResults`, `src/lib/examResultsTourSteps.ts`). The button sits beside the status and shows once the class list has loaded.
  - Staff: the heading, the summary, the toolbar (Grade now, Release, Export CSV, Download all papers, Finalize; More on a phone), the students' rows (score, extra time, re-grade, timeline, View paper), then two centred steps: a student's paper (Previous and Next student, Download PDF and its audit entry) and the students' review (when it opens, what it shows, Turn on review and why it may be greyed out).
  - Spectator: the heading, the summary, the toolbar (Export CSV, difficulty, Refresh), the rows (View paper) and a student's paper, with nothing about changing, downloading or turning on review.
- **Student review** (`examReview`, `src/lib/examReviewTourSteps.ts`). The button sits beside the heading and shows only when the student has a paper and a released score, so a score entered by hand has no tour (an accepted gap in ISSUES_AND_GAPS). Steps: the heading, the score, the notes (centred), the summary line with its filter, and the questions with their result words; it says the correct answers are not shown.

`src/lib/__tests__/examPaperTourTargets.test.ts` pins every target to the pages' source, the button conditions, and the wording rules above.

## 9. Deleting and keeping

- **Deleting an exam:** `EXAM_SUBCOLLECTIONS` in `src/lib/examDeleteLogic.ts` gains `papers`; the counts and the warning in `examDeleteSummary` mention papers.
- **Deleting a student:** `STUDENT_EXAM_RECORDS` in `src/lib/deleteUserData.ts` gains `{ collection: 'papers', label: 'exam papers' }`; `studentExamRecords.ts` finds them like the others (and has the same limit for classes the student has left, ISSUES_AND_GAPS).
- **Deleting an institution:** the tree in `scripts/deleteInstitutionLogic.mjs` gains `exams.papers`, and its tests.
- **Retention (R4, R21):** `docs/compliance/PRIVACY_NOTICE.md` §9 gets a row for exam papers, "kept as long as the exam record exists"; `COMPLIANCE_REVIEW.md` notes it.

## 10. Cost (Spark)

| Action                                   | Reads                                                                                                                 | Writes                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Grading or marking, per student          | 0 more                                                                                                                | +1 (the paper)                                                    |
| Key fix, then Grade now                  | as today                                                                                                              | +1 per paper rewritten (D2)                                       |
| Backfill for an exam graded before (5.3) | 1 count, then 1 per attempt                                                                                           | 1 per missing paper                                               |
| Finalize                                 | as today                                                                                                              | +1 per missing or stale paper (usually 0); the exam gains a field |
| Staff, one paper                         | first paper of an exam: the exam, questions, key and picture packs (cached for the exam); then 2–3 per student (grade, paper or attempt) + rule reads | 0 |
| Staff, PDF download                      | one student: 0 more; the class: 1 per paper + the picture packs (1 query, 1 per pack, then cached with the paper screen's); about 39 for 35 students and 3 packs | 1 (audit)                                                         |
| Student, one review                      | about 10–14 in all: the exam, the grade, the paper and the questions (with their rule reads), + 1 per picture pack; cached 5 minutes | 0                                                                 |
| Turn on review                           | 0                                                                                                                     | 2 (exam, audit)                                                   |

A class of 35 where each student opens the review twice uses about 1,000 reads against 50,000 a day. The extra grading writes are 35 against 20,000. Storage is about 1–6 KB per student per exam with the index exemptions of §4.1: 1,000 students and 40 exams a year come to well under 250 MB a year against 1 GiB. Without them it would be about 1.4 GB.

`examDayBudget.ts` / `examDayLoad.ts`: the writes per student of a sitting gain the paper (+1), so the publish guard's estimate stays honest; update EXAMS_FEATURE_SPEC §9's table.

## 11. Accessibility

- Results and choices are words and icons, never colour alone (WCAG 1.4.1): "Correct", "Incorrect", "Not answered", "Not marked", "Your answer", "Chosen", "Correct answer".
- Options are a read-only list (`<ul>`), not disabled inputs, so they keep their contrast and are read in order.
- Each question has a heading (`h2`/`h3`) with its number, so a screen reader can jump between questions; the summary sits above them.
- The filter is a real toggle button with `aria-pressed`, and the count it leaves is announced politely.
- Pictures keep their alt text; a decorative picture stays hidden.
- 44 px targets below `md`; the paper is one column on a phone.
- PDFs: real text (not images), the alt text printed under each picture, a heading per question.

## 12. Documentation and pinned text

- **EXAMS_FEATURE_SPEC.md:**
  - §3 row 9 ("What students see afterwards: score only"): replaced by a pointer to this spec;
  - §3 row 12 and §6.8: Finalize keeps the papers;
  - §4.5 "After submitting", §4.6 (parents unchanged), §5 (the papers collection, the two fields), §7 (the rules), §9 (costs), §11 (the access table: a review row), §12 (the new audit event).
- **EXAM_IMAGES_AND_INTEGRITY_SPEC.md:** the activity summary now also appears on the staff paper and PDF.
- **docs/firebase/firebase-rules.md:** the papers rule, the questions clause, the key lock, the extra-time ceiling, the audit event.
- **docs/guides/USER_GUIDE.md:** staff (View paper, the PDFs, Turn on review) and student (Review your paper).
- **docs/ISSUES_AND_GAPS.md:** papers of exams finalized before this feature are lost; the student-deletion limit applies to papers.
- **Compliance:** section 9.
- **CHANGELOG.md:** under Unreleased, per pull request.
- **Source text that tests or readers rely on**, to change with the code:
  - `FinalizeDialog.tsx` ("the answers each student gave"; check `examResultsScreen.test.ts`);
  - the comment in `ExamFinishedScreen.tsx` ("Never the questions, the answers or the key");
  - `examRules.test.ts` (the key and questions pins), `auditRules.test.ts` (the event lists).

## 13. Pull requests

Rules and code ship together each time: the owner deploys the rules (`firebase deploy --only firestore:rules`) when the pull request merges. Ask about the version bump before each.

1. **PR A: keep the papers, and the staff paper view.** Urgent: until it ships, pressing Finalize loses the papers.
   - `papers/{studentUid}` written at grading and marking (5.1, 5.2), the backfill (5.3), key changes (5.4) and Finalize (5.5); `papersKept`; the key lock (D1).
   - The staff paper screen (8.1) without the PDF; View paper on the results page.
   - Deleting: the exam cascade, the student and the institution (section 9).
   - Rules, the rules tests and the pins; the Finalize dialog text; the Privacy Notice row.
2. **PR B: the PDFs.** One student and the whole class, with the cover page and the picture conversion (8.2); the `exam_paper_download` audit event and its rules (R27).
3. **PR C: student review**, split by the owner on 2026-12-08:
   - **C1:** `review` on the exam (new exams on), the form note, Turn on review (8.3); the rules clause for the questions, pictures and papers, and the extra-time ceiling (section 7, D8); the student screen and entries (8.4); the EXAMS_FEATURE_SPEC edits of section 12; USER_GUIDE.
     - **Two-step rules deploy.** Before the merge, the owner deploys a transitional copy of the rules that does not yet require `review == true` on a new exam or one becoming online, so the live app (which does not send `review`) keeps saving exams. Once Vercel serves the new build, the owner deploys the repository's rules, which require it.
     - The Review action on the student's Exams list follows the list's 14-day status window (`STATUS_READ_DAYS`); the review page itself stays reachable by its link.
   - **C2:** the two tours (8.5), built 2026-12-09.

## 14. Tests

- **Unit:**
  - `paperFields`: results for single, multiple, partial-credit, blank, invalid-option and no-key questions (`unmarked`; blank with no key is `unanswered`); `partialMarks`.
  - `reviewOpen`: each condition and the 120-minute edge.
  - The review's notes: R8, R9, R10, R23, R26, and R23 winning over R26.
  - The summary line (R24), the class PDF's ordering and cover figures, the WebP-to-PNG step.
  - The tours' targets.
- **Rules** (`rules-tests/examPapers.rules.test.ts`, and additions to `examDocument`, `examAttempts`, `auditRules`):
  - papers: staff, spectator and the own student (only when open) read; another student, a parent and staff of another exam are refused; shape checks; no write after Finalize; a batch of 150 paper writes passes;
  - questions and packs: a student reads after review opens, not before, not with review off, not without a released grade; a parent never;
  - key: never a student or parent; no write after Finalize;
  - attempts: a staff extension past `closesAt` + 120 minutes is refused;
  - exam: a new exam, and one becoming online, needs `review == true`; `review` never turns off; a finalized exam may turn it on only with `papersKept`; finalizing without `papersKept` is refused;
  - audit: `exam_paper_download` is accepted for staff and spectators.
- **Source pins:** `examRules.test.ts` keeps "never isParent" on the questions, key and papers, and checks the rule's 120 equals `EXAM_LIMITS.maxExtraMinutes`.
- **e2e:** extend `e2e/19-exams.spec.ts` (sit, grade, finalize, staff View paper, student review). It uses the production Firebase project: run only that spec, and only with the owner's OK.

## 15. Not in scope

- Parents reading papers (R2).
- Showing the correct option or the points to students (R5).
- Short-answer and other non-multiple-choice categories (they are not built).
- Turning review off (R12).
- Logging on-screen views of papers (R27).

## 16. Sources

- react-pdf `Image`: JPG and PNG only ([react-pdf docs](https://react-pdf.org/docs/v4/components/image); [@react-pdf/image README](https://cdn.jsdelivr.net/npm/@react-pdf/image@3.1.0/README.md)).
- Firestore rules: 10 access calls per single-document request, 20 per batched write; cached calls are free and a document is billed once per request ([Firestore usage and limits](https://firebase.google.com/docs/firestore/quotas); [Writing conditions for security rules](https://firebase.google.com/docs/firestore/security/rules-conditions)).
