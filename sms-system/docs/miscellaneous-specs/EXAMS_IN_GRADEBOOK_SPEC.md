# Exams in the Gradebook: Spec

> **Status (2026-12-15): spec written, not built.** Asked for by [GROUP_WORK_SPEC.md](GROUP_WORK_SPEC.md) decision GW19: a separate, smaller spec, shipped before Group Work W3 (group grading).
> **Base:** written against app v2.106.1.
> **Scope of this document:** letting an exam's scores reach the Gradebook in one of three ways the teacher chooses, so a subject graded in the Gradebook counts its exams on the report card. It covers the decisions, what teachers see, the data, when scores move, the rules, the free-tier cost and the pull requests that build it.

## 1. Context

A teacher who grades a subject in the Gradebook can't count the class's online exams there. The exam's scores reach `results`, but the Gradebook doesn't show them, and the report card leaves them out.

### 1.1 What the app does today

| Piece                      | File                                                                                               | What it does                                                                                                                                                                                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Releasing an exam's scores | `src/lib/examGrading.ts` (`addResult`), [EXAMS_FEATURE_SPEC.md](EXAMS_FEATURE_SPEC.md) 5.7 and 6.7 | Once a score is released, a staff browser writes it to `results` as `exam_{examId}_{studentUid}`, with `assessmentType: 'exam'`, `examId`, and no `gradebookColumnId`. Writing twice updates the same entry.                                                                                          |
| The Gradebook              | `src/lib/gradebookSave.ts` (`loadGradebookData`)                                                   | Reads every result for the class, subject and term, then keeps only those with a `gradebookColumnId`. Exam scores are read and dropped.                                                                                                                                                               |
| Columns                    | `gradebooks/{classId}_{subjectId}_{termId}/columns/{id}`                                           | `label`, `assessmentType`, `maxScore`, `columnWeight` (0 to 100), `order`, `date`. Any teacher or above may make a column; its maker or an admin may delete it.                                                                                                                                       |
| Report cards               | `src/lib/generateReportCard.ts`                                                                    | A subject with any result marked `source: 'gradebook'` is graded from Gradebook results only, as the sum of score / max × the result's `columnWeight`, and generation refuses until the column weights total 100. Any other subject uses the Course Work and Exam split, where exam results do count. |
| Assignments                | `src/lib/gradebookConversion.ts`, [ASSIGNMENTS_FEATURE_SPEC.md](ASSIGNMENTS_FEATURE_SPEC.md) 4.5   | Already reach the Gradebook: an assignment made with **Add to Gradebook** writes its grades into a column, and **Convert to Gradebook** moves an existing assignment's grades into one, rescaled with `rescaleScore` (`src/lib/gradebookRescale.ts`).                                                 |
| Exam rules                 | `firestore.rules` (`isValidOnlineExam`, `isValidExamUpdate`)                                       | An online exam's fields are listed exactly (`hasOnly`), and a finalized exam may only change `releaseAt` and `review`. A schedule-only exam isn't checked field by field.                                                                                                                             |

So exam scores count on a report card only when the subject doesn't use the Gradebook. Once it does, they are silently left out.

## 2. Decisions

The owner made EG1 to EG7 on 2026-12-15. EG8 to EG12 are design defaults this spec proposes; they stand unless changed in review.

| #    | Decision                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EG1  | The teacher chooses on the **exam form**, in a **Gradebook** section with four choices: **Not in the Gradebook**, **An existing column** (the teacher picks it), **Its own column** (the app makes it) and **The Exams column** (one column per class, subject and term holding each student's average of every exam that uses it). Exams made before this get a **Put in Gradebook** action. |
| EG2  | In the Exams column, an exam a student **missed** counts as **0**: no attempt, or an expired attempt with no grade.                                                                                                                                                                                                                                                                           |
| EG3  | When the app makes a column (its own column, or the Exams column the first time), the form asks for its **weight**, default 0, with the Gradebook's "over 100%" warning. Report cards still refuse until the weights total 100.                                                                                                                                                               |
| EG4  | A cell filled by an online exam is **read-only** in the Gradebook, marked **Exam**. Scores change on the exam (override or re-grade), which updates the Gradebook.                                                                                                                                                                                                                            |
| EG5  | The choice may **change until the term is completed**. The app moves or removes the scores and says first what will change. Leaving the Gradebook keeps the scores as plain exam results.                                                                                                                                                                                                     |
| EG6  | **Schedule-only exams** can join too. They have no scores in the app, so they link or make an empty column whose marks are typed in the Gradebook as today; those cells stay editable.                                                                                                                                                                                                        |
| EG7  | The spec ships alone, as documentation with no version bump; the code follows in its own pull requests (section 11).                                                                                                                                                                                                                                                                          |
| EG8  | The **Exams column is out of 100**. A student's mark is the mean of their exam percentages: for each exam that uses it, score / max × 100, with 0 for a missed exam (EG2), divided by the number of those exams, rounded to one decimal place.                                                                                                                                                |
| EG9  | An exam counts toward the Exams column once its scores are released and, for a missed exam's 0, once it has **closed**. An exam still open or not yet released doesn't count yet, so it can't pull averages down early.                                                                                                                                                                       |
| EG10 | Schedule-only exams offer **An existing column** and **Its own column** only; with no scores in the app there is nothing to average.                                                                                                                                                                                                                                                          |
| EG11 | A column the app made for an exam is **deleted** when the exam leaves it, if it holds no other scores. An existing column the teacher picked is never deleted.                                                                                                                                                                                                                                |
| EG12 | **Deleting an exam** keeps its results (as today, EXAMS_FEATURE_SPEC 6.9) and their Gradebook fields, so the Gradebook and report card keep the marks. Its own column stays, marked "exam deleted".                                                                                                                                                                                           |

