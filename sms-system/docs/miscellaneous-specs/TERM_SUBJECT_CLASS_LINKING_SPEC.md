# Linked Term, Subject and Class Dropdowns: Spec

> **Status (2026-12-26): PR 1 merged (SMS-162, v2.134.1); PR 2 split into 2a, 2b and 2c; 2a merged (SMS-163, v2.134.2); 2b merged (SMS-164, v2.134.3); 2c merged (SMS-165, v2.134.4); PR 3 split into 3a and 3b; 3a merged (SMS-166, v2.134.5); 3b merged (SMS-167, v2.134.6); PR 4 split into 4a and 4b; 4a merged (SMS-168, v2.134.7); 4b merged (SMS-169, v2.134.8). Every PR is merged: the plan is complete.** Written against app v2.134.0 (`9d71a8f2`). The owner made decisions TL1–TL30 (section 2) on 2026-12-23, 2026-12-25 and 2026-12-26.
>
> **Scope of this document:** how every group of Term, Subject and Class dropdowns in the app narrows its options to fit the other choices; the shared rules; what each pull request changes; the Firebase cost; and the tests. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

Many pages and forms ask for a term, a subject and a class, or two of them. Today only a few link them: the Gradebook, Student Groups (with its Copy dialog) and the time-block pickers of the attendance registers. Elsewhere each list shows everything, so a person can pick a class from another term, or a subject that class does not study, and then see an empty page or save a record that fits nothing.

The goal: picking a term narrows the subjects and classes offered, and the subject and the class narrow each other, everywhere, without changing any layout.

## 2. Decisions

