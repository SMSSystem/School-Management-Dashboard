# Online Exam Paper Review: Spec

> **Status (2026-12-08): spec only, nothing built.** The owner made decisions R1–R22 (section 3) on 2026-12-08. The work ships as this docs pull request, then three code pull requests (section 13).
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

| Data                                                    | Path under `institutions/{id}/exams/{examId}` | Who can read it today                                                                                                                 | Lifetime                  |
| ------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Schedule and settings                                   | the exam document                             | everyone in the institution                                                                                                           | until the exam is deleted |
| Questions                                               | `content/questions`                           | admin, spectator, exam staff; a student **only while their own attempt is in progress** and up to 2 h after the close; never a parent | until the exam is deleted |
| Pictures                                                | `content/images_{n}`                          | as the questions                                                                                                                      | until the exam is deleted |
| Answer key                                              | `private/key`                                 | admin, spectator, exam staff                                                                                                          | until the exam is deleted |
| Attempt: `answers`, `flags`, `events`, `answeredAt`     | `attempts/{studentUid}`                       | the student (own), admin, spectator, exam staff                                                                                       | **deleted by Finalize**   |
| Grade: score, method, reason, comment, activity summary | `grades/{studentUid}`                         | admin, spectator, exam staff; the student and a linked parent once `releaseAt` has passed                                             | until the exam is deleted |

"Exam staff" is `examStaffOf` in `firestore.rules` and `canManageExam` in `src/lib/examAccess.ts`: any administrator, the exam's `teacherId`, and a senior teacher of the exam's `departmentId`.

### 1.2 What is wrong today

- **P-1: Finalize destroys the papers.** `finalizeExam` (`src/lib/examGrading.ts`) deletes every attempt, and the attempt is the only place the chosen options are stored. A finalized exam's papers cannot be recovered. This is also why exams finalized before this feature cannot be reviewed (R16).
- **P-2: No staff screen shows one student's answers**, even before Finalize. The results page reads attempts only to grade them.
- **P-3: A student never sees the questions again** after handing in: the questions rule requires an attempt in progress.
- **P-4: The key can change after Finalize.** The `private/key` write rule does not look at the exam's status, so a paper could show a key different from the one its score was computed with.

## 2. Glossary

- **Paper:** one student's record of an exam: what they chose for each question and the result of each question. Stored in `papers/{studentUid}` (section 4.1).
- **Result of a question:** `correct`, `incorrect` or `unanswered`. A multiple-answer question that is only partly right is `incorrect` (R6), even where partial credit gave it points.
- **Review:** the student's read-only view of their paper. It is **open** when the conditions of section 6 hold.

## 3. Decisions

| #   | Decision                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Staff who may review a paper are exactly those who manage the exam today: any administrator, the exam's **assigned** teacher (`teacherId`, not `createdBy`), and a senior teacher of the exam's department. A spectator sees the same, read only. |
| R2  | **Parents see the final score only**, as today. They never read a paper, the questions or the key.                                                                                                                                                |
| R3  | Questions are shown in the **teacher's order** (the order of `content/questions`), not the student's shuffled order.                                                                                                                              |
| R4  | Papers are **kept as long as the exam record exists**. They go only when the exam, the student or the institution is deleted (section 9).                                                                                                         |
| R5  | A student's review shows each question (with its picture), the option or options they chose, and the result: **Correct**, **Incorrect** or **Not answered**. It never shows the correct option or the points.                                     |
| R6  | A multiple-answer question that is only partly right shows **Incorrect**.                                                                                                                                                                         |
| R7  | A question left blank shows **Not answered** and counts as incorrect.                                                                                                                                                                             |
| R8  | On a partial-credit exam, when any incorrect question earned points, the review adds one line: **"Some incorrect answers earned part marks."**                                                                                                    |
| R9  | When a teacher entered or changed the score by hand, the review says **"Your teacher changed this score."**                                                                                                                                       |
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
| R22 | The answer key **cannot change after Finalize** (fixes P-4).                                                                                                                                                                                      |

## 4. Data model

### 4.1 New: `exams/{examId}/papers/{studentUid}`