## 3. What teachers see

### 3.1 The exam form

A **Gradebook** section, after the grading and release settings:

- **Not in the Gradebook** (the default, as today).
- **An existing column:** a list of the class, subject and term's columns, each with its out-of and weight. Exam columns already used by another exam and the Exams column aren't offered. If the column's out-of differs from the exam's total points, the form says scores will be rescaled ("A score of 18 out of 20 becomes 45 out of 50").
- **Its own column:** the column is named after the exam's title, out of its total points (an online exam) or an out-of the teacher enters (a schedule-only exam), with the **weight** (EG3).
- **The Exams column:** joins the class, subject and term's Exams column. If there is none yet, the form asks for its weight (EG3); otherwise it shows the current weight and how many exams use it.

The section is hidden when the class, subject or term isn't chosen yet. The column is made, or the choice stored, when the exam is saved.

### 3.2 Exams made before this, and changing the choice

- The exam's results screen gets **Put in Gradebook** while the exam is in no column, and **Change Gradebook choice** once it is.
- Both open the same four choices. Before saving, a summary says what will happen, for example "23 scores move from **Unit test** to the **Exams** column. **Unit test** is deleted, as no other scores use it."
- Both are closed once the term is completed (EG5), with the reason shown.

### 3.3 The Gradebook page

- An exam's own column shows **Exam** under its heading, and links to the exam's results.
- Cells filled by an online exam are read-only (EG4): focusing one says "Change this score on the exam". A schedule-only exam's cells stay editable (EG6).
- The **Exams** column shows the averages, read-only, and a **Details** button listing each exam with the student's percentage, including the 0 for a missed exam.
- A student with no released exam yet shows a blank cell, as any empty cell does.

### 3.4 Students and parents

Nothing new: they already see released exam scores. Report cards now count exams in subjects graded in the Gradebook.

## 4. Data

### 4.1 The exam: `institutions/{i}/exams/{examId}`

| Field               | Type                                                    | Notes                                                                                 |
| ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `gradebookMode`     | `'none' \| 'column' \| 'own_column' \| 'exams_average'` | Optional; absent means `'none'`. `'exams_average'` only when `online` is true (EG10). |
| `gradebookColumnId` | string                                                  | Required unless the mode is `'none'`: the column the scores go to.                    |

### 4.2 The column: `gradebooks/{classId}_{subjectId}_{termId}/columns/{id}`

| Field            | Type     | Notes                                                                                                          |
| ---------------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| `examId`         | string   | Optional. Set on a column the app made for one exam (its own column).                                          |
| `examsAverage`   | `true`   | Optional. Marks the Exams column; there is at most one per gradebook, which the code checks before making one. |
| `assessmentType` | `'exam'` | Existing field, set to `'exam'` on both kinds.                                                                 |

### 4.3 Results: `institutions/{i}/results/{id}`

- **An existing column or its own column:** the exam's own entry `exam_{examId}_{studentUid}` gains `gradebookColumnId`, `columnWeight` and `source: 'gradebook'`, and its `score` and `maxScore` become the column's (rescaled with `rescaleScore` when the out-of differs). It keeps `examId`, so the exam still finds it.
- **The Exams column:** each exam's entries stay plain exam results. One more entry per student, `examsavg_{gradebookId}_{studentUid}`, holds the average (EG8): `score` (0 to 100), `maxScore: 100`, `gradebookColumnId`, `columnWeight`, `source: 'gradebook'`, `assessmentType: 'exam'`, and the class, subject, term, student and teacher fields every result has.
- A cell's read-only state comes from the result: `examId` present, or an `examsavg_` id.

## 5. When scores move