| # | Decision |
|---|---|
| TL1 | **Term → Class** follows the calendar mode, the rule `classInTerm` already uses: in a custom calendar, only the classes of that exact time block; in an academic-year school, every class whose term is in the same academic year. A term or class the lists do not know hides nothing. |
| TL2 | **Term → Subject:** whole-institution subjects, plus subjects that list at least one class of the term. A subject has no term of its own. |
| TL3 | **Subject ↔ Class:** linked both ways. Where a page asks one first, that one leads (TL16). |
| TL4 | **A choice that no longer fits is cleared.** When exactly one option is left, it is picked. When a class and a subject each fit the term but not each other, the class is cleared (the subject is the wider choice). |
| TL5 | **A class-scoped subject that lists no classes is for no class.** Before PR 1 some helpers read it as every class; a read-only count found no such subject in the live data (18 subjects, 10 class-scoped, none with an empty list). The Subject form already refuses to save one. |
| TL6 | **A subject with no `classScope` (older data) is for the whole institution**, as `firestore.rules` reads it (`sessionCleanUp`). No live subject lacks the field. (2026-12-25) |
| TL7 | **No new pickers and no reordering.** Every layout stays as it is. |
| TL8 | **Places with no Term dropdown** (Class-only or Subject-only) quietly follow the app-wide current term (`CurrentTermContext`). TL27 and TL28 refine this. |
| TL9 | **Subject-only list filters** (Teachers, Assignments, Exams, Lesson Notes menus and chips) stay as they are. Subject-only **forms** follow the current term. |
| TL10 | **Pages and forms with their own Term dropdown** start on the current term but never change it. Exception (2026-12-25): the Gradebook, Student Groups, Report Card Comments and Grade-Entry Tracking keep sharing the current term as before (DEV_NOTES item 6.2): their Term dropdown reads and writes it. |
| TL11 | **Attendance registers:** in a custom calendar, General and Subject list active time blocks only, and the Summary Register lists every term, in calendar order. All three start on the current term (or the first active block) and none writes it; the Summary Register stops writing it. On the Subject Register both Subject and Class follow the term. In an academic-year school the registers' Class and Subject lists quietly follow the active term's year. The Attendance PDF scope dialog follows the General Register. |
| TL12 | **Editing a saved record** always keeps its own term, subject and class listed and chosen, even when they no longer fit. |
| TL13 | **The Result and Feedback Comment forms** still offer every student for a subject with no classes (a "defensive fallback" in `SUBJECT_FORM_SPEC.md`). They follow TL5 in PR 3, which rewrites their pickers. (2026-12-25) |
| TL14 | **Delivery:** four patch pull requests; the owner picks each version bump. |
| TL15 | **PR 2 ships as three** (2026-12-25): 2a the attendance registers and the PDF scope dialog, with the shared hooks; 2b Results, Report Card Comments, Report Builder and Grade-Entry Tracking; 2c the Lesson Plans list, Possibly Outdated Plans, the Lesson Plan editor, the Import gradebook step, and the Gradebook and Student Groups. |
| TL16 | **The first menu leads** (2026-12-25, after the PR 2a browser check): where a page asks for one of Subject and Class first, that menu is narrowed by the term only and the other follows it (narrowed by it, cleared when they do not fit, and the only one auto-picked besides a lone option of the lead). Without a lead, a subject with one class and a class with one subject picked each other back, so on the Subject Register, where the class menu hides when there is one class, the subject could not be changed. The Subject Register's Subject leads; PR 2b and 2c say which leads on each page (`linkScope`'s `lead`). |
| TL17 | **Results** (2026-12-25, PR 2b): the Class leads. The Term menu lists only the terms the class is part of (its time block, or its year's terms; `termsForClass`) and starts on **All Terms**, a class's results across every term, so nothing is picked for the person and the current term is not used. Another class clears a term that does not fit. The Subject follows the class, through the Gradebook's role filter. A regular teacher's first Subject choice is **All my subjects**: the list and its export ask only for the subjects they teach in the class (`src/lib/resultsQuery.ts`); a senior teacher keeps every subject of their homeroom class (owner decision, 2026-12-25 review). |
| TL18 | **Report Builder** (2026-12-25, PR 2b): the Term narrows the population's Class list and the Subject list (TL2); with a class population the class leads, so the Subject list keeps that class's subjects. Nothing is picked for the person (`autoPick` off): a report's settings are only what they chose. |
| TL19 | **Lesson Plans list** (2026-12-26, PR 2c): its Term, Week, Subject and Class filters list values from the loaded plans, so they narrow each other over the plans, not over the school's lists: each lists only the values that have plans matching the other three. A choice that no longer fits goes back to All when another filter changes; a remembered choice stays listed until then. Search and Status narrow the list, not these menus. |
| TL20 | **Lesson Plan editor** (2026-12-26, PR 2c): a new plan starts on the current term (TL10), once nothing has been typed. The term narrows the Subject list (TL2) and the Classes checklist (the subject's classes of that term). A term change unticks classes outside it and clears a subject it does not offer. Nothing is picked for the person. A saved plan keeps its own subject and classes listed while its own term is chosen (TL12). |
| TL21 | **Import, Gradebook step** (2026-12-26, PR 2c): the Class leads, as on Results. The Class list keeps the classes that study at least one subject the person may import for; the Subject list the class's subjects; the Term list the class's terms (`termsForClass`). A choice that no longer fits is cleared and a lone option is picked. |
| TL22 | **Possibly Outdated Plans** (2026-12-26, PR 2c): a term change resets Teacher and Subject to All and keeps Reason. Teacher and Subject narrow each other to the plans shown. |
| TL23 | **Forms asked Term, Subject, Class** (2026-12-26): the Assignment and Exam forms (PR 3a) and the Timetable Slot form (PR 3b). A new record starts on the current term when the form offers it and nothing is chosen yet (a duplicate, or a homework draft from the Gradebook, keeps its own). The term narrows the Subject list (TL2) and the Class list; the Subject leads the Class (TL16). A choice that no longer fits is cleared, and an administrator's Teacher choice with the subject; nothing is picked for the person. A record being edited keeps its own subject and class listed while its own term is chosen (TL12), including a subject a regular teacher no longer teaches, which is read from the whole school's list only then. A locked place (a group assignment, an online exam in the Gradebook) never changes. The assignment form keeps offering only the terms it did (S20, SC7). |
| TL24 | **Result and Feedback Comment forms** (2026-12-26, PR 3b): the Term follows the student. It lists the terms of the chosen student's class (`termsForClass`), and a new record starts on the current term when it fits. A subject that lists no classes offers no students (TL5, TL13). Editing is unchanged: the student, class and term stay locked. |
| TL25 | **Generate Report panel, batch mode** (2026-12-26, PR 3b): the Class leads, as on Results. The Term lists the class's terms (`termsForClass`) and still starts on the current term; another class clears a term that does not fit, or picks the class's only term. |
| TL26 | **PR 3 ships as two** (2026-12-26): 3a the Assignment and Exam forms, with the shared hook; 3b the Result and Feedback Comment forms, the Timetable Slot form and the Generate Report panel's batch mode. |
| TL27 | **Places with no Term dropdown in a custom calendar** (2026-12-26, PR 4): several time blocks can run at once, so these places list the classes of every active block, not only the current one, as the General and Subject Registers do (TL11). An academic-year school follows the current term's year (TL8). A saved or chosen class stays listed (TL12). A super admin working in another school sees its whole class list, since the calendar known here is their own school's. |
| TL28 | **The Schedule's "Show a class" menu** (2026-12-26, PR 4): it lists the classes of the terms or blocks the shown week falls in, keeping the class shown. The page opens on a class of the week it opens on (a linked week, else this one), and a class opened by link is always accepted. |
| TL29 | **PR 4 ships as two** (2026-12-26): 4a the Students and Houses class filters, the Schedule's class menu, Create Account, Edit Student, the homeroom on the Create Account and Teacher forms, and Backfill Student Classes; 4b the Subject form's classes checklist, the Teacher form's subjects checklist and the Lesson Note form. |
| TL30 | **The checklists with no Term dropdown** (2026-12-26, PR 4b): the Subject form's classes checklist lists the classes running now (TL27), keeping the ticked ones. The Teacher form's subjects checklist lists whole-institution subjects and those studied in a class running now (TL9), keeping the teacher's own and the ticked ones. The Lesson Note form offers the classes running now and their subjects, keeping a note's own; its subjects and classes still narrow each other as before. Saving still checks against the whole lists. |

## 3. Data facts

- A class carries one required `termId` and no year field (`src/types/institution.ts`). Nothing rolls classes over between years.
- A subject carries `classScope` (`'institution'` or `'class'`), `classIds` and `teacherIds`, but no term or year. Term → Subject can only work through the classes.
- A term may carry `academicYearId`; terms made on the Terms page do not, and `classInTerm` then keeps every class.
- In a custom calendar, `useInstitutionTerms` also returns ended blocks; `useInstitutionAcademicCalendar().activeTimeBlocks` lists the active ones.

## 4. The rules (`src/lib/scopeLinking.ts`)

Pure functions, unit-tested in `src/lib/__tests__/scopeLinking.test.ts`:

- `subjectCoversClass(subject, classId)`: TL5 and TL6 in one place.
- `classInTerm(classTermId, termScope)` and `classesInTerm(classes, termScope)`: TL1 (`classInTerm` moved here from `gradebookLogic.ts` in PR 2a).
- `termsForClass(terms, classTermId, isCustomMode)`: TL1 read the other way, for a page whose Class comes first (TL17, PR 2b).
- `subjectIsWholeInstitution(subject)`: TL6, shared with `teacherScope.subjectTeachesAllClasses`.
- `subjectsInClasses(subjects, classes)`: TL2.
- `classesForSubject(subject, classes)` and `subjectsForClassId(subjects, classId)`: TL3; no choice keeps every option.
- `keepSaved(options, savedId, all)`: TL12.
- `startingChoice(options, pickedId, currentId)`: TL10, the picked option, else the current term, else the first.
- `linkScope({ terms, classes, subjects, isCustomMode, termId, classId, subjectId, saved?, autoPick?, lead? })`: returns the class and subject options and the class and subject to show (TL4). The lists passed in are already narrowed for the person's role.
- `savedOnTerm(saved, termId)`: TL12 for a form whose term can change: a saved record's own choices count only while its own term is chosen (PR 3a; the Lesson Plan editor uses it too).
- `newFormTerm(chosen, termIds, currentTermId)`: TL10 and TL23, the term a new record's form starts on (PR 3a).
- `studentsForSubject(students, subject)`: TL5 and TL13 for the Result and Feedback Comment forms' Student list; a class-scoped subject that lists no class offers no one (PR 3b).
- `fitChoice(id, options)`: the choice kept when it is still offered, else the only option, else none. It moved here from `importGradebookScope.ts` in PR 3b; the Import Gradebook step and the Generate Report panel's batch share it.
- `classInActiveTerms(classTermId, scope)` and `activeClasses(classes, scope, keepIds)`: TL8 and TL27 for places with no Term dropdown: a custom calendar's active blocks, or the current term's year, keeping the given classes (PR 4a).
- `classesInTerms(classes, termIds, scope)`: the classes of several terms, for the Schedule's week (TL28, PR 4a).
- `activeSubjects(subjects, runningClasses, keepIds)`: TL9 and TL30, whole-institution subjects and those of a running class, keeping the given ones; no running class known keeps every subject (PR 4b).

`teacherScope.subjectTeachesAllClasses` and `classSubjects.subjectsForClass` follow the same rule. PR 3a removed `assignmentFormLogic.classOptionsFor`, which `useFormScopeLinks` replaces.

Seven hooks put the rules on a page:

- `useLinkedScope` (`src/hooks/useLinkedScope.ts`, PR 2a): the page keeps its own choices (remembered, from a link, or fixed for a role) and passes the lists it may pick from. The hook returns the linked options and, once the page says its lists have loaded, replaces a choice that no longer fits: cleared, or the only option left. It reads the cached terms and the calendar mode itself. `autoPick: false` (PR 2b) leaves a lone option unpicked.
- `useReportBuilderScope` (`src/hooks/useReportBuilderScope.ts`, PR 2b): the Report Builder's population Class and Subject through `useLinkedScope`, with the class leading and nothing auto-picked (TL18). It lives apart from the page, which is near its line limit.
- `useRegisterBlock` (`src/hooks/useRegisterBlock.ts`, PR 2a): the time block of the General and Subject registers and the PDF dialog: the one picked, else a preferred block (a register link's, or the dialog's class's), else the current term, else the first active block. It never writes the current term and remembers no block between visits.
- `useFormScopeLinks` (`src/hooks/useFormScopeLinks.ts`, PR 3a): a form's Term, Subject and Class through `useLinkedScope`, with the subject leading and nothing auto-picked; it starts a new record on the current term, keeps a saved record's choices on its own term, and changes nothing before the lists load or while the place is locked (TL23). Its `useSavedSubject` finds an edited record's subject in the whole school's list when the person's own lacks it. PR 3b adds the Timetable Slot form, whose Teacher list is the teaching staff rather than the subject's teachers, so a subject change keeps its Teacher choice (`keepTeacher`).
- `useStudentTermLinks` (`src/hooks/useStudentTermLinks.ts`, PR 3b): the Result and Feedback Comment forms' Term follows the student's class (`termsForClass`), starts a new record on the current term (`useStartOnCurrentTerm`, shared with `useFormScopeLinks`) and clears a term the next student's class is not part of; nothing is picked. An edit lists every term, since its student, class and term are locked (TL24).
- `useBatchTerms` (`src/hooks/useGeneratePanelState.ts`, PR 3b): the Generate Report panel's batch Term list follows the class (`termsForClass`, `fitChoice`). The panel now seeds both terms from the current term once, so a term the class cleared is not filled in again (TL25).
- `useActiveClasses` (`src/hooks/useActiveClasses.ts`, PR 4a): narrows a class list to what is running now (`activeClasses`, TL27), keeping the classes a place passes (a saved or chosen one). It reads the calendar `CurrentTermContext` already uses. Given another school's id, it narrows nothing. Its `useActiveSubjects` (PR 4b) narrows a subject list to those of the running classes (`activeSubjects`), for the Teacher and Lesson Note forms. The Schedule's class menu uses `useWeekClassIds` (`src/scenes/(dashboard)/schedule/useWeekClassIds.ts`) and `narrowClassChoices` (`src/lib/schedule/scheduleChoices.ts`) instead: it checks a link against the whole list and narrows only the menu (TL28).

PR 2c adds three pure modules for places whose choices do not fit the hook (a multi-class checklist, filters over loaded records, a step whose lists come from its own fetch):

- `src/lib/lessonPlanScope.ts`: the Lesson Plan editor's subjects and classes for a term, and the fit after a term change (TL20).
- `src/lib/importGradebookScope.ts`: the Import Gradebook step's three menus with the class leading (TL21; its `fitChoice` moved to `scopeLinking.ts` in PR 3b).
- `lessonPlansView.filterOptions` and `fitPlanFilters` (`src/scenes/(dashboard)/lesson-plans/lessonPlansView.ts`): the Lesson Plans list filters (TL19).

## 5. Firebase cost

None. No new queries, listeners, indexes or rules. Everything is computed in the browser over lists already cached for 10 minutes (`useInstitutionTerms`, `useInstitutionClasses`, `useInstitutionSubjects` / `useAllInstitutionSubjects`, `useInstitutionAcademicCalendar`). Lists only shrink. One exception reads: in PR 3a, a regular teacher editing a record whose subject they no longer teach reads the whole school's subjects once (cached 10 minutes; everyone else already has that list). The one data change is in PR 2c: `fetchGradebookSetupOptions` (`src/lib/importFetch.ts`) keeps the `termId` and `classIds` it already reads.

## 6. The pull requests

| PR | Places | Status |
|---|---|---|
| 1. Shared rules | `scopeLinking.ts` and its tests; TL5 and TL6 aligned in the helpers above | Merged (SMS-162, v2.134.1) |
| 2a. Attendance registers | The `useLinkedScope` and `useRegisterBlock` hooks; `classInTerm` moved into `scopeLinking.ts`; the General Register (Class follows the block or the active term's year), the Subject Register (Subject and Class follow the term; the Subject leads, TL16), the Summary Register (every term in calendar order, starts on the current term, stops writing it; Class follows the term) and the Attendance PDF scope dialog (as the General Register; mounted only while open) | Merged (SMS-163, v2.134.2) |
| 2b. Results and reports | Report Card Comments (Class follows the shared term); Results (the Class leads: Term follows it from All Terms, TL17; whole-institution subjects for regular teachers through the Gradebook's role filter, which replaces the page's copy); Report Builder (`useReportBuilderScope`, TL18); Grade-Entry Tracking (a term change clears the teacher filter) | Merged (SMS-164, v2.134.3) |
| 2c. Plans, Import, Gradebook | Lesson Plans list (filters narrow each other over the loaded plans, TL19); Possibly Outdated Plans (Teacher and Subject reset on a term change and narrow each other, TL22); the Lesson Plan editor (starts on the current term; the term narrows Subject and Classes, TL20); the Import Gradebook step (the Class leads, TL21); the Gradebook and Student Groups (`subjectCoversClass` in `gradebookLogic.visibleSubjectsFor` and `groupSets/scope.ts`; their Term → Class → Subject chain was already linked) | Merged (SMS-165, v2.134.4) |
| 3a. Assignment and Exam | `useFormScopeLinks`, `savedOnTerm` and `newFormTerm`; the Assignment and Exam forms start on the current term, and the term narrows Subject and Class with the subject leading (TL23), keeping a locked place and the assignment's pickable terms | Merged (SMS-166, v2.134.5) |
| 3b. Other forms with a Term dropdown | `useStudentTermLinks`, `useBatchTerms` and `studentsForSubject`; Result and Feedback Comment (the Term follows the student, TL24; a subject that lists no classes offers no students, TL13); Timetable Slot (`useFormScopeLinks`, TL23; the Teacher choice is kept); the Generate Report panel's batch mode (the Class leads, TL25). Disciplinary Action is unchanged (its class comes from the student) | Merged (SMS-167, v2.134.6) |
| 4a. Class pickers with no Term dropdown | `useActiveClasses`, `activeClasses` and `classesInTerms`; the Students and Houses class filters; the Schedule's "Show a class" (the shown week's terms, TL28); home and additional classes in Create Account and Edit Student; the senior teacher's homeroom on Create Account and the Teacher form; Backfill Student Classes. Each lists the classes running now (TL27) and keeps a saved or chosen class | Merged (SMS-168, v2.134.7) |
| 4b. Subject and class checklists | `activeSubjects` and `useActiveSubjects`; the Subject form's classes checklist; the Teacher form's subjects checklist; the Lesson Note form's subjects and classes (TL30). Each keeps a saved or ticked choice | Merged (SMS-169, v2.134.8) |

## 7. Tests

- Unit tests for every rule: both calendar modes, a term without a year, saved choices, auto-pick on and off, and the TL5 and TL6 cases.
- Each PR: `npm test`, `npm run lint`, `npm run quality`, `npm run build`, `npx tsc -b`.
- PRs 2–4: a browser check of each changed page and form as an administrator, a senior teacher and a regular teacher, in one custom-calendar and one academic-year school, at phone width too. End-to-end specs run only with the owner's agreement, one at a time.
