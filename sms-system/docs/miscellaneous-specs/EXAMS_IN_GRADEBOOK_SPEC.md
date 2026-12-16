# Exams in the Gradebook: Spec

> **Status (2026-12-15): being built.** EG-A1 (v2.106.2) and EG-A2 (v2.107.0) shipped; EG-B1 is in progress (section 11). Asked for by [GROUP_WORK_SPEC.md](GROUP_WORK_SPEC.md) decision GW19: a separate, smaller spec, shipped before Group Work W3 (group grading).
> **Base:** written against app v2.106.1.
> **Review 2026-12-15:** checked against the code. Added EG13 to EG16 (owner: warn before a subject's report card switches to the Gradebook, offer only empty columns, no Delete on exam columns, an Excused mark) and EG17 to EG20 (proposed: who may update exam results, fixed column ids, what a column edit may change, what an exam edit does to its column). Fixed the claim that the results rules need no change (section 7), and added the sync's update path (section 5) and the known limits (section 12).
> **Second review 2026-12-15:** EG16 rewritten (owner: Excused only for exams in the Exams column, kept in its own record, not on the grade); EG2 and EG9 now define a missed exam as no attempt once the exam has closed; schedule-only exams choose on the exam form (3.2); a warning before deleting an "exam deleted" column (EG12); audit entries for Excused (5); EG21 added (proposed: rescaled scores round to one decimal place).
> **Scope of this document:** letting an exam's scores reach the Gradebook in one of three ways the teacher chooses, so a subject graded in the Gradebook counts its exams on the report card. It covers the decisions, what teachers see, the data, when scores move, the rules, the free-tier cost and the pull requests that build it.

## 1. Context

A teacher who grades a subject in the Gradebook can't count the class's online exams there. The exam's scores reach `results`, but the Gradebook doesn't show them, and the report card leaves them out.

### 1.1 What the app does today

| Piece                      | File                                                                                                                                                  | What it does                                                                                                                                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Releasing an exam's scores | `src/lib/examGrading.ts` (`addResult`), `src/lib/examGradingLogic.ts` (`resultFieldsFor`), [EXAMS_FEATURE_SPEC.md](EXAMS_FEATURE_SPEC.md) 5.7 and 6.7 | Once a score is released, a staff browser writes it to `results` as `exam_{examId}_{studentUid}`, with `assessmentType: 'exam'`, `examId`, the exam's title as `assessmentName`, and no `gradebookColumnId`. A later re-grade **updates** only `studentName`, `score` and `maxScore`.                     |
| The Gradebook              | `src/lib/gradebookSave.ts` (`loadGradebookData`)                                                                                                      | Reads every result for the class, subject and term, then keeps only those with a `gradebookColumnId`. Exam scores are read and dropped.                                                                                                                                                                   |
| Columns                    | `gradebooks/{classId}_{subjectId}_{termId}/columns/{id}`                                                                                              | `label`, `assessmentType`, `maxScore`, `columnWeight` (0 to 100), `order`, `date`. Any teacher or above may make a column; its maker or an admin may delete it.                                                                                                                                           |
| Editing a column           | `gradebookSave.ts` (`saveGradebookChanges`)                                                                                                           | Changing a column's out-of rescales every result in it; changing its weight rewrites `columnWeight` on every result in it.                                                                                                                                                                                |
| Deleting a column          | `gradebookSave.ts` (`deleteGradebookColumn`)                                                                                                          | Deletes the column **and every result in it**, with a `results_edit` audit entry.                                                                                                                                                                                                                         |
| Report cards               | `src/lib/generateReportCard.ts`                                                                                                                       | A subject with **any** result marked `source: 'gradebook'` is graded from Gradebook results only, as the sum of score / max × the result's `columnWeight`, and generation refuses until the column weights total 100. Any other subject uses the Course Work and Exam split, where exam results do count. |
| The Results page           | `src/scenes/(dashboard)/list/results/index.tsx`                                                                                                       | Leaves out every result with a `gradebookColumnId`.                                                                                                                                                                                                                                                       |
| Assignments                | `src/lib/gradebookConversion.ts`, [ASSIGNMENTS_FEATURE_SPEC.md](ASSIGNMENTS_FEATURE_SPEC.md) 4.5                                                      | Already reach the Gradebook: an assignment made with **Add to Gradebook** writes its grades into a column, and **Convert to Gradebook** moves an existing assignment's grades into one, rescaled with `rescaleScore` (`src/lib/gradebookRescale.ts`).                                                     |
| Exam rules                 | `firestore.rules` (`isValidOnlineExam`, `isValidExamUpdate`, `isValidExamGrade`)                                                                      | An online exam's fields are listed exactly (`hasOnly`), and a finalized exam may only change `releaseAt` and `review`. A schedule-only exam isn't checked field by field. Grades have a fixed shape.                                                                                                      |
| Results rules              | `firestore.rules` (`match /results/{resultId}`)                                                                                                       | A regular teacher may create a result with their own `teacherId` for a subject they teach, and may **update only a result they wrote**. Senior teachers of the department and admins may update any.                                                                                                      |

So exam scores count on a report card only when the subject doesn't use the Gradebook. Once it does, they are silently left out.

## 2. Decisions

The owner made EG1 to EG7 and EG13 to EG16 on 2026-12-15. EG8 to EG12 and EG17 to EG21 are design defaults this spec proposes; they stand unless changed in review.

| #    | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EG1  | The teacher chooses on the **exam form**, in a **Gradebook** section with four choices: **Not in the Gradebook**, **An existing column** (the teacher picks it), **Its own column** (the app makes it) and **The Exams column** (one column per class, subject and term holding each student's average of every exam that uses it). Exams made before this get a **Put in Gradebook** action.                                                                                                                                                                     |
| EG2  | In the Exams column, an exam a student **missed** counts as **0**: the student has no attempt once the exam has closed, unless excused (EG16). An attempt that is still ungraded doesn't count yet; it counts with its score once graded (expired attempts are graded, as today).                                                                                                                                                                                                                                                                                 |
| EG3  | When the app makes a column (its own column, or the Exams column the first time), the form asks for its **weight**, default 0, with the Gradebook's "over 100%" warning. Report cards still refuse until the weights total 100.                                                                                                                                                                                                                                                                                                                                   |
| EG4  | A cell filled by an online exam is **read-only** in the Gradebook, marked **Exam**. Scores change on the exam (override or re-grade), which updates the Gradebook.                                                                                                                                                                                                                                                                                                                                                                                                |
| EG5  | The choice may **change until the term is completed**. The app moves or removes the scores and says first what will change. Leaving the Gradebook keeps the scores as plain exam results.                                                                                                                                                                                                                                                                                                                                                                         |
| EG6  | **Schedule-only exams** can join too. They have no scores in the app, so they link or make an empty column whose marks are typed in the Gradebook as today; those cells stay editable.                                                                                                                                                                                                                                                                                                                                                                            |
| EG7  | The spec ships alone, as documentation with no version bump; the code follows in its own pull requests (section 11).                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| EG8  | The **Exams column is out of 100**. A student's mark is the mean of their exam percentages: for each exam that counts (EG9), score / max × 100, with 0 for a missed exam (EG2), divided by the number of those exams, rounded to one decimal place.                                                                                                                                                                                                                                                                                                               |
| EG9  | An exam's **released** scores count toward the Exams column as they arrive. A student with no score counts **0 (missed) once the exam is finalized** (owner, 2026-12-15, in EG-B1; first written as "once it has closed"): before Finalize the app can't tell a missed exam from an ungraded or unreleased attempt without reading every exam's attempts, and Finalize means every attempt is graded and released. An exam a student is excused from (EG16) doesn't count for that student. A student no longer in the class is never counted as missing an exam. |
| EG10 | Schedule-only exams offer **An existing column** and **Its own column** only; with no scores in the app there is nothing to average.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| EG11 | A column the app made for an exam is **deleted** when the exam leaves it, if it holds no other scores. An existing column the teacher picked is never deleted.                                                                                                                                                                                                                                                                                                                                                                                                    |
| EG12 | **Deleting an exam** keeps its results (as today, EXAMS_FEATURE_SPEC 6.9) and their Gradebook fields, so the Gradebook and report card keep the marks. Its own column stays, marked "exam deleted", and can then be deleted from the Gradebook as any column can; Delete warns first that the exam's scores are deleted with it and can't be written again. An exam in the Exams column is dropped: the averages are recomputed without it, and its scores stay plain exam results (owner, 2026-12-15, EG-B1). As built (EG-A2): a picked column that may hold the exam's scores is marked the same way, a draft's picked column just loses its mark, and while the column holds the exam's scores only an administrator may delete it (only an administrator deletes an exam's entries, EG17).                                                                                                                                                                                                       |
| EG13 | When a choice would give a subject its **first** Gradebook result, the form warns and asks the teacher to confirm: "**{Subject}** in **{Class}** isn't graded in the Gradebook yet. Once this exam's scores are in a column, its report card counts only Gradebook columns, and won't generate until their weights total 100%." (owner)                                                                                                                                                                                                                           |
| EG14 | **An existing column** offers only **empty** columns: none holding a typed score, an assignment's grades or another exam's scores. (owner)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| EG15 | The Gradebook doesn't offer **Delete** on an exam's column (its own column, a picked column while an exam uses it, or the Exams column while any exam uses it). The teacher changes the exam's Gradebook choice instead, which keeps the scores (EG5). (owner)                                                                                                                                                                                                                                                                                                    |
| EG16 | For an exam in **the Exams column**, a teacher may mark a student **Excused** on the exam's results screen, for a student with no attempt (ill, or joined the class later). The exam then doesn't count in that student's average. The mark is its own record (4.3), not a grade, so grading, statistics and Finalize don't change. It can be removed until the term is completed. An exam in its own or a picked column has no Excused mark: an empty cell counts as 0 on the report card, so the teacher gives the student a score by override instead. (owner) |
| EG17 | **Exam results may be updated by any teacher of the subject.** A sync, a change of choice or an average recompute may be run by a teacher who didn't write the result first. The results rules let a regular teacher of the subject update a result that has `examId`, or an `examsavg_` id, when only the score fields and Gradebook fields change and `teacherId` stays.                                                                                                                                                                                        |
| EG18 | **Fixed column ids:** the Exams column is `exams_average`, and an exam's own column is `exam_{examId}`, each made with a create-only write. Two teachers saving at once can't make two.                                                                                                                                                                                                                                                                                                                                                                           |
| EG19 | **Editing an exam's column in the Gradebook:** the label and weight may change, as today. The out-of can't: the Exams column is always out of 100, and an online exam's own column follows the exam's total points. A schedule-only exam's own column is an ordinary column.                                                                                                                                                                                                                                                                                      |
| EG20 | **Editing an exam after its choice:** an online exam's own column is made when the exam is published, and its out-of follows `totalPoints` until the first score is synced. Changing the exam's class, subject or term before any score is synced moves its own column to the new gradebook, or clears a picked column (the form says so); after a score is synced, they can't change.                                                                                                                                                                            |
| EG21 | **Rounding:** a score rescaled into a column (an existing column with a different out-of) is stored to one decimal place, as the Exams average is (EG8). `rescaleScore` doesn't round today, so the sync rounds its result.                                                                                                                                                                                                                                                                                                                                       |