```ts
// src/types/exams.ts
export type ExamQuestionResult = "correct" | "incorrect" | "unanswered";

export type ExamPaperDocument = {
  institutionId: string;
  studentId: string;
  studentName: string;
  classId: string;
  /** Question id -> the option ids chosen, copied from the attempt. At most EXAM_LIMITS.maxQuestions keys. */
  answers: Record<string, string[]>;
  /** Question id -> the result, worked out with the key at keyRevision (R5–R7). One key per question of the exam. */
  results: Record<string, ExamQuestionResult>;
  /** True when some incorrect question earned points under partial credit (R8). */
  partialMarks: boolean;
  keyRevision: number;
  writtenBy: string;
  writtenAt: Timestamp;
};
```

- **Written with the grade.** Every write of an automatic grade from an attempt (`gradeAttempts`, `regradeStudent`) also sets the paper in the same batch or transaction. The results come from `scoreAttempt` / `scoreQuestion` (`src/lib/examScoring.ts`): `correct` when `QuestionScore.correct`, `unanswered` when `!answered`, otherwise `incorrect`. `partialMarks` is true when some question has `!correct && earned > 0`.
- **A manual score** (`saveManualGrade`) does not change the paper: the paper records what the student chose and how it compares with the key; the grade records the score (R9).
- **A manual score for a student with no attempt** writes no paper (R10).
- **Re-grading after a key fix** rewrites the paper with the new `results` and `keyRevision`, exactly as it rewrites the grade.
- **Size:** about 30 bytes per question for `answers` and 15 for `results`. A 100-question paper is under 6 KB.
- **The batch limit:** a grading batch writes the grade, the paper, sometimes a `results` entry, and one audit entry. `STUDENTS_PER_BATCH` in `examGrading.ts` drops from 200 to **150** (3 writes × 150 + 1 < 500).
- **A pure builder** `paperFields(...)` goes in `src/lib/examGradingLogic.ts` beside `autoGradeFields`, so the app and the rules tests build the same document.

### 4.2 Exam document: two new fields

| Field        | Type    | Meaning                                                                                                                                                                   |
| ------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `review`     | boolean | Students may review their papers (R11). `true` on every new online exam (R12). Absent on an exam from before this feature, which means off.                               |
| `papersKept` | boolean | Written `true` by Finalize after every paper is in place (section 5.3). An exam finalized before this feature lacks it, which is how the rules refuse R14's switch (R16). |

`ExamDocument` in `src/types/exams.ts` and `isValidOnlineExam` gain both keys.

### 4.3 What does not change

- `grades/{studentUid}`: same shape, same rules. The parent reads it as today (R2, R20).
- `attempts/{studentUid}`: same; still deleted by Finalize (EXAMS_FEATURE_SPEC §3 row 12, now with the papers kept).
- `content/questions`, `content/images_{n}`: same documents; only their read rules gain a clause (section 7).

## 5. Writing the papers

### 5.1 At grading

As section 4.1. The results page already reads the questions, the key and the attempts it grades (`loadResultsData`, `src/lib/examResultsData.ts`), so the paper costs **one write per student** and no read.

### 5.2 Exams graded before this feature

An exam graded but not finalized before this feature has grades and attempts but no papers. When the results page opens and the exam is not finalized, it counts the papers (`getCountFromServer`, one read) and, if there are fewer papers than attempts graded from an attempt, writes the missing ones from the attempts (reading them, one read each, as a re-grade run does). No score changes.

### 5.3 At Finalize

`finalizeExam` already reads every attempt. Before it writes the exam's `finalized` status it:

1. writes a paper for every graded attempt that has none (normally none, after 5.1 and 5.2);
2. then, in the batch that sets `status: 'finalized'`, also sets `papersKept: true`;
3. then deletes the attempts, as today.

If step 1 fails, Finalize stops before anything is deleted. The Finalize dialog's text changes from "removes the student attempts (the answers each student gave)" to say the answers are kept as papers.

### 5.4 Lock the key after Finalize (R22)

`private/key` create and update also require the exam's status not to be `finalized`. The builder already refuses edits on a finalized exam; the rule makes it hold.

## 6. When a student's review is open

All of these, checked by the rules (section 7) and mirrored by a pure `reviewOpen(...)` in a new `src/lib/examReview.ts`:

1. the exam has `review == true`;
2. the student has a grade, `grades/{studentUid}`, and its `releaseAt` is a time that has passed: the score has been released, under any of the three release modes (`releaseAtFor`, `src/lib/examRelease.ts`);
3. the time is at least `closesAt` + 120 minutes, the longest extra time (`EXAM_LIMITS.maxExtraMinutes`), so nobody can still be sitting it.