1. **Release and sync, as today** (`examGrading.ts`): when a score is written to `results`, it is written with the exam's Gradebook fields (4.3). One extra read per sync: the column, for its out-of and weight.
2. **Re-grade and override** update the same entry, so the Gradebook follows (EG4).
3. **The Exams column** is recomputed for the class, subject and term at each sync of an exam that uses it, and when an exam joins or leaves it. The app reads the class's results once (the query the Gradebook already makes), takes each counted exam's entries (EG9) and the class roster, and writes each student's average where it changed.
4. **A column's weight changes** in the Gradebook as today: the save updates `columnWeight` on every linked result, exam entries and averages included.
5. **Changing the choice** (EG5): in one flow, in batches of up to 400 writes:
   - from a column: the exam's entries lose their Gradebook fields and get back the exam's score and out-of; the app's own column is deleted if nothing else uses it (EG11);
   - to a column: as in step 1, for every synced entry;
   - into or out of the Exams column: its averages are recomputed (step 3);
   - one `exam_edit` audit entry names the exam, the old and new choice, and how many scores moved.

## 6. Report cards

No formula changes. A subject graded in the Gradebook now has its exam columns and the Exams column among its Gradebook results, so exams count. Add the code comment and the user-guide line the BACKLOG asks for ("Say why the report card ignores other results"): once a subject uses the Gradebook, only Gradebook results count, which is why exams need a column.

## 7. Firestore rules

- `isValidOnlineExam` allows `gradebookMode` and `gradebookColumnId`, with their types and the `'exams_average'`-needs-online rule.
- `isValidExamUpdate`: a finalized exam may also change `gradebookMode` and `gradebookColumnId` (EG5 runs after Finalize).
- A schedule-only exam isn't checked field by field today; that stays.
- Columns and results: no change. The rules can't tell a typed score from a sync, so read-only cells (EG4) are kept by the app and pinned by tests.
- The rules tests cover the new fields, the finalized change, and a teacher of another subject being refused.

## 8. Indexes

None. Every query is the Gradebook's existing equality query on class, subject and term, or a document read. The BACKLOG item "Stop the Gradebook downloading results it discards" is closed by this spec: the Exams column needs that query's exam results, so it stays.

## 9. Free-tier cost (Spark: 50,000 reads, 20,000 writes and 20,000 deletes a day)

| Action                                 | Reads                                                    | Writes                                                                         |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Saving an exam with a Gradebook choice | The class's columns (one query)                          | The exam, plus the column if the app makes one                                 |
| A sync into a column                   | + 1 (the column)                                         | Unchanged: one result per student                                              |
| A sync into the Exams column           | + the class's results (one query) and roster (one query) | + one average per student whose mark changed                                   |
| Changing the choice                    | The exam's results (one query) and the columns           | One write per moved score, plus averages; one delete for an emptied own column |
| Opening the Gradebook                  | Unchanged                                                | —                                                                              |

A class of 30 recomputing its Exams column costs about 2 queries and at most 30 writes, a few times a term. There are no listeners.

## 10. Roles

Those who may edit the exam (its teacher, a senior teacher of its department, an admin) choose its Gradebook column, and the sync is done by whoever releases or opens the results, as today. The spectator sees the Gradebook read-only, as today.

## 11. Pull requests

| PR   | What                                                                                                                                                                                                                                         | Bump  |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| EG-A | The rules and data; the exam form's choices **Not in the Gradebook**, **An existing column** and **Its own column** for online exams; the sync writing Gradebook fields; read-only exam cells in the Gradebook. Rules deployed before merge. | minor |
| EG-B | The Exams column: the choice, the averages (EG8, EG9) and **Details**.                                                                                                                                                                       | minor |
| EG-C | **Put in Gradebook** and **Change Gradebook choice** (EG5, EG11), and schedule-only exams (EG6, EG10).                                                                                                                                       | minor |
| EG-D | USER_GUIDE (exams and the Gradebook), the tours, the report-card comment and the BACKLOG close-outs.                                                                                                                                         | none  |

Group Work W3 follows, and sends group grades into Gradebook columns the same way.

### 11.1 Tests

- Unit: the average (EG8) with missed and uncounted exams (EG9); rescaling into a column; the move plan for each change of choice.
- Rules: section 7.
- e2e: one online exam into its own column and into the Exams column, released and seen in the Gradebook, only with the owner's OK (the specs use the production quota).

### 11.2 Deploy order

Rules first, then merge, for EG-A and any later PR that changes them.

## 12. Docs to update when the code ships

- [EXAMS_FEATURE_SPEC.md](EXAMS_FEATURE_SPEC.md) 5.1 and 5.7: the new fields.
- The Gradebook reference (`internal/gradebook-rebuild/GRADEBOOK_REBUILD_REFERENCE.md`): exam columns, the Exams column, read-only cells.
- `docs/firebase/firebase-rules.md`: the exam fields.
- `docs/guides/USER_GUIDE.md` and [WALKTHROUGH_TOUR_SPEC.md](WALKTHROUGH_TOUR_SPEC.md).
- [GROUP_WORK_SPEC.md](GROUP_WORK_SPEC.md): GW19 done.
