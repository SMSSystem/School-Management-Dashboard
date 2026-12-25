# Linked Term, Subject and Class Dropdowns: Spec

> **Status (2026-12-25): PR 1 (shared rules) in review; PRs 2–4 not started.** Written against app v2.134.0 (`9d71a8f2`). The owner made decisions TL1–TL14 (section 2) on 2026-12-23 and 2026-12-25.
>
> **Scope of this document:** how every group of Term, Subject and Class dropdowns in the app narrows its options to fit the other choices; the shared rules; what each of the four pull requests changes; the Firebase cost; and the tests. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

Many pages and forms ask for a term, a subject and a class, or two of them. Today only a few link them: the Gradebook, Student Groups (with its Copy dialog) and the time-block pickers of the attendance registers. Elsewhere each list shows everything, so a person can pick a class from another term, or a subject that class does not study, and then see an empty page or save a record that fits nothing.

The goal: picking a term narrows the subjects and classes offered, and the subject and the class narrow each other, everywhere, without changing any layout.

## 2. Decisions

| # | Decision |
|---|---|
| TL1 | **Term → Class** follows the calendar mode, the rule `classInTerm` already uses: in a custom calendar, only the classes of that exact time block; in an academic-year school, every class whose term is in the same academic year. A term or class the lists do not know hides nothing. |
| TL2 | **Term → Subject:** whole-institution subjects, plus subjects that list at least one class of the term. A subject has no term of its own. |
| TL3 | **Subject ↔ Class:** linked both ways. |
| TL4 | **A choice that no longer fits is cleared.** When exactly one option is left, it is picked. When a class and a subject each fit the term but not each other, the class is cleared (the subject is the wider choice). |
| TL5 | **A class-scoped subject that lists no classes is for no class.** Before PR 1 some helpers read it as every class; a read-only count found no such subject in the live data (18 subjects, 10 class-scoped, none with an empty list). The Subject form already refuses to save one. |
| TL6 | **A subject with no `classScope` (older data) is for the whole institution**, as `firestore.rules` reads it (`sessionCleanUp`). No live subject lacks the field. (2026-12-25) |
| TL7 | **No new pickers and no reordering.** Every layout stays as it is. |
| TL8 | **Places with no Term dropdown** (Class-only or Subject-only) quietly follow the app-wide current term (`CurrentTermContext`). |
| TL9 | **Subject-only list filters** (Teachers, Assignments, Exams, Lesson Notes menus and chips) stay as they are. Subject-only **forms** follow the current term. |
| TL10 | **Pages and forms with their own Term dropdown** start on the current term but never change it. |
| TL11 | **Attendance registers:** in a custom calendar, General and Subject list active time blocks only, and the Summary Register lists every term, in calendar order. All three start on the current term (or the first active block) and none writes it; the Summary Register stops writing it. On the Subject Register both Subject and Class follow the term. In an academic-year school the registers' Class and Subject lists quietly follow the active term's year. The Attendance PDF scope dialog follows the General Register. |
| TL12 | **Editing a saved record** always keeps its own term, subject and class listed and chosen, even when they no longer fit. |
| TL13 | **The Result and Feedback Comment forms** still offer every student for a subject with no classes (a "defensive fallback" in `SUBJECT_FORM_SPEC.md`). They follow TL5 in PR 3, which rewrites their pickers. (2026-12-25) |
| TL14 | **Delivery:** four patch pull requests; the owner picks each version bump. |

## 3. Data facts

- A class carries one required `termId` and no year field (`src/types/institution.ts`). Nothing rolls classes over between years.
- A subject carries `classScope` (`'institution'` or `'class'`), `classIds` and `teacherIds`, but no term or year. Term → Subject can only work through the classes.
- A term may carry `academicYearId`; terms made on the Terms page do not, and `classInTerm` then keeps every class.
- In a custom calendar, `useInstitutionTerms` also returns ended blocks; `useInstitutionAcademicCalendar().activeTimeBlocks` lists the active ones.

## 4. The rules (`src/lib/scopeLinking.ts`)

Pure functions, unit-tested in `src/lib/__tests__/scopeLinking.test.ts`:

- `subjectCoversClass(subject, classId)`: TL5 and TL6 in one place.
- `classesInTerm(classes, termScope)`: TL1, through `classInTerm`.
- `subjectsInClasses(subjects, classes)`: TL2.
- `classesForSubject(subject, classes)` and `subjectsForClassId(subjects, classId)`: TL3; no choice keeps every option.
- `keepSaved(options, savedId, all)`: TL12.
- `linkScope({ terms, classes, subjects, isCustomMode, termId, classId, subjectId, saved?, autoPick? })`: returns the class and subject options and the class and subject to show (TL4). The lists passed in are already narrowed for the person's role.

`teacherScope.subjectTeachesAllClasses`, `assignmentFormLogic.classOptionsFor`, `classSubjects.subjectsForClass` and `subjectAttendanceLogic.classesForSubjectDropdown` follow the same rule. A shared hook, `useLinkedScope`, arrives in PR 2 with its first callers.

## 5. Firebase cost

None. No new queries, listeners, indexes or rules. Everything is computed in the browser over lists already cached for 10 minutes (`useInstitutionTerms`, `useInstitutionClasses`, `useInstitutionSubjects` / `useAllInstitutionSubjects`, `useInstitutionAcademicCalendar`). Lists only shrink. The one data change is in PR 2: `fetchGradebookSetupOptions` (`src/lib/importFetch.ts`) keeps the `termId` and `classIds` it already reads.

## 6. The four pull requests

| PR | Places | Status |
|---|---|---|
| 1. Shared rules | `scopeLinking.ts` and its tests; TL5 and TL6 aligned in the helpers above | In review |
| 2. Pages with a Term dropdown | General, Subject and Summary registers and the Attendance PDF scope dialog; Report Card Comments; Results (Term ↔ Class ↔ Subject, and whole-institution subjects for regular teachers); Lesson Plans list; Possibly Outdated Plans and Grade-Entry Tracking (reset filters on a term change); Report Builder; the Import gradebook step; the Lesson Plan editor; Gradebook and Student Groups only if Term → Subject differs. Also: the `useLinkedScope` hook, and `classInTerm` moved into `scopeLinking.ts` so the Gradebook and Student Groups use `subjectCoversClass` | Not started |
| 3. Forms with a Term dropdown | Assignment and Exam (respecting a locked place; assignments keep their pickable terms); Result and Feedback Comment (TL13); Timetable Slot; the Generate Report panel's batch mode. Disciplinary Action is unchanged (its class comes from the student) | Not started |
| 4. Pickers with no Term dropdown | Students and Houses class filters; Schedule "Show a class"; home and additional classes in Create Account and Edit Student; the senior teacher's homeroom; the Subject form's classes checklist; Backfill Student Classes; the Lesson Note form; the Teacher form's subjects checklist | Not started |

## 7. Tests

- Unit tests for every rule: both calendar modes, a term without a year, saved choices, auto-pick on and off, and the TL5 and TL6 cases.
- Each PR: `npm test`, `npm run lint`, `npm run quality`, `npm run build`, `npx tsc -b`.
- PRs 2–4: a browser check of each changed page and form as an administrator, a senior teacher and a regular teacher, in one custom-calendar and one academic-year school, at phone width too. End-to-end specs run only with the owner's agreement, one at a time.