Why condition 3: with release mode "as soon as graded", **Grade now** can release a score before the window closes (`gradeNowState` does not look at the phase), and a student with extra time may sit until `closesAt` + their extra minutes.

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
  - delete: `examStaffMay(...)` (the cascades of section 9).
- **`content/questions` and `content/images_{n}` read:** add `|| examReviewOpenFor(institutionId, examId, examData(institutionId, examId))`. A student with a hand-entered score (R10) passes too, because the clause keys on the grade, not the attempt. A student who changed class since still passes, for the same reason.
- **`private/key`:** read unchanged (never a student or parent; the pin in `examRules.test.ts` stays). Create and update add `examData(...).status != 'finalized'` (R22).
- **The exam document:**
  - `isValidOnlineExam`: `review` and `papersKept` allowed, both bool.
  - `isValidNewOnlineExam`: `review == true`, no `papersKept`.
  - `isValidExamUpdate`: `review` never goes from `true` to anything else (R12); `papersKept` only from absent to `true`, and only in the update that finalizes; a finalized exam may change only `releaseAt`, or `review` from off to on **when `papersKept == true`** (R14, R16).
  - **The update that finalizes must carry `papersKept: true`.** So a browser still running the previous version of the app, which would delete the attempts without writing papers, cannot finalize: its Finalize is refused before any attempt is deleted, because it writes the status first.
  - The status graph is unchanged.
- **Old app versions after the deploy:** a browser on the previous version cannot create an online exam (no `review`) or finalize one, until it loads the new version. Its grading still works but writes no papers; the backfill (5.2) and Finalize (5.3) write them later.

**Rule reads** (each `get`/`exists` is a billed read; repeated `get`s of one document in one request count once): the papers read costs `me()`, the exam and the grade, so 3 at most besides the paper itself; the questions read the same.

## 8. Screens

### 8.1 Staff: a student's paper