## 3. What teachers see

### 3.1 The exam form

A **Gradebook** section, after the grading and release settings:

- **Not in the Gradebook** (the default, as today).
- **An existing column:** a list of the class, subject and term's **empty** columns (EG14), each with its out-of and weight. If the column's out-of differs from the exam's total points, the form says scores will be rescaled ("A score of 18 out of 20 becomes 45 out of 50"). With none empty, it says so and suggests **Its own column**.
- **Its own column:** the column is named after the exam's title (a schedule-only exam without a title uses "{Subject} exam, {date}"), out of its total points (an online exam) or an out-of the teacher enters (a schedule-only exam), with the **weight** (EG3).
- **The Exams column:** joins the class, subject and term's Exams column. If there is none yet, the form asks for its weight (EG3); otherwise it shows the current weight and how many exams use it.

Until the class, subject and term are chosen, the section asks for them. When the choice would give the subject its first Gradebook result, the EG13 warning shows and Save waits until the teacher ticks **I understand** under it.

The rescale note shows once the exam has questions (a new exam's total points are 0 until then). A column holding any score is never offered, nor a column an assignment is graded into: for an administrator any assignment's, for a teacher their own (the rules let a teacher list only their own assignments). The assignment form never offers an exam's column (added in EG-A2).

**The Exams column** came in EG-B1: the column is made at publish by the first exam to use it, out of 100, with the weight the form asked for; once it exists the form shows its weight and how many exams use it.

In EG-A2 (online exams) the choice can be set or changed only while the exam is a draft; a published exam shows it read-only until EG-C. **Its own column** is made when the exam is published, so the form keeps its weight on the exam (`gradebookWeight`) until then.

### 3.2 Exams made before this, and changing the choice

- For an **online exam**, the exam's results screen gets **Put in Gradebook** while the exam is in no column, and **Change Gradebook choice** once it is.
- A **schedule-only exam** has no results screen and no scores in the app, so its choice is made and changed on the exam form; changing it moves no scores. Its own column is deleted only if it holds no typed marks (EG11); otherwise it stays as an ordinary column.
- Both open the same four choices, with the EG13 warning where it applies. Before saving, a summary says what will happen, for example "23 scores move from **Unit test** to the **Exams** column. **Unit test** is deleted, as no other scores use it."
- Both are closed once the term is completed (EG5), with the reason shown.
- For an exam in the Exams column, the results screen also lists students with no attempt, each with **Mark excused** or **Remove excused** (EG16).

### 3.3 The Gradebook page

- An exam's column shows **Exam** (or **Exams average**) under its heading, and links to the exam's results.
- Cells filled by an online exam are read-only (EG4): focusing one says "Change this score on the exam". Arrow keys still move through them, so a keyboard user can read them; typing does nothing and says why. A schedule-only exam's cells stay editable (EG6).
- The column menu offers no **Delete** on an exam's column (EG15), and its edit dialog locks the out-of (EG19).
- The **Exams** column shows the averages, read-only, and a **Details** button listing each exam with the student's percentage, the 0 for a missed exam, "Excused" where it applies, and "Not graded yet" for an ungraded attempt.
- A student with no counted exam yet shows a blank cell, as any empty cell does.

### 3.4 Students and parents

Nothing new: they already see released exam scores, and see an Excused mark on the exam once its scores are released, where a missed exam would show. Report cards now count exams in subjects graded in the Gradebook.

### 3.5 The Results page

An exam's scores leave the Results page once they are in a column, because the page leaves out Gradebook results, as it does for assignments. They show in the Gradebook and on the exam's results screen instead.

## 4. Data

### 4.1 The exam: `institutions/{i}/exams/{examId}`

| Field               | Type                                                    | Notes                                                                                 |
| ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `gradebookMode`     | `'none' \| 'column' \| 'own_column' \| 'exams_average'` | Optional; absent means `'none'`. `'exams_average'` only when `online` is true (EG10). |
| `gradebookColumnId` | string                                                  | Required unless the mode is `'none'`: the column the scores go to.                    |
| `gradebookWeight` | integer, 0 to 100 | Optional, for `'own_column'` only: the weight its column is made with at publish (EG3, EG20; added in EG-A2). |

### 4.2 The column: `gradebooks/{classId}_{subjectId}_{termId}/columns/{id}`

| Field            | Type                               | Notes                                                                                                                                                       |
| ---------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id               | `exams_average` or `exam_{examId}` | Fixed ids for the Exams column and an own column (EG18); a picked column keeps its own id.                                                                  |
| `examId`         | string                             | Optional. Set on any column an exam uses, its own or a picked one, so the Gradebook knows an exam column before its first score arrives (changed in EG-A1). |
| `examsAverage`   | `true`                             | Optional. Marks the Exams column.                                                                                                                           |
| `examDeleted` | `true` | Optional. Set when the exam that used the column is deleted (EG12, added in EG-A2): the Gradebook shows **Exam deleted** and offers Delete again, to an administrator while the column holds the exam's scores. |
| `assessmentType` | `'exam'`                           | Existing field, set to `'exam'` on both kinds.                                                                                                              |

### 4.3 Excused marks: `institutions/{i}/exams/{examId}/excused/{studentUid}`

| Field                        | Type      | Notes                             |
| ---------------------------- | --------- | --------------------------------- |
| `institutionId`              | string    | As every document has.            |
| `studentId`                  | string    | The document id.                  |
| `excusedBy`, `excusedByName` | string    | Who marked it.                    |
| `excusedAt`                  | timestamp | Server time.                      |
| `reason`                     | string    | Optional, at most 200 characters. |

Only for an exam whose `gradebookMode` is `'exams_average'`. Removing the mark deletes the record. Grades are untouched.

### 4.4 Results: `institutions/{i}/results/{id}`

- **An existing column or its own column:** the exam's own entry `exam_{examId}_{studentUid}` gains `gradebookColumnId`, `columnWeight` and `source: 'gradebook'`, and its `score` and `maxScore` become the column's (rescaled with `rescaleScore` when the out-of differs). It keeps `examId` and its title as `assessmentName`; the Gradebook reads labels from columns, not from `assessmentName`.
- **The Exams column:** each exam's entries stay plain exam results. One more entry per student, `examsavg_{gradebookId}_{studentUid}`, holds the average (EG8): `score` (0 to 100), `maxScore: 100`, `gradebookColumnId: 'exams_average'`, `columnWeight`, `source: 'gradebook'`, `assessmentType: 'exam'`, and the class, subject, term, student and teacher fields every result has.
- A cell's read-only state comes from the result: `examId` present, or an `examsavg_` id.

## 5. When scores move

1. **Release and sync, as today** (`examGrading.ts`): when a score is written to `results`, it is written with the exam's Gradebook fields (4.4), on **both** paths: a first write sets them, and an update (a re-grade or override, `resultFieldsFor` with `update: true`) writes the column's out-of and the rescaled score and keeps the Gradebook fields. One extra read per sync: the column, for its out-of and weight.
2. **Re-grade and override** therefore update the column, so the Gradebook follows (EG4).
3. **The Exams column** is recomputed for the class, subject and term at each sync of an exam that uses it, when an exam joins or leaves it, and when an Excused mark changes. The app reads the class's results once (the query the Gradebook already makes), the class roster, and the counted exams' `excused` records, then writes each student's average where it changed.
4. **A column's weight changes** in the Gradebook as today: the save updates `columnWeight` on every linked result, exam entries and averages included.
5. **Changing the choice** (EG5): in one flow, in batches of up to 400 writes:
   - from a column: the exam's entries lose their Gradebook fields and get back the exam's score and out-of; the app's own column is deleted if nothing else uses it (EG11);
   - to a column: as in step 1, for every synced entry;
   - into or out of the Exams column: its averages are recomputed (step 3);
   - one `exam_edit` audit entry names the exam, the old and new choice, and how many scores moved.
6. **Marking or removing Excused** writes or deletes the record, recomputes that student's average, and adds an `exam_edit` audit entry naming the exam and the student.
7. **Editing the exam** follows EG20.

## 6. Report cards

No formula changes. A subject graded in the Gradebook now has its exam columns and the Exams column among its Gradebook results, so exams count. A subject not yet graded in the Gradebook switches to it with the exam's first score in a column, which is why the form warns (EG13). Add the code comment and the user-guide line the BACKLOG asks for ("Say why the report card ignores other results").

## 7. Firestore rules

- **Exams:** `isValidOnlineExam` allows `gradebookMode` and `gradebookColumnId`, with their types and the `'exams_average'`-needs-online rule. `isValidExamUpdate` lets a finalized exam change those two fields too (EG5 runs after Finalize). A schedule-only exam isn't checked field by field today; that stays.
- **Excused marks:** a new `match /exams/{examId}/excused/{studentUid}`. Staff who may grade the exam may create and delete it while the exam's `gradebookMode` is `'exams_average'`, with the fields of 4.3 (`hasOnly`), `excusedBy` their own uid and `excusedAt` the request time; no update. Staff read it; a student reads their own and a linked parent their child's, as for grades. Grades and `isValidExamGrade` don't change.
- **Results:** the update rule adds EG17's clause: a regular teacher of the subject may update a result with `examId` or an `examsavg_` id, changing only `score`, `maxScore`, `studentName`, `gradebookColumnId`, `columnWeight` and `source`, with `teacherId` unchanged. Creating an `examsavg_` entry uses the existing create rule.
- **Columns:** no change. The fixed ids (EG18) are made with a create-only write; read-only cells (EG4), no Delete (EG15) and the locked out-of (EG19) are kept by the app and pinned by tests, since the rules can't tell a typed score from a sync.
- **Tests:** the new exam fields, the finalized change, an excused mark (made, read by the student and a parent, refused for a student and for an exam not in the Exams column), a co-teacher's update of an exam result (allowed) and of a typed result (refused), and a teacher of another subject refused.

## 8. Indexes

None. Every query is the Gradebook's existing equality query on class, subject and term, the exam's grades, or a document read. The BACKLOG item "Stop the Gradebook downloading results it discards" is closed by this spec: the Exams column needs that query's exam results, so it stays.

## 9. Free-tier cost (Spark: 50,000 reads, 20,000 writes and 20,000 deletes a day)

| Action                                   | Reads                                                                                                    | Writes and deletes                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Opening or saving an exam with a Gradebook choice | The class's columns, its Gradebook-graded assignments (two queries) and one count per column (one read each), for the empty-column list and the EG13 check; about the number of columns + 2 | The exam, plus a picked column's mark; the own column at publish |
| Deleting an exam with a column | — | + one column write (unmarked, or marked exam deleted) |
| A sync into a column                     | + 1 (the column)                                                                                         | Unchanged: one result per student                                              |
| A change to an Exams-column exam's released scores, Finalize, or deleting such an exam | + the Exams column (one read), the exams using it, the class's exam results and the roster (three queries; one student's results and no roster after a single score changes) | + one average per student whose mark changed |
| Marking a student excused                | The class's results (one query)                                                                          | One record, one audit entry, plus that student's average                       |
| Put in Gradebook, or changing the choice | The exam's results (one query) and the columns                                                           | One write per moved score, plus averages; one delete for an emptied own column |
| Opening the Gradebook                    | Unchanged                                                                                                | —                                                                              |

A class of 30 recomputing its Exams column costs about 3 queries and at most 30 writes, a few times a term. There are no listeners.

## 10. Roles

Those who may edit the exam (its teacher, a senior teacher of its department, an admin) choose its Gradebook column and mark students excused. The sync is done by whoever releases or opens the results, as today, and EG17 lets any teacher of the subject do it. The spectator sees the Gradebook read-only, as today.

## 11. Pull requests

| PR   | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Bump  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| EG-A | Split by the owner on 2026-12-15 into **EG-A1** (the rules, the data, the sync writing Gradebook fields on create and update, and read-only exam cells, no Delete and the locked out-of in the Gradebook; patch) and **EG-A2** (the exam form's choices, the column made at publish, `examId` on a picked column, the EG13 warning, freeing a deleted exam's column (EG12) and keeping assignments and exams out of each other's columns; minor), both for online exams only. As first planned: the rules (exam fields, EG17's results clause) and data; the exam form's choices **Not in the Gradebook**, **An existing column** (empty only) and **Its own column** for online exams, with the EG13 warning; fixed column ids; the sync writing Gradebook fields on create and update; read-only exam cells, no Delete and the locked out-of in the Gradebook. Rules deployed before merge. | minor |
| EG-B | Split by the owner on 2026-12-15 into **EG-B1** (the choice, the Exams column made at publish, and the averages recomputed after each change to an Exams-column exam's released scores, Finalize, or its delete; no rules change) and **EG-B2** (**Details** and **Mark excused** with its record and rules (EG16); rules deployed before merge). As first planned: the Exams column: the choice, the averages (EG8, EG9), **Details**, and **Mark excused** with its record and rules (EG16). Rules deployed before merge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | minor |
| EG-C | **Put in Gradebook** and **Change Gradebook choice** (EG5, EG11), exam edits after a choice (EG20), and schedule-only exams (EG6, EG10).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | minor |
| EG-D | USER_GUIDE (exams and the Gradebook), the tours, the report-card comment and the BACKLOG close-outs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | none  |

Group Work W3 follows, and sends group grades into Gradebook columns the same way.

### 11.1 Tests

- Unit: the average (EG8) with missed, excused and uncounted exams (EG9); rescaling and rounding on create and update (EG21); the empty-column filter; the EG13 check; the move plan for each change of choice.
- Rules: section 7.
- e2e: one online exam into its own column and into the Exams column, released and seen in the Gradebook, only with the owner's OK (the specs use the production quota).

### 11.2 Deploy order

Rules first, then merge, for EG-A1, EG-A2 (the `gradebookWeight` field), EG-B and any later PR that changes them.

## 12. Known limits

- **Extra classes on report cards.** A report card finds a subject's columns by the student's **home** class (`generateReportCard.ts`), so for a subject the student takes in an extra class, the weight check reads the wrong gradebook. This is true of every Gradebook column today, not only exam columns, and is left to its own fix.
- **Another teacher's ungraded assignment.** A teacher's form sees only their own assignments, so it can offer a column that another teacher's assignment uses but hasn't graded yet. Once that assignment has scores, the column holds scores and isn't offered.
- **Two teachers picking at once.** Marking a picked column doesn't check that no other exam marked it a moment before, so two forms saved at the same moment could pick the same empty column. The next opening of either form shows it taken.
- **Read-only is kept by the app.** A teacher with another client could still type over an exam's cell; the next sync or recompute puts the exam's score back.

## 13. Docs to update when the code ships

- [EXAMS_FEATURE_SPEC.md](EXAMS_FEATURE_SPEC.md) 5.1 and 5.7: the exam's Gradebook fields and its results entry in a column (done in EG-A1; `gradebookWeight` in EG-A2); 5.5: the `excused` records (EG-B).
- The Gradebook reference (`internal/gradebook-rebuild/GRADEBOOK_REBUILD_REFERENCE.md`): exam columns, the Exams column, read-only cells, no Delete.
- `docs/firebase/firebase-rules.md`: the exam fields, the `excused` records and the results clause.
- `docs/guides/USER_GUIDE.md` and [WALKTHROUGH_TOUR_SPEC.md](WALKTHROUGH_TOUR_SPEC.md).
- [GROUP_WORK_SPEC.md](GROUP_WORK_SPEC.md): GW19 done.
