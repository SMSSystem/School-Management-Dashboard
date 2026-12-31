# School Management System

A multi-tenant School Management System (SMS) web application built with React, TypeScript, and Firebase. The platform serves seven distinct roles across multiple independent institutions from a single deployment, with each institution's data fully isolated by Firestore security rules.

**Version and changes:** the app's version is in `package.json` and shown at the bottom of the sidebar; what changed in each version is in [CHANGELOG.md](../CHANGELOG.md), and how versions are chosen and released is in [docs/VERSIONING.md](docs/VERSIONING.md).

**Principles:** how the UI, the code and its security are meant to work is written down in [docs/DESIGN_PRINCIPLES.md](docs/DESIGN_PRINCIPLES.md), [docs/ENGINEERING_PRINCIPLES.md](docs/ENGINEERING_PRINCIPLES.md) and [docs/SECURITY_PRINCIPLES.md](docs/SECURITY_PRINCIPLES.md). They bind new and changed work; gaps are tracked in [docs/BACKLOG.md](docs/BACKLOG.md).

---

## What the project is

The SMS is a dashboard-driven administrative tool for schools. A `super_admin` operator manages the platform and onboards institutions. Each institution has its own `institution_admin`, teachers (senior and regular), students, and parents. Every role sees a tailored dashboard and a scoped subset of the platform's features.

**Seven roles:**

| Role                | Scope                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `super_admin`       | Platform-wide — manages all institutions                                                         |
| `institution_admin` | Single institution — manages staff, students, schedule, and reports                              |
| `senior_teacher`    | Department-level — grades, feedback, optional schedule management                                |
| `regular_teacher`   | Classroom-level — grades, feedback, read-only schedule                                           |
| `student`           | Own records — grades, reports, schedule                                                          |
| `parent`            | Linked child's records — grades, reports                                                         |
| `spectator`         | Single institution — read-only view of what an institution admin sees; no create, edit or delete |

---

## Current state of the project

The platform has grown well beyond the original MVP. Every school's data lives under `institutions/{institutionId}/…` (since v2.0.0). Most reads are cached TanStack Query reads; list pages share one live listener per query, and the attendance registers listen live while a register is open (see [Free-tier considerations](#free-tier-considerations-spark-plan)). The following features have been built end-to-end:

- **Schedule** — a week and day view of any class's or teacher's timetable on real dates (holidays, breaks and clashes shown, no Term picker), each student's own merged week, timetable slot creation with teacher-conflict detection, and delegated access for senior teachers
- **Attendance** — General Attendance Register, Subject Attendance Register, Attendance Summary Register (gridsheet, PDF and CSV/XLSX export), and role-scoped views (`/attendance/general`, `/attendance/subject`, `/attendance/gridsheet`, `/attendance/my`, `/attendance/child`)
- **Report cards** — institution profile wizard (logo/signature/grading-system setup), report card comments, full report card generation + signed PDF export
- **Gradebook** — editable grade grid per class/subject/term
- **Assignments** — teachers set work with files and an optional rubric, students hand in up to 12 files (5 MB each, 15 MB in total) with a progress bar and Cancel, take photos on a phone, have large photos made smaller, and download their own work; teachers and parents can download all of a student's files at once, kept encrypted on the device for repeat downloads; teachers grade and score against the rubric's criteria; files are removed at the term's end or 14 days after grading; and admins see the school's submission space and can free it at once, while the super admin sees every school's and can pause large submissions; and in a term's last 14 days teachers and admins are reminded of work still to grade; see [`docs/miscellaneous-specs/ASSIGNMENTS_FEATURE_SPEC.md`](docs/miscellaneous-specs/ASSIGNMENTS_FEATURE_SPEC.md)
- **Offline attendance registers** — staff can take registers with no connection: encrypted drafts on the device, an outbox and an unsent-work tray, an offline lock, and a service worker so the app opens offline; see [`docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md`](docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md)
- **Disciplinary actions** — merit/demerit/detention/suspension tracking, fed into report card generation
- **Online exams** — teachers build multiple-choice exams (by hand or imported from a spreadsheet, Word or PDF file, with an optional picture on any question), students sit them in the app against the server clock (supervised, or unsupervised with fullscreen, a watermark and optional forward-only navigation), the teacher gets an activity report of when the exam page was left, and staff grade, release and finalize them; scores flow into the report cards. Design, rules and limits: [`docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md`](docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md); what remains in [`docs/ISSUES_AND_GAPS.md`](docs/ISSUES_AND_GAPS.md) #69 to #73
- **Lesson notes** — a note can be for several classes and subjects, with up to 12 files (15 MB in total); see [`docs/miscellaneous-specs/LESSON_NOTES_FEATURE_SPEC.md`](docs/miscellaneous-specs/LESSON_NOTES_FEATURE_SPEC.md)
- **Lesson plans** — staff write a plan for a lesson (objectives, activities with timings, resources and web links, assessment, differentiation) for a subject, its classes and lesson dates; teachers submit plans for review by an admin or their senior teacher, admins set a school template and confirm outdated plans, and the spectator reads them; see [`docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md`](docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md)
- **Rubrics** — a shared library of rubrics, typed or uploaded as a spreadsheet, Word, PDF or Markdown file, viewed one criterion at a time and downloadable from an assignment; see [`docs/miscellaneous-specs/RUBRICS_UPLOAD_SPEC.md`](docs/miscellaneous-specs/RUBRICS_UPLOAD_SPEC.md)
- **Document Viewer** — a lesson note's or lesson plan's PDF or photo opens in the app to read, page by page, with zoom, selectable text, keys and touch gestures, and Download beside it; see [`docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md`](docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md)
- **Student Groups** — teachers and admins put a class's students into groups for one subject and term, moving each student with a "Move to" list, making groups of a chosen size at random or by name, copying a set to the next term and rebuilding group details that fell out of step; the spectator views them. A set that assignments use can't be deleted. **Group assignments:** a teacher ticks Group assignment on a Gradebook assignment and picks a set (or makes one for that assignment alone); one member hands in for the group, and the teacher grades the group once, Shared (one grade for everyone) or Individual (a grade each, which only that student and their parents see), with a Gradebook result for every member, and can return the work to the whole group; see [`docs/miscellaneous-specs/GROUP_WORK_SPEC.md`](docs/miscellaneous-specs/GROUP_WORK_SPEC.md)
- **Terms & academic calendar** — full CRUD with status transitions (`upcoming / active / closed`), non-school-day configuration
- **Feedback comments** — per-student, per-subject narrative feedback by teachers, readable by students and parents
- **Institution onboarding wizard** — two-step flow that atomically creates an institution and its admin account
- **Spectator role** — read-only accounts for oversight (a principal, board member or inspector); see [`docs/miscellaneous-specs/SPECTATOR_ROLE_SPEC.md`](docs/miscellaneous-specs/SPECTATOR_ROLE_SPEC.md)
- **First sign-in emails** — a sign-in link sent through each institution's own EmailJS account, with status badges and audit entries; see [`docs/miscellaneous-specs/INSTITUTION_LOGIN_EMAILS_SPEC.md`](docs/miscellaneous-specs/INSTITUTION_LOGIN_EMAILS_SPEC.md)
- **Public registration form** — applicants register online, and an admin turns a registration into accounts; see [`docs/miscellaneous-specs/STUDENT_REGISTRATION_FORM_SPEC.md`](docs/miscellaneous-specs/STUDENT_REGISTRATION_FORM_SPEC.md)
- **Spreadsheet import and export** — CSV, XLSX and JSON import of students and other records, and CSV/XLSX export from the list pages and the attendance gridsheet; see [`docs/miscellaneous-specs/SPREADSHEET_IMPORT_STUDENTS_SPEC.md`](docs/miscellaneous-specs/SPREADSHEET_IMPORT_STUDENTS_SPEC.md)
- **Institution branding** — logo/signature/brand settings, applied to generated PDFs
- **Admin utilities** — audit log viewer, grade-entry tracking, and one-off data-repair tools (backfill student classes, rebuild attendance summaries)
- **In-app product tour** — role-aware guided walkthrough (`nextstepjs`), including feature-specific mini-tours for the gradebook and report builder, and page tours on Rubrics, Schedule, Assignments (including group assignments) and Student Groups
- **Public landing page** — built but **off until launch** (`VITE_LANDING_ENABLED`); see [`docs/miscellaneous-specs/LANDING_PAGE_SPEC.md`](docs/miscellaneous-specs/LANDING_PAGE_SPEC.md)
- **Firebase CLI-managed Firestore rules/indexes** — `firestore.rules` and `firestore.indexes.json` are the deployed source of truth (see [Firebase](#firebase) below)

**What is still stub / not yet implemented:**

- **Lessons, Events and Announcements** — not built: nothing in the app writes those collections. Their Add/Edit dialogs show a "not available yet" panel (`src/components/forms/NotAvailableYet.tsx`), their list pages say so, and the two Home cards say "coming soon" (`docs/ISSUES_AND_GAPS.md` #64)
- Messages / notifications — no in-app inbox/messaging feature exists yet
- ~~Profile photo upload~~ — built: a base64 data URL in a Firestore document (`users/{uid}/photo/current`), uploaded by an administrator in the Edit Student, Edit Teacher and Create Account forms (see [`docs/miscellaneous-specs/PHOTO_UPLOAD_SPEC.md`](docs/miscellaneous-specs/PHOTO_UPLOAD_SPEC.md))
- Server-side pagination — most list pages still load the full collection client-side; cursor paging (`useCursorPages`, `lib/cursorPaging.ts`) is used by the audit log and the profile activity and audit cards

---

## Ideal projected completion state

The following represents the target completion state beyond the current build:

- **Lessons, Events and Announcements** — build the features behind the placeholder dialogs
- **Phase 2 schedule features** — room conflict detection, a bell schedule, and printable personal timetables (BACKLOG "Schedule and timetable"); the Schedule page already lays slots on real dates
- **Server-side pagination** — replace client-side `.slice()` with Firestore `startAfter` cursor pagination across all list pages
- ~~**Profile photo upload** — Firebase Storage integration~~ — built without Firebase Storage (photos are Firestore documents); the `photo_update` activity log entry exists
- **Messages / notifications** — in-app messaging between roles
- **Orphan institution safeguard** — super admin dashboard widget surfacing institutions with zero `institution_admin` users
- **Wider rules-test coverage** — the emulator rules tests (`rules-tests/`) cover exams, assignments, rubrics, lesson-note files, the offline outbox, a few user rules and the Realtime Database's large-file counters; the rest of `firestore.rules` is pinned only as source text

---

## Tech stack

| Layer               | Technology                          | Version          |
| ------------------- | ----------------------------------- | ---------------- |
| UI framework        | React                               | ^19.2.7          |
| Language            | TypeScript                          | ^6.0.3           |
| Build tool          | Vite                                | ^8.0.16          |
| Styling             | Tailwind CSS                        | ^4.3.1           |
| Routing             | react-router-dom                    | ^7.18.2          |
| Forms               | react-hook-form + Zod               | ^7.80.0 / ^4.4.3 |
| Backend / Auth / DB | Firebase (Auth + Firestore)         | ^12.15.0         |
| Firebase tooling    | firebase-tools (CLI, devDependency) | ^15.34.0         |
| PDF generation      | @react-pdf/renderer                 | ^4.5.1           |
| PDF reading/viewing | pdfjs-dist                          | 6.4.299          |
| Charts              | Recharts                            | ^3.8.1           |
| Calendar            | react-calendar                      | ^6.0.1           |
| Product tour        | nextstepjs                          | ^2.2.0           |
| Data fetching/cache | @tanstack/react-query               | ^5.103.2         |

> Versions above are transcribed from `package.json` at time of writing — check there directly if this drifts.

---

## Running the project

Contributors: read [CONTRIBUTING.md](../CONTRIBUTING.md) first. It covers setting up, which scripts to run (and which only the owner runs), and the commit and pull-request rules.

### 1. Install dependencies

```sh
cd sms-system
npm install
```

### 2. Configure environment variables

Copy the contents of `.env.example` to `.env.local` and fill in your Firebase project credentials (see [Environment Variables](#environment-variables) below).

### 3. Start the development server

```sh
npm run dev
```

The app will be available at `http://localhost:5173` by default.

### Other scripts

```sh
npm run build                    # type-check (tsc -b) + production build (output: dist/)
npm run preview                  # serve the production build locally
npm run lint                     # run ESLint
npx tsc -b                       # type-check only (the root tsconfig has no files of its own, so `tsc --noEmit` checks nothing)
npm run test                     # run Vitest once
npm run test:watch               # run Vitest in watch mode
npm run test:rules               # Firestore and Realtime Database rules tests in rules-tests/ on the emulators (needs Java; see Testing and code guards)
npm run test:e2e                 # Playwright specs in e2e/ (live Firebase project; see Testing and code guards)
npm run check:email-template     # validate docs/email-templates/first-sign-in-email.html
npm run version:bump -- minor --title "..."  # release: set the new version and turn Unreleased into its CHANGELOG entry (docs/VERSIONING.md)
npm run version:check            # check that package.json, package-lock.json and CHANGELOG.md agree
npm run version:extract -- 2.39.0  # print one version's CHANGELOG entry
npm run firebase:deploy:rules    # deploy firestore.rules only
npm run firebase:deploy:indexes  # deploy firestore.indexes.json only
npm run firebase:deploy:database # deploy database.rules.json (Realtime Database) only
npm run firebase:deploy          # deploy Firestore rules and indexes (not the Realtime Database)
npm run seed:bulk                # bulk stress-test institution (live by default; see scripts/README.md)
npm run teardown:bulk            # remove it again
```

Admin and maintenance scripts that use the Admin SDK (and so bypass `firestore.rules`) are listed in [`scripts/README.md`](scripts/README.md), with whether each is a dry run or live by default.

### Testing and code guards

- **Version files** — `versionConsistency.test.ts` fails when `package.json`, `package-lock.json`, `CHANGELOG.md` and `scripts/retro-versions.json` disagree; change the version only with `npm run version:bump` (see [`docs/VERSIONING.md`](docs/VERSIONING.md)). The **Version check** workflow (`.github/workflows/version-check.yml`) runs the same check on a pull request and also fails when code that ships changed without a higher version.

- **Unit tests** (`npm run test`, Vitest, `src/lib/__tests__`): many of them read source files as text (`?raw` imports, or the `*Source.ts` helpers that join the files a feature was split into) to pin guards such as "every query filters on `institutionId`" or "every student writer moves the class head-counts". A rename or reformat of a pinned line can fail one of them on purpose: update the pin together with the code.
- **Property tests** — the session engine (`src/lib/sessions/`) is also tested with generated inputs by [fast-check](https://fast-check.dev/) (`sessionEngine.property.test.ts`), which checks rules such as "no date twice" and "a cancelled date never shows" over many random subjects and changes; they run with `npm test`.
- **Recurring tasks** — the scripts to run on a schedule, such as the monthly submission files sweep (a reminder issue opens on the 1st), are in [`docs/maintenance/RECURRING_TASKS.md`](docs/maintenance/RECURRING_TASKS.md).
- **Fallow and Prettier** — `npm run quality` reports new dead code, duplication and complexity, and is advisory. `npm run format:files -- <paths>` applies the same formatting as saving in VS Code. Do not run `npm run format` yet. See [`docs/CODE_QUALITY.md`](docs/CODE_QUALITY.md); deferred work is in [`docs/BACKLOG.md`](docs/BACKLOG.md).
- **600-line limit** — ESLint's `max-lines` fails any TypeScript file over 600 counted lines. Files that must exceed it are listed with their own cap in `lint/maxLinesAllowList.json` (currently empty); `maxLinesAllowList.test.ts` fails on stale or loose entries.
- **zod** is imported only through `src/lib/zod.ts`, which turns off zod's compiled parsers (their `new Function` probe would be a Content-Security-Policy violation); `zodImport.test.ts` enforces it.
- **Rules tests** (`npm run test:rules`, `rules-tests/`) start the Firestore and Realtime Database emulators and run the real `firestore.rules` (as deployed, the copy without comments) and `database.rules.json` against them (Java 21 and a one-time emulator download are needed; they are kept out of `npm run test`). Today they cover the online exam rules (exams, questions and key, attempts, grades, extra time, the delete cascade), the exam audit events and who may create results, assignments (the delete cascade, frozen rubrics, rubric scores, chunked submission uploads with their gates and space counters, their removal on schedule, and the admins' Free space now query and the pause switch), rubrics, lesson-note files, the offline outbox, session-change saves (the app's own transaction) and senior teachers reading their subjects' registers, parents' class links, senior teachers reading their department's teachers, and the Realtime Database's large-file counters, download records and membership records (`rtdbFiles.rules.test.ts`, `rtdbMembers.rules.test.ts`); other rules (the lesson-note documents among them, `lessonNoteClassesRules.test.ts`) are pinned only as source text.
- **Playwright** (`npm run test:e2e`, specs in `e2e/`) drives a real browser against `npm run dev` and a **live Firebase project**: QA accounts and institution names come from `.env.qa` and some specs use `scripts/service-account.json`, both git-ignored. The institution the specs run against is `QA_INSTITUTION_NAME` (with `QA_INSTITUTION_ID`, printed by `scripts/setup-qa-institution.mjs`); every fixture address starts with `QA_EMAIL_PREFIX` and the fixture department and term are `QA_DEPARTMENT_NAME` and `QA_TERM_NAME` (defaults `QA Department` and `QA Term`), all read through `e2e/qa-names.ts`. `e2e/04` also needs `QA_CUSTOM_INSTITUTION_ID`, which `e2e/00` writes when it creates the custom-mode institution. Do not run `e2e/00` (creates institutions) or `e2e/04` (leaves pending registrations) casually. The project it uses is the production one, so its reads come out of the same Spark quota (50,000 a day) as real users': a full run of `e2e/08` to `e2e/32` costs roughly 20,000 reads (a rough estimate, not measured). Run the full suite at most once a day, check Usage in the Firebase console first, and rerun only the failing spec files.

The `firebase:deploy*` scripts require the Firebase CLI to be authenticated locally (`firebase login`, interactive) and targeting the correct project — see [Firebase](#firebase) below.

---

## Environment variables

Copy the contents of `.env.example` to `.env.local` and replace each placeholder with the real value from your Firebase project's settings page (**Project Settings → General → Your apps → SDK setup and configuration**).

```env
VITE_FIREBASE_API_KEY="string-of-characters"
VITE_FIREBASE_AUTH_DOMAIN="string-of-characters"
VITE_FIREBASE_PROJECT_ID="string-of-characters"
VITE_FIREBASE_STORAGE_BUCKET="string-of-characters"
VITE_FIREBASE_MESSAGING_SENDER_ID="string-of-numbers"
VITE_FIREBASE_APP_ID="string-of-characters"
VITE_FIREBASE_APPCHECK_SITE_KEY="string-of-characters"
VITE_FIREBASE_APPCHECK_DEBUG_TOKEN="string-of-characters"
VITE_FIREBASE_DATABASE_URL="https://<project-id>-default-rtdb.firebaseio.com"
VITE_SINGLE_SESSION_ENABLED="true"
VITE_EMAIL_ENABLED="true"
VITE_APP_URL="https://your-app.example"
VITE_LANDING_ENABLED="true"
```

`VITE_FIREBASE_DATABASE_URL` is **required in every environment** (large attachments and the one-session-per-account lock use the Realtime Database; copy the exact URL from the console, no trailing slash). `VITE_FIREBASE_APPCHECK_SITE_KEY` is the reCAPTCHA key App Check uses; `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN` is read in development only. `VITE_SINGLE_SESSION_ENABLED`, `VITE_EMAIL_ENABLED` and `VITE_APP_URL` are production-only switches (the session lock, the "Send sign-in email" button and the link it sends): leave them unset in development, previews and e2e. `VITE_LANDING_ENABLED` turns on the public landing page at `/` (off until launch; [docs/miscellaneous-specs/LANDING_PAGE_SPEC.md](docs/miscellaneous-specs/LANDING_PAGE_SPEC.md)). Each is explained in `.env.example`.

### `VITE_USE_MOCK_DATA` (development only)

In **production builds the app always reads and writes Firestore**; there is nothing to configure. In development (`npm run dev`) the data source defaults to `blank` (empty states, no Firestore reads), or to `mock` (static arrays under `src/dev/mock`) when `VITE_USE_MOCK_DATA=true` is set in `.env.local`. A floating selector in the bottom-right corner (development only) switches between `mock`, `blank` and `live` for the session; it stores the choice in `localStorage` under `sms_data_mode_v2`, and a reload applies it. `docs/FEATURE_FLAG_DATA_MODE.md` has the details.

```env
VITE_USE_MOCK_DATA=true
```

> **Important:** The institution onboarding wizard (`/onboard-institution`) and the create-user page (`/create-user`) always write to real Firebase Auth and Firestore, whatever the data mode, because they call Firebase Auth directly. Valid Firebase credentials are required to use these pages even with `mock` data.

---

## Firebase

### Security rules

The authoritative Firestore security rules and composite indexes are tracked in the repo — `firestore.rules` and `firestore.indexes.json` — and deployed via the Firebase CLI (`npm run firebase:deploy`, or the `:rules` / `:indexes` variants individually). The Firebase Console's Rules/Indexes tabs reflect whatever was last deployed from these files; do not hand-edit rules or indexes in the Console. `.firebaserc` pins the CLI to the `school-sms-v1` project. The deploy uploads `rules-build/firestore.rules`, a copy that its predeploy step writes (`scripts/build-deploy-rules.mjs`) without the comments and with short internal names, because the commented file is over Firebase's 256 KB source limit and the full names would pass its 256,000-byte compiled limit. So the Console shows the rules without comments and with names such as `za` and `zb`; `rules-build/names.json` maps them back, and `firestore.rules` stays the file to read and edit (see "Deploying" in [`docs/firebase/firebase-rules.md`](docs/firebase/firebase-rules.md)).

[`docs/firebase/firebase-rules.md`](docs/firebase/firebase-rules.md) documents the rule patterns and rationale (not a copy of the rules themselves) plus a historical pre-CLI snapshot for reference.

The Realtime Database rules (large lesson-note and assignment files, the one-session-per-account lock, the usage counters and the large-file pause switches) are tracked in `database.rules.json` and deployed with `npm run firebase:deploy:database` (or `npx firebase deploy --only database`); `firebase:deploy` does not include them.

The institution-nesting overhaul is complete (v2.0.0): every school's data lives under `institutions/{institutionId}/…`; only `users`, `institutions`, `student_parents` and `registration_directory` stay top-level. [`docs/overhaul/FIRESTORE_INSTITUTION_NESTING_SPEC.md`](docs/overhaul/FIRESTORE_INSTITUTION_NESTING_SPEC.md) records how it was done.

Key rule patterns:

- **Role + institution scoping** — every read and write is gated on the caller's `role` and `institutionId`, resolved by a `get()` on `users/{uid}` at rule evaluation time.
- **`score ≤ maxScore`** — enforced in the Firestore `results` rules, not just in the client-side Zod schema.
- **`canGenerateSchedule` flag** — senior teachers can only write to `timetable_slots` if their `users/{uid}` document has `canGenerateSchedule: true`.
- **Collection Group queries** — `activity_log` and `audit_log` are accessible via `collectionGroup()` queries; both are covered by Collection Group rules.

### Free-tier considerations (Spark plan)

| Resource            | Spark limit    | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore reads     | 50,000 / day   | Most former `onSnapshot` listeners (Students/Teachers/Parents, plus ~55 reference-data dropdowns across terms/classes/subjects/departments/houses) are now cached, deduplicated reads via TanStack Query on top of an in-memory Firestore cache (LRU, so resume-token delta billing still applies within a session; a page reload starts cold and nothing personal is kept on the device after sign-out) — see `docs/miscellaneous-specs/FIRESTORE_READ_CACHING_SPEC.md` and issue #51. The dashboard head-counts use `count()` aggregations, not document listeners. Both Attendance registers intentionally stay on a live `onSnapshot` while a register is open (with an encrypted working copy for offline use); the Gradebook grid loads once with `getDocs`. This 50,000/day quota is pooled across the whole Firebase project, not per institution, so read pressure still grows with institution size and concurrent active sessions (see overhaul spec section 14). Since then (2026-10-19) the cache windows are named in one file (`src/lib/queryPolicies.ts`: reference data 10 minutes, people lists 5, live data 60 seconds), list-page listeners are shared and kept open 5 minutes (`src/lib/sharedListener.ts`), and class head-counts are stored on the class documents (`docs/ISSUES_AND_GAPS.md` #61 and #62). |
| Firestore writes    | 20,000 / day   | Low-frequency writes; no concern at current scale.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Firestore deletes   | 20,000 / day   | Low-frequency; no concern at current scale.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Authentication MAUs | 10,000 / month | Sufficient for pilot-scale school deployments.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Storage             | None on Spark  | Not available: Cloud Storage for Firebase needs the Blaze plan since 2026-02-03. Profile photos, logos and files up to about 500 KiB are Firestore documents, lesson-note and assignment files over that are Realtime Database blobs, and student submissions of up to 15 MB (12 files, 5 MB each) are Firestore chunks of up to 900 KiB.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**Watch out for:** the `me()` security rule helper issues a `get()` on `users/{uid}` for every rule evaluation. Helpers that look up another document (for example a subject's `teacherIds`, or an exam for its attempts) add another. Enable Firebase Usage Alerts in the Console before onboarding real users.

---

## Feature guides

### User Guide — [`docs/guides/USER_GUIDE.md`](docs/guides/USER_GUIDE.md)

A full manual for every role — institution admin, senior/regular teacher, student, and parent — covering every feature area from account setup through report cards and attendance registers. Start here for "how do I use feature X" questions.

### Demo & Testing Guide — [`docs/guides/DEMO_TESTING_GUIDE.md`](docs/guides/DEMO_TESTING_GUIDE.md)

An end-to-end walkthrough script (institution profile wizard → attendance register → report card PDF generation) intended for demoing the platform to prospective clients or manually verifying the full flow after changes. Assumes a fresh Firestore instance and the app in Live mode.

Two manual verification walkthroughs also live in `docs/guides/`: [`ONBOARD_INSTITUTION_VERIFICATION_GUIDE.md`](docs/guides/ONBOARD_INSTITUTION_VERIFICATION_GUIDE.md) and [`SCHEDULE_VERIFICATION_GUIDE.md`](docs/guides/SCHEDULE_VERIFICATION_GUIDE.md).

Additional feature-specific specs and implementation plans live under `docs/` (attendance, report-card, brand-data, subject-form, disciplinary actions, walkthrough tour, and the completed Firestore nesting overhaul under `docs/overhaul/`) — consult the relevant subfolder before modifying that feature.

---

## Deployment

The project is deployed via **Vercel**. The `sms-system/` subdirectory is the Vite project root.

### Vercel configuration

Set the following in Vercel's project settings (**Settings → Environment Variables**):

- All `VITE_FIREBASE_*` variables from `.env.local`, including `VITE_FIREBASE_DATABASE_URL`
- `VITE_SINGLE_SESSION_ENABLED`, `VITE_EMAIL_ENABLED` and `VITE_APP_URL` for production (see [Environment variables](#environment-variables))
- `VITE_LANDING_ENABLED` only where the landing page should show (a preview until launch); changing it needs a redeploy

Set the **Root Directory** to `sms-system` in Vercel's build settings.

**Build command:** `npm run build`
**Output directory:** `dist`

### Releases

Each merge to `main` that raises the version is tagged `v<version>` and gets a GitHub Release by `.github/workflows/release.yml`, with that version's CHANGELOG entry as its notes. The workflow never commits, so it does not start another Vercel deploy. Rules and indexes are not deployed by it: follow the entry's **Deploy notes**. See [`docs/VERSIONING.md`](docs/VERSIONING.md).

### Security headers

`vercel.json` sends security headers on every response: `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Frame-Options`, `Strict-Transport-Security`, and a **`Content-Security-Policy-Report-Only`** policy. The policy is report-only on purpose: it reports what it would block and blocks nothing. Check a preview deployment's console for violations before renaming the header to `Content-Security-Policy`; `src/lib/__tests__/vercelConfig.test.ts` pins the header set.

### SPA routing

The app uses client-side routing via react-router-dom. `vercel.json` sends every path except `/`, `/assets/` and `/sw.js` to `/app.html`, a copy of the app's `index.html` that every build writes; `/` is the real file `dist/index.html` (the app, or the landing page when `VITE_LANDING_ENABLED` is on; see [docs/miscellaneous-specs/LANDING_PAGE_SPEC.md](docs/miscellaneous-specs/LANDING_PAGE_SPEC.md)). If deploying elsewhere, configure the server the same way: `/` serves `index.html`, every other route serves `app.html`.

### Production checklist

- [ ] All `VITE_FIREBASE_*` environment variables set in the deployment platform
- [ ] `VITE_FIREBASE_DATABASE_URL` (and, for production, `VITE_SINGLE_SESSION_ENABLED`, `VITE_EMAIL_ENABLED`, `VITE_APP_URL`) set in the deployment platform
- [ ] `firestore.rules` and `firestore.indexes.json` deployed via `npm run firebase:deploy` (see [Security rules](#security-rules))
- [ ] `database.rules.json` deployed via `npm run firebase:deploy:database`
- [ ] At least one `super_admin` user document exists in Firestore