- **Route:** `/dashboard/list/exams/:examId/results/:studentId` (lazy, in `src/routes/academicRoutes.tsx` and `src/routes/lazyPages.ts`), for exam staff and spectators. Others are refused before any private read, as the results page does (`loadResultsData`'s `refuse`).
- **Entry:** a **View paper** button on each row of the results table and each card on a phone (`ResultsTable.tsx`), for students with a paper or an attempt. 44 px on a phone.
- **Data:** the questions, key and grade the results page already loaded (passed on or re-read once), plus the paper (1 read). Before grading, the attempt (1 read) is shown with "Not graded yet" and no results.
- **Content, in the teacher's order (R3):**
  - a header: the student's name, class, score / maximum and percentage, method (automatic, entered or changed by a teacher, with the reason), submit time and reason;
  - a summary line: "N correct, N incorrect, N not answered";
  - for each question: number, text, picture (with its alt text), the options as a list, each marked **Chosen**, **Correct answer**, or both; the result word; "Points: earned / points" (worked out with `scoreQuestion` from the paper's answers and the key);
  - the **activity summary**: the totals (times away, time away, longest time away, other actions, fast answers, the Review mark) and the **timeline** (up to 50 entries) from `grade.integrity`, reusing the words of `ActivityTimelineDialog` (`EXAM_ACTIVITY_KIND_LABELS`).
- **Actions:** **Download PDF** (8.2), **Previous / Next student**, **Back to results**. Nothing to change, so a spectator sees the same screen.
- **No paper:** "This student's answers were not kept: the exam was finalized before papers were saved." (exam finalized without `papersKept`), or "Score entered by a teacher; this student did not sit the exam online." (R10).

### 8.2 Staff: PDFs

- Built with the app's lazy `@react-pdf/renderer` and shown in `PdfViewerModal` (`src/components/reports/PdfViewerModal.tsx`), as `RubricPDF`, `ReportCardPDF` and `GridsheetPDF` are. No new dependency, nothing loaded until asked.
- **One student (R18):** the content of 8.1, a page header with the exam title, class, subject and date, and the student's name on every page; the file name `<exam title> - <student name>.pdf`.
- **The class (R18, R19):** from the results page's **More** menu, **Download all papers (PDF)**:
  - a **cover page**: the exam's title, class, subject, date and teacher; the average, minimum and maximum and the number graded (`classStats`, `src/lib/examStats.ts`); the question difficulty table (the `DifficultyTable` figures: `questionStats` after Finalize, else computed from the papers);
  - then each student in name order, each starting on a new page, as the one-student PDF;
  - reads: the papers subcollection, one read each, and the picture packs once.
- Pictures come from the image packs, embedded at their stored size, each with its alt text under it.

### 8.3 Staff: turning review on (R14, R16)

- **Exam form** (`src/components/forms/exam/OnlineExamFields.tsx`): for a new exam or one with review on, the fixed note of R13, no control.
- **Results page toolbar** (`ResultsToolbar.tsx`), for an exam with review off: a **Turn on review** button (in **More** on a phone), with a confirmation: "Students will be able to see each question, what they chose and whether it was correct, once their score is released. This cannot be turned off." It writes `review: true` and an `exam_edit` audit entry.
- **Disabled** for an exam finalized without `papersKept`, with the reason as its tooltip and visible text: "This exam was finalized before answers were kept, so there is nothing to review."
- A spectator sees neither.

### 8.4 Student: reviewing a paper

- **Route:** `/dashboard/list/exams/:examId/review`, students only.
- **Entries:** a **Review your paper** button on the finished screen (`ExamFinishedScreen.tsx`) and a **Review** action on the student's Exams list row and card (`StudentExamList.tsx`, `examStudentRows.ts`), shown when `reviewOpen` holds. When the score is released but the review is not open yet: "You can review your paper from <date, time>." in Jamaica time (`examDateTime.ts`). When the exam has review off: nothing.
- **Data:** the grade (already read for the score), the paper (1 read), the questions (1 read) and the picture packs the questions use.
- **Content, in the teacher's order:**
  - the score, maximum and percentage, and the teacher's comment, as on the finished screen;
  - R9's line when the grade's `method` is `manual` and there is a paper; R8's line when `partialMarks`;
  - a summary line, "N correct, N incorrect, N not answered", and a **Show only incorrect and not answered** filter;
  - for each question: number, text, picture, the options as a list with the chosen ones marked **Your answer**, and the result: **Correct**, **Incorrect** or **Not answered**.
  - Never the correct option, never the points (R5).
- **R10:** a grade with no paper shows the questions only, with "Your score was entered by your teacher." and no results.
- **Parents:** no route, no button (R2).

## 9. Deleting and keeping

- **Deleting an exam:** `EXAM_SUBCOLLECTIONS` in `src/lib/examDeleteLogic.ts` gains `papers`; the counts and the warning in `examDeleteSummary` mention papers.
- **Deleting a student:** `STUDENT_EXAM_RECORDS` in `src/lib/deleteUserData.ts` gains `{ collection: 'papers', label: 'exam papers' }`; `studentExamRecords.ts` finds them like the others (and has the same limit for classes the student has left, ISSUES_AND_GAPS).
- **Deleting an institution:** the tree in `scripts/deleteInstitutionLogic.mjs` gains `exams.papers`, and its tests.
- **Retention (R4, R21):** `docs/compliance/PRIVACY_NOTICE.md` §9 gets a row for exam papers, "kept as long as the exam record exists"; `COMPLIANCE_REVIEW.md` notes it.

## 10. Cost (Spark)

| Action                                   | Reads                                                                                                                   | Writes                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Grading, per student                     | 0 more                                                                                                                  | +1 (the paper)                                                  |
| Backfill for an exam graded before (5.2) | 1 count, then 1 per attempt without a paper                                                                             | 1 per paper                                                     |
| Finalize                                 | as today                                                                                                                | +1 per missing paper (usually 0), the exam update gains a field |
| Staff, one paper                         | 1 (the paper or attempt) + up to 3 rule reads                                                                           | 0                                                               |
| Staff, class PDF                         | 1 per student + the picture packs                                                                                       | 0                                                               |
| Student review                           | about 2–3 documents (the paper, the questions, the grade if not cached) + about 3 rule reads each, + 1 per picture pack | 0                                                               |
| Turn on review                           | 0                                                                                                                       | 2 (exam, audit)                                                 |

A class of 35 where each student opens the review twice uses about 500 reads against 50,000 a day. The extra grading writes are 35 against 20,000. Storage is about 1–6 KB a student an exam: 1,000 students and 40 exams a year come to well under 100 MB a year against 1 GiB.

`examDayBudget.ts` / `examDayLoad.ts`: the writes per student of a sitting gain the paper (+1), so the publish guard's estimate stays honest; update EXAMS_FEATURE_SPEC §9's table.

## 11. Accessibility

- Results and choices are words and icons, never colour alone (WCAG 1.4.1): "Correct", "Incorrect", "Not answered", "Your answer", "Chosen", "Correct answer".
- Options are a read-only list (`<ul>`), not disabled inputs, so they keep their contrast and are read in order.
- Each question has a heading (`h2`/`h3`) with its number, so a screen reader can jump between questions; the summary sits above them.
- The filter is a real toggle button with `aria-pressed`, and the count it leaves is announced politely.
- Pictures keep their alt text; a decorative picture stays hidden.
- 44 px targets below `md`; the paper is one column on a phone.
- PDFs: real text (not images), the alt text printed under each picture, a heading per question.

## 12. Documentation changes

- **EXAMS_FEATURE_SPEC.md:**
  - §3 row 9 ("What students see afterwards: score only"): replaced by a pointer to this spec;
  - §3 row 12 and §6.8: Finalize keeps the papers;
  - §4.5 "After submitting", §4.6 (parents unchanged), §5 (the papers collection, the two fields), §7 (the rules), §9 (costs), §11 (the access table: a review row).
- **EXAM_IMAGES_AND_INTEGRITY_SPEC.md:** the activity summary now also appears on the staff paper and PDF.
- **docs/firebase/firebase-rules.md:** the papers rule, the questions clause, the key lock.
- **docs/guides/USER_GUIDE.md:** staff (View paper, the PDFs, Turn on review) and student (Review your paper).
- **docs/ISSUES_AND_GAPS.md:** papers of exams finalized before this feature are lost; the student-deletion limit applies to papers.
- **Compliance:** section 9.
- **CHANGELOG.md:** under Unreleased, per pull request.

## 13. Pull requests

Rules and code ship together each time: the owner deploys the rules (`firebase deploy --only firestore:rules`) when the pull request merges. Ask about the version bump before each.

1. **PR A: keep the papers, and the staff paper view.** Urgent: until it ships, pressing Finalize loses the papers.
   - `papers/{studentUid}` written at grading, re-grade, the backfill (5.2) and Finalize (5.3); `papersKept`; the key lock (R22).
   - The staff paper screen (8.1) without the PDF; View paper on the results page.
   - Deleting: the exam cascade, the student and the institution (section 9).
   - Rules, the rules tests and the pins; the Finalize dialog text; the Privacy Notice row.
2. **PR B: the PDFs.** One student and the whole class, with the cover page (8.2).
3. **PR C: student review.**
   - `review` on the exam (new exams on), the form note, Turn on review (8.3).
   - The rules clause for the questions, pictures and papers (section 7); the student screen and entries (8.4).
   - The EXAMS_FEATURE_SPEC edits of section 12; USER_GUIDE; a tour step for the results page and for the student review where tours exist.

## 14. Tests

- **Unit:**
  - `paperFields`: results for single, multiple, partial-credit, blank and invalid-option answers; `partialMarks`.
  - `reviewOpen`: each condition and the 120-minute edge.
  - The class PDF's ordering and cover figures; the student review's lines (R8, R9, R10).
- **Rules** (`rules-tests/examPapers.rules.test.ts`, and additions to `examDocument`, `examAttempts`):
  - papers: staff, spectator and the own student (only when open) read; another student, a parent and staff of another exam are refused; shape checks; no write after Finalize;
  - questions and packs: a student reads after review opens, not before, not with review off, not without a released grade; a parent never;
  - key: never a student or parent; no write after Finalize;
  - exam: a new exam needs `review == true`; `review` never turns off; a finalized exam may turn it on only with `papersKept`.
- **Source pins:** `examRules.test.ts` keeps "never isParent" on the questions, key and papers.
- **e2e:** extend `e2e/19-exams.spec.ts` (sit, grade, finalize, staff View paper, student review). It uses the production Firebase project: run only that spec, and only with the owner's OK.

## 15. Not in scope

- Parents reading papers (R2).
- Showing the correct option or the points to students (R5).
- Short-answer and other non-multiple-choice categories (they are not built).
- Turning review off (R12).
