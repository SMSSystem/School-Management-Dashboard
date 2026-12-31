# Backlog

Work the owner has chosen to do later. Each entry says what it is, why it waits and what would start it. Known limits and bugs stay in [`ISSUES_AND_GAPS.md`](ISSUES_AND_GAPS.md).

Move an entry out when the work starts or the owner drops it. Keep school data out of this file, because the repository is sometimes public.

## Code quality

### Full shared parser for the admin scripts

- **What:** move argument parsing and Firestore setup into `scripts/adminCli.mjs`, across about 20 scripts. It holds only usage printing and the key check today. `rename-institution.mjs` and `remove-orphan-auth-accounts.mjs` also still have their own key check, and `prune-stale-subject-enrollments.mjs` and `recount-class-populations.mjs` their own `--institution` check, because tests pin that text.
- **Why it waits:** it means rewriting safety tests such as "a dry run unless `--live`" and changing scripts that write to production. Flags are also part of the scripts' interface, so behaviour must not change.
- **Starts when:** a parsing bug has to be fixed in several scripts, or several new scripts are about to be written.

### Hold the register week as an ISO date string

- **What:** the General and Subject Attendance pages keep their week as a `Date` read through its UTC fields, with `getWeekStart`, `addDays` and `toISO` in `generalAttendanceLogic.ts` as thin adapters over `isoDate.ts`. Hold the week as a "YYYY-MM-DD" string instead, like the Schedule, and delete the adapters.
- **Why it waits:** the adapters are correct since PR A2 of the public holidays work, and the change touches both register pages, the prefetch and their tests for no visible gain.
- **Needs:** both register pages, `prefetchRegisters.ts`, `AttendanceScopeModal` and the `generalAttendanceLogic` tests moved over together.
- **Starts when:** the next change to the register pages' week handling.

### Merge remaining app clones

- **What:** consolidate duplicated code not already marked as kept in `ignoredClones`, starting with `FeedbackCommentForm` and `ResultForm`. `npx fallow dupes` lists the candidates.
- **Why it waits:** merging can change behaviour, so each pair needs its own decision.
- **Starts when:** a change has to be made in both copies of a pair.

### Repo-wide format

- **What:** run `npm run format` across the repository in its own pull request.
- **Why it waits:** a trial changed 1,165 files, failed 289 tests that pin source text and put 12 files over the 600-line limit. The built bundle also differed, and that was not checked in a browser.
- **Needs:** guard-test repairs that keep each check, file splits, a browser check, and a refresh of `ignoredClones`.
- **Starts when:** mixed formatting costs more than the pull request would, such as when noisy diffs regularly slow reviews.

### Run tests and lint in CI

- **What:** a workflow that runs `npm test` and `npm run lint` on every pull request. Today they run by hand, and in the daily Dependency security workflow, which tests only its own updates.
- **Why it waits:** nobody has needed it yet. Cost is no longer a reason: the repository is public, so Actions minutes are free. To stop a failing pull request from merging, it would also need to be a required status check in a ruleset on `main`.
- **Starts when:** a broken test or lint error reaches `main`, or more people start contributing.

### Review exports only tests use

- **What:** about 210 exports are used only by tests, listed by `npm run quality:prod`. Decide which are deliberate test seams and which are code that only a test keeps alive.
- **Why it waits:** most are expected to be deliberate, so the review is unlikely to find much, and each one needs a judgement.
- **Starts when:** the periodic review has time, or the number grows noticeably.

### Remove the glob override for workbox-build

- **What:** `package.json` `overrides` pins `glob` to 14.0.5 under `workbox-build` (added with slice E). `workbox-build` 7.4.1 asks for `glob` ^11, which has a moderate advisory (GHSA-3g3m-2fjr-6pw4, fixed in 14.0.2). It's a build tool only, never shipped. Remove the override, then check `npm ls glob` and `npm audit`.
- **Why it waits:** no `workbox-build` release asks for a fixed `glob` yet.
- **Starts when:** a `workbox-build` (or `vite-plugin-pwa`) release depends on `glob` 14.0.2 or later.

### ESLint depth and catch rules

- **What:** add ESLint `max-depth: 3` and `max-nested-callbacks` as **warnings** (shallow nesting, per [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md)), and a rule that fails on an empty or unexplained `catch`; then review the existing empty and comment-only catches (~66) and the `.catch(() => {})`-style swallowers (~28).
- **Why it waits:** warnings are noisy to introduce across the codebase, and the catch review is a judgement per site.
- **Starts when:** a focused tooling PR, after the principles land.

### Mutation and property-based testing

- **What:** StrykerJS (with the Vitest runner) on the pure helpers, run by hand or on a schedule; fast-check property tests for the parsers and formatters (spreadsheet/Word imports, phones, dates, rubric files).
- **Why it waits:** each is its own tooling PR with the owner's go-ahead, and mutation runs are slow.
- **Starts when:** the owner schedules the testing work.

### Bundle budget and Lighthouse

- **What:** a bundle-size budget in the build, and Lighthouse runs on the sign-in pages and a few signed-in pages (no extra Firebase writes), as the lab check for the Core Web Vitals budgets.
- **Why it waits:** field measurement waits for the backend; lab checks come first but are not blocking anything yet.
- **Starts when:** the performance pass.

### Core Web Vitals field measurement

- **What:** measure LCP, INP and CLS from real sessions (web-vitals), once there is somewhere to send them that costs no Firebase writes.
- **Why it waits:** needs the backend, or a free sink.
- **Starts when:** the backend lands.

### jsx-a11y across `src`, and an axe sweep

- **What:** run jsx-a11y lint across `src` (today only `src/landing/**`), and add an axe end-to-end spec that sweeps the main pages across all seven roles, using the production read quota carefully.
- **Why it waits:** jsx-a11y across `src` will flag a backlog of fixes; the axe sweep spends read quota.
- **Starts when:** the accessibility pass, after the worst fixes land.

### Browserslist / build target

- **What:** add a browserslist and build target matching the supported browsers (last two of Chrome, Edge, Firefox, Samsung Internet; Safari 16.4+).
- **Starts when:** a focused tooling PR.

### Sign-in pages without JavaScript

- **What:** the login, register and forgot-password pages render and explain themselves without JavaScript, pre-rendered like the landing page.
- **Why it waits:** sizeable; the pages are app routes today.
- **Starts when:** the owner schedules it.

## Offline and local data

The first offline release keeps a teacher's unsent work safe when the connection drops after they have signed in. The entries below go further and are deferred.

### Full cold start offline

- **What:** open the app and work with no internet at all, including after closing the tab or restarting the device. The service worker (slice E) already keeps the app's code, so the app itself loads offline; what's missing is a sign-in that survives closing the tab, and class lists stored on the device.
- **Why it waits:** it reverses two privacy decisions: sign-in ending when the tab closes, and no personal data left in the browser (issue #51). Class lists on a shared computer need their own protection, and iOS limits need testing on real devices.
- **Starts when:** evidence from a school shows teachers often begin the day with no connection. Build it together with trusted device mode.

### Trusted device mode

- **What:** an opt-in mode for personal devices only, as the safe route to cold start. A person marks a device as theirs, which allows a longer sign-in and class lists on that device. It needs a way to see and remove trusted devices, including remotely for a lost device, and a shorter idle limit or a local unlock.
- **Why it waits:** it is only useful with cold start. It also needs a decision on who may trust a device and how a shared computer is kept out, because nothing in a browser proves who owns a device.
- **Starts when:** cold start offline is approved.

### Reviewable late sync for exam answers

- **What:** exam answers that reach the server after the deadline are stored separately and flagged, and a teacher accepts or rejects them. The rules today refuse any save or submit after the deadline plus 60 seconds. It needs new rules, a review screen, and limits so that late answers cannot change a graded attempt.
- **Why it waits:** it weakens the deadline, which the exam design relies on. The owner needs to set a fairness policy, because device clocks cannot prove when an answer was written and a student could stay offline on purpose.
- **Starts when:** real exams are lost to connection failures and the existing local answer backup is not enough.

### SQLite for everything

- **What:** investigate SQLite (WebAssembly with the browser's private file system) as the single local engine, holding both the queue of unsent work and local read data, rather than IndexedDB for the queue and SQLite for reads.
- **Why it waits:** the queue does not need SQL, and IndexedDB needs no download, worker or WebAssembly. SQLite adds about 130 to 180 KB gzipped plus a `.wasm` file (an estimate), and one-connection limits that are awkward with per-tab sign-in. Its browser persistence is also still maturing, which matters for the only copy of unsent work.
- **Starts when:** the SQLite test build passes its checks and shows that one engine is simpler than two.

### Session changes in the offline outbox

- **What:** let a teacher postpone, cancel or add a session with no connection, queued like registers and sent later.
- **Why it waits:** spec decision SC9 keeps session changes online only: each save is a transaction that checks saved registers and other editors, which can't be done offline, and a queued change could clash with a register saved meanwhile.
- **Starts when:** teachers say they need to move sessions where there is no connection.

### Unsaved work kept across a sign-out (drafts)

- **What:** keep unsaved changes as an encrypted draft that only the same account can read, for 24 hours, so they come back after an inactivity sign-out or the person's own Sign Out. Drafts are encrypted with the person's own key, as the downloaded submission files already are, and never go to Firebase: at most one read per sign-in, for the key, and only when a draft waits. After sign-in a dashboard banner lists each draft with Open and Discard, and opening the page fills it back in with an Undo. First screens: lesson plans, exam work (the builder and a student's answers), gradebook marks, the General and Subject attendance registers, and the Student Groups editor. The decisions so far are in [INACTIVITY_WARNING_SPEC.md](miscellaneous-specs/INACTIVITY_WARNING_SPEC.md), "Later".
- **Why it waits:** it needs its own spec, written after the countdown dialog (SMS-172) merges. Each screen keeps its own form state, so drafts are added one screen at a time, each with a rule for a record that changed on the server meanwhile.
- **Starts when:** the owner asks for the drafts spec.

## Navigation and refreshing

### Refresh button in the top bar

- **What:** a button in `TopHeader` that re-reads what the current page is using and redraws the page, without reloading the browser tab. A short message then offers "Refreshed. Still looks wrong? Reload the app" for a full reload. It has a 30-second cooldown, is off while offline and during a running exam, and asks first when there is unsaved work.
- **Needs:** many pages read outside the shared query cache, so the page has to be remounted, using a refresh key around the routes in `App.tsx`. Paged lists need their own handling (`useCursorPages` warns against re-reading a single page). Live listeners are already current and `gradeTrackingCache` is large, so both are skipped.
- **Why it waits:** every press costs reads from the shared daily 50,000. One press on Students reads one document per person in the school, so a 1,000-person school gets about 50 presses a day across everyone. The most visible reason for it, new accounts missing from lists, is already fixed (issue #82).
- **Starts when:** the owner schedules it, or people often report stale pages.

### Confirm before refreshing with unsaved work

- **What:** ask before a refresh only when there is unsaved work. Our own dialog can cover the new refresh button and the keyboard shortcuts (F5, Ctrl+R, Cmd+R) on a desktop.
- **Limits:** browsers don't allow a custom dialog for their own reload button, closing the tab or typing an address, so those get the browser's generic box, and iOS Safari reportedly shows nothing. Work must still be saved as it goes rather than rely on a prompt.
- **Needs:** the existing unsaved-changes guard (`NavigationGuardProvider`) has only two callers, so it must be added to pages that lack it, such as the gradebook, `FormModal` forms, profile and create-user. Forced sign-outs and app-driven reloads must never be stopped. The sign-out reload already gets past every leave-page guard (`lib/unloadBypass.ts`, since SMS-172); the app-driven reloads (`chunkReload.ts`, `PageErrorBoundary.tsx`) would need the same.
- **Why it waits:** it is most useful alongside the offline outbox, which changes what counts as unsaved. Pages that join the guard also each need testing.
- **Starts when:** the outbox's first phase starts, or lost edits are reported sooner.

### Let the other dialogs close when the connection drops mid-save

- **What:** a dialog that passes `busy` to `DialogShell` can't be closed while it saves, and a Firestore write waits for the server, so losing the connection mid-save leaves the person stuck until it returns or they reload. The gradebook's Add column and Edit column were fixed in v2.73.0 with `hooks/useDialogWrite.ts`: they can be closed while offline, a note and a toast say the write isn't confirmed, and a second toast says how it ended. Go through every other dialog whose `busy` covers an online-only save (Grade, Convert to Gradebook, the house, account, calendar, registration, rubric, exam-result and lesson-plan dialogs) one by one.
- **Decide separately:** the exam's Submit. Closing it mid-submit could make a student think the exam wasn't handed in.
- **Why it waits:** each dialog's write can settle late in its own way (a list that has moved on, a dialog reopened for someone else), so each needs its own check.
- **Starts when:** with the `FormModal` rebuild, or sooner if someone reports a dialog that won't close.

### Run the dialog checks in CI

- **What:** `npm run test:e2e:dialogs` checks the shared dialog in Chromium, Firefox and WebKit, with no Firebase, but only when someone runs it by hand. A GitHub Actions job on pull requests that touch dialogs (install the three browsers, run `playwright.dialogs.config.ts`) would catch a browser-specific break before merge.
- **Why it waits:** the owner kept PR 1 (v2.71.0) to the dialogs themselves, and the job adds a few minutes of browser installs to those pull requests.
- **Starts when:** with the `FormModal` rebuild, which changes every create and edit form, or sooner if a dialog breaks in one browser after a merge.

### FormModal on DialogShell

- **What:** `FormModal` (26 files, 67 uses) has no dialog semantics at all: no role, no Escape, no focus placement or return (ISSUES_AND_GAPS #28). Rebuild it on `DialogShell` so every create and edit form gets the same top layer, keyboard and screen-reader behaviour.
- **Why it waits:** it is the largest single change of the three, and many tests pin its markup.
- **Starts when:** next. Every other modal is on `DialogShell` since PR 2b of the top-layer work (`docs/miscellaneous-specs/DIALOGS_SPEC.md`).

### Dialog and page sizes in dvw

- **What:** switch every remaining `vw` size to `dvw`, which the owner prefers: the dialogs' `--dialog-unit` and three more sizes in `src/index.css`, and `vw` in seven component files. *Landing page done (SMS-175):* its root size and the phone frame in `src/landing/` use `dvw`, with a `vw` fallback for the root. Check each from a narrow phone to a 3840px screen. The signed-out pages already use `dvw` since v2.121.0 (`--public-unit`).
- **Why it waits:** for width, `dvw` and `vw` are the same size on today's screens, so nothing is broken; it is a consistency clean-up that touches every dialog.
- **Starts when:** with the `FormModal` rebuild, which already changes every dialog.

## Accessibility

### Names for the remaining form fields, and button contrast

- **What:** the axe check of the Result and Feedback Comment forms (clean-up C3, 2026-11-28) found fields screen readers can't name, because their labels aren't tied to them: the shared `InputField` in its plain look (Assessment Name, Score, Max Score, Date) and the Assessment Type and Conduct dropdowns. It also found low contrast on the forms' `bg-blue-400` Create and Submit buttons and on the grey "(select up to 5)" hint. C3 fixed only the Term, Subject, Class, Teacher and Student pickers. Buttons in the school's colour were fixed separately in v2.71.0: they are deepened to 4.5:1 with white text (`lib/brandContrast.ts`).
- **Why it waits:** `InputField` is used by most forms, so tying its labels changes many pinned tests at once, and the button colours are a design choice.
- **Needs:** `InputField` giving every label a `for` (as its roomy look does), the two dropdowns moved onto `PickerField` or given labels, darker button and hint colours, and an axe run across the forms in both themes.
- **Starts when:** the owner schedules an accessibility pass, or before the app is offered more widely.

### Proportional scaling across the dashboard

- **What:** dialogs grow in proportion on very wide screens since v2.71.0 (their sizes are multiples of `--dialog-unit` in `src/index.css`, the landing page's curve: 16px up to 1440px wide, then growing with no upper limit). The rest of the dashboard, and text written in `rem` inside dialogs, stays at 16px. Grow it all the way the landing page does: the root font size `max(100%, calc(50% + 0.556vw))` with sizes in `rem`, then check every page from a narrow phone to a 3840px screen. *Signed-out pages done (v2.120.0):* `.public-scale` in `src/index.css` re-sets Tailwind 4's theme variables (`--spacing`, `--text-*`, `--radius-*`, `--container-*`) from a `--public-unit` on this curve, so every utility class inside `PublicPageShell` scales with no markup changes. The dashboard could use the same method in place of rewriting its sizes in `rem`. Since v2.121.0 `--public-unit` is written in `dvw` (see "Dialog and page sizes in dvw").
- **Why it waits:** it changes the size of every page at once, so each needs a look on a wide screen, and fixed pixel sizes (charts, tables, the register grids) need converting first.
- **Starts when:** the owner schedules it, or the app is used on large classroom screens.

### Dashboard colours on named tokens

- **What:** the signed-out pages draw every colour from named tokens with a light and a dark value (`src/public-theme.css`, v2.122.0), so they have no `dark:` classes and a test checks their contrast in both themes. The dashboard still uses about 2,500 gray classes, each with a `dark:` partner. Move it onto tokens the same way, in slate, as the design principles ask.
- **Why it waits:** it touches every page; it belongs with the design clean-ups, page by page, each checked in both themes.
- **Starts when:** the first design clean-up PR.

## Design system

These carry out [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) across the dashboard. They are clean-ups of the live app, done page by page in the order the owner schedules, each checked in both themes. The colour-token work builds on "Dashboard colours on named tokens" (Accessibility) and the scaling work on "Proportional scaling across the dashboard" and "Dialog and page sizes in dvw".

### Brand, neutral and status token ramps, and DESIGN_SYSTEM.md

- **What:** generate 50–900 ramps as tokens — brand (derived per school by sweeping lightness at constant hue with `color-mix`/oklch), neutral slate, and each status colour — then write `DESIGN_SYSTEM.md` from the code as it then is, including the full colour-theory section (wheel, hue/value/chroma, harmony, simultaneous contrast, temperature, symbolism) worked through with the real palette.
- **Why it waits:** the ramps want the token clean-up ("Dashboard colours on named tokens") done first, and the system doc is written from the cleaned-up code, not ahead of it.
- **Starts when:** after the first colour clean-up PRs.

### One button style

- **What:** one primary style in the school's brand colour, one secondary (neutral outline), one destructive (red-600); retire the sky-500/600, blue-400 and slate-900 button variants.
- **Why it waits:** it touches many screens and is a visible change; belongs with the design clean-ups.
- **Starts when:** the first design clean-up PR.

### A type scale with a 12px floor

- **What:** nothing under 12px; 14px body/tables, 16px long-form; replace the `text-[10px]`/`text-[11px]` uses (~31) and audit the 859 `text-xs` uses.
- **Why it waits:** it changes text size across the app; do it page by page.
- **Starts when:** the design clean-ups.

### A focus-ring style, and remove bare `outline-none`

- **What:** one focus ring (≥2px at 3:1, both themes); remove the ~71 bare `outline-none` uses that leave no visible focus.
- **Why it waits:** it touches many components; belongs with the clean-ups.
- **Starts when:** the design clean-ups, or sooner as a focused accessibility PR.

### Page titles per route, and a skip link

- **What:** every route sets its own `<title>` (today they share one, WCAG 2.4.2); add a skip link to main content (2.4.1).
- **Starts when:** a focused accessibility PR.

### One `<h1>` per page, and the Home headings

- **What:** one page `<h1>` each; fix Home (stat numbers are `<h1>`, labels `<h2>`) and the pages with no `<h1>` (General, Subject, My/Child Attendance) or two (Institution Profile, Create Account).
- **Starts when:** the design clean-ups.

### Table captions and `th scope`

- **What:** give data tables a caption and `<th scope>`; wide tables get a labelled, keyboard-focusable sideways-scroll region with a sticky header/first column.
- **Starts when:** the design clean-ups.

### Icon-button names, and nested link+button rows

- **What:** every icon-only button gets an accessible name (and matching `title`); fix the people/classes/houses/terms/subjects rows that nest an unnamed button inside a link.
- **Starts when:** a focused accessibility PR.

### Native `title` + `Tooltip` sweep, and `aria-disabled`

- **What:** give every interactive element a native `title` equal to its accessible name; add the shared themed `Tooltip` to icon-only buttons; move disabled controls to `aria-disabled` so they stay focusable.
- **Why it waits:** it touches shared components and many call sites.
- **Starts when:** after the shared `Tooltip` exists.

### Target sizes

- **What:** raise controls under 24px (sidebar group toggles 15px, show-password 16px, "Add condition" 16px, 28px icon buttons) to 24px, and 44px on touch.
- **Starts when:** the design clean-ups.

### Chart legend contrast, a colour-blind-safe palette, and a text alternative

- **What:** one colour-blind-safe categorical palette checked in both themes; legends that pass contrast (today 1.7–2.8:1 at 11px); a text or table alternative for each chart; fix the dark-mode donut's white centre.
- **Why it waits:** lands with the chart palette in `DESIGN_SYSTEM.md`.
- **Starts when:** with the token ramps.

### One empty-state pattern

- **What:** one empty-state component in place of today's mix (a bare line, "No data to display.", or a card).
- **Starts when:** the design clean-ups.

### Retire the starter-template PNG icons and `lama*` colours

- **What:** replace the remaining PNG icons in `public/` (used in ~13 places) with lucide icons, and remove the starter template's `lama*` colour names (~77 uses) in favour of the slate tokens.
- **Why it waits:** it touches many screens and overlaps the colour-token clean-up ("Dashboard colours on named tokens").
- **Starts when:** the design clean-ups, alongside the colour-token work.

### High-contrast pass (`prefers-contrast: more`)

- **What:** stronger borders and focus under `@media (prefers-contrast: more)`.
- **Why it waits:** needs the token ramps first.
- **Model:** the landing page has had both `prefers-contrast: more` and `forced-colors: active` rules since v2.137.0 (`src/landing/landing-contrast.css`, checked by `landingContrast.test.ts` and `e2e/landing/contrast.spec.ts`).
- **Starts when:** after the ramps.

### Pagination component fix-up, and "Load more" for feeds

- **What:** make `Pagination` a labelled `<nav>` with `aria-current="page"`, 44px targets, the page held in the URL, and focus/scroll moved to the list top on change; give feeds (announcements, activity) a "Load more" button; keep one page-size constant per list kind.
- **Why it waits:** it is used in ~27 places and pins tests.
- **Starts when:** the design clean-ups, or the next change to a paginated list.

### People lists as cards under 768px

- **What:** students, teachers and parents lists become stacked cards under 768px instead of a table that spills out of its card.
- **Starts when:** the design clean-ups, or a responsive fix for the cut-off Actions column.

### Relative units sweep

- **What:** move the remaining `px`, `vw` and `h-screen`/`vh` uses onto relative units (`rem`/`em`, `dvw`, `svh`), per the unit rules in [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md). Extends "Dialog and page sizes in dvw".
- **Starts when:** with the proportional-scaling work.

## People lists

### Filters left for later

- **What:** decided-later items from [`PEOPLE_LIST_FILTERS_SPEC.md`](miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md) section 15:
  - filters kept in the page URL (bookmarks, Back and Forward);
  - a count on each letter chip;
  - search that also matches email;
  - an institution picker so super_admin can use the Students, Teachers and Parents lists (today they are empty: institution `"*"`);
  - a rule that checks gender values on `users` writes;
  - Parents and Spectators name cells on the shared `PersonCell`;
  - an Edit spectator form (name, phone, gender): since PR B a spectator's gender can only be set on Create Account.
- **Why it waits:** the owner kept PR A and PR B to the agreed scope (P7, P8, and the PR B answers of 2026-12-03); each item above is its own decision.
- **Starts when:** the owner picks one, or after PR B and PR C ship.

## Schedule and timetable

### Personal timetables to print, download and share

- **What:** a timetable for each student, built from their class or classes and only the subjects they take, laid out as a printable weekly grid (days across, times down, rooms and teachers). Everyone can print it or save it as a PDF or an image for the timetables they may view: students their own, parents each child's, teachers their own teaching week (senior teachers any they may view), and admins and spectators any class's or teacher's, possibly a whole class or year at once.
- **Why it waits:** the Schedule page redesign (`docs/miscellaneous-specs/SCHEDULE_PAGE_REDESIGN_SPEC.md`) comes first, and its week builder (`lib/schedule/weekSchedule.ts`) is what the export would draw from. It also needs decisions on the paper layout (A4 portrait or landscape, one week or the term's pattern), on whether exports carry the school's logo, and on bulk export cost (a whole year means many reads at once).
- **Needs:** reuse the app's existing PDF tooling (`@react-pdf/renderer`, as the attendance, report card and rubric PDFs do) loaded on demand so it stays out of the main bundle; an image export (PNG) and a print stylesheet; no new data, since it reads the same `timetable_slots`.
- **Starts when:** the redesign has shipped, or a school asks for printed timetables at the start of a term.

### Automatic timetable generation

- **What:** the system proposes the term's `timetable_slots` itself: it places each class's subjects for the right number of lessons a week, so that no teacher, class or room is booked twice, within the school's days and hours. An admin reviews the proposal, changes what they want and saves it; students' personal timetables then follow from it.
- **Why it waits:** this is a constraint-solving problem (teacher availability, lessons a week per subject, rooms, double lessons, part-time staff), and the app has no periods or bell schedule yet, which a generator would need. Running a solver in the browser is possible but heavy; Cloud Functions are not on the free tier. Saving a whole term at once is a large batch of writes, to be checked against the daily free-tier limit.
- **Needs:** a bell schedule (periods and breaks) per school; each subject's lessons a week per class (subjects already carry a frequency); teacher availability; a review step before anything is saved; and a decision on whether generation replaces or merges with slots already entered.
- **Starts when:** schools say entering slots by hand takes too long, or the bell schedule has been built.

### The Lessons feature, with "Add lesson" on the Schedule

- **What:** a Lessons feature, separate from Lesson Notes and from the planned Lesson Plans, which would own the Schedule's "Add lesson" button and dialog, as the SMS Demo shows them. Until then the Schedule keeps "Add slot", the timetable slot form it already has.
- **Why it waits:** nobody has decided what a lesson is beyond a timetable slot: whether it is a dated record, how it relates to slots, lesson notes and attendance, and who creates it. The old `/dashboard/list/lessons` placeholder and its `lessons` rules stay untouched until then.
- **Needs:** a brainstorm, research and a spec, then the usual build, tests, review, merge and deploy. The Schedule's editor would then switch from "Add slot" to "Add lesson".
- **Starts when:** the Schedule page redesign (`docs/miscellaneous-specs/SCHEDULE_PAGE_REDESIGN_SPEC.md`) has shipped and the owner starts the Lessons brainstorm.

### Class choice on the Schedule for regular teachers

- **What:** let a regular teacher see the timetable of the classes they teach, not only their own teaching week, through a class dropdown limited to those classes.
- **Why it waits:** the redesign gives regular teachers their own week only, like the SMS Demo. Whether the dropdown is worth it, and how to find "the classes they teach" cheaply (subjects' teachers, homeroom, timetable slots), needs looking into.
- **Needs:** a feasibility check of where the taught-classes list comes from and what it costs in reads; then a change to the Schedule's role choices (`lib/schedule/scheduleChoices.ts`) and its tests.
- **Starts when:** the redesign has shipped, or teachers ask to see their classes' full timetables.

### Bell schedule (periods and breaks)

- **What:** a school-wide list of periods and breaks (Period 1 from 8:30 to 9:15, Break, Lunch) that timetable slots snap to, so the Schedule's rows read "Period 1" and breaks show between them, as in the SMS Demo.
- **Why it waits:** today each slot has its own start time and length, and the redesign builds its rows from those times. Periods need a new per-school setting, its rules, a way to move existing slots onto periods, and changes to the slot form.
- **Needs:** a settings document per school and its rules, a migration or a fallback for slots that fit no period, form changes, and an update to the row logic in `lib/schedule/weekSchedule.ts`. Automatic timetable generation also needs it.
- **Starts when:** schools ask for period numbers, or automatic generation is started.

## Holidays and the calendar

These were set aside by decision in the public holidays spec (`docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md`, section 15, 2026-12-08).

### A platform-wide holiday list for gazette notices

- **What:** one list, kept by the super admin, of the extra days the Minister appoints in the Gazette (a Monday Boxing Day, a one-off national day), which every school's calendar would pick up.
- **Why it waits:** decision H2 chose per-school edits: each school adds or turns off such a day itself. A shared list needs its own collection, rules and a way to push changes into schools' stored holidays.
- **Needs:** a super-admin page, a collection and its rules, and a merge with each school's stored holidays that never overwrites a school's own edits.
- **Starts when:** schools ask for it, or a gazette notice makes many schools enter the same day by hand.

### Other countries' public holidays

- **What:** a country on each institution, and holiday rules for countries other than Jamaica.
- **Why it waits:** every school on the platform today is in Jamaica, and "today" is on Jamaica's clock.
- **Needs:** a country field and its rules, a rule table per country in `src/lib/publicHolidays.ts`, and a time zone per country for "today" (`src/lib/isoDate.ts`).
- **Starts when:** a school outside Jamaica joins.

### A holiday warning on every date input

- **What:** a soft note under a date field (exams, assignments, results, gradebook columns, disciplinary records) when the picked date is a holiday or non-school day.
- **Why it waits:** the spec limited warnings to lesson plans and the calendar pages. Each form needs the school's non-school days loaded, which costs reads.
- **Needs:** a shared hook over the calendar data already cached, and a note in each form.
- **Starts when:** staff report work set on holidays, or the day-off check (PR A2) has shipped.

### Automatic summary rebuilds after a holiday change

- **What:** rebuild the stored attendance summaries on their own when a holiday is added, turned off or moved, instead of asking an admin.
- **Why it waits:** decision H5 chose a prompt: a rebuild reads every register of the term, and on the free tier with no Cloud Functions it has to run in an admin's browser.
- **Needs:** a server or Cloud Function, or a background job, and a check of the read cost.
- **Starts when:** the backend exists, or admins often miss the prompt.

### Remove the legacy top-level nonSchoolDays rules

- **What:** delete the `match /nonSchoolDays/{dayId}` block at the top level of `firestore.rules`, left from before data moved under each institution. The app no longer reads or writes it.
- **Why it waits:** the owner kept it in public holidays PR B1 (2026-12-10) until the mobile app's developer confirms the app doesn't read it (`PUBLIC_HOLIDAYS_SPEC.md` 6.5). `scripts/non-school-days-report.mjs` counts what is left in it.
- **Needs:** the confirmation, the block removed, the rules tests run and a rules deploy.
- **Starts when:** the mobile developer replies.

### Check the holiday manager in a browser, and add its e2e spec

- **What:** try Refresh public holidays, Add a day off, Edit, Turn off and on, and Delete on the Academic Calendar page of a QA year, then clean up; and add the e2e spec for the same steps (`docs/miscellaneous-specs/PUBLIC_HOLIDAYS_SPEC.md` section 14). Since PR B2a, also on a QA custom school: the holiday step in the first-block wizard and the New Time Block dialog (with Add a holiday, and changing the dates), and a block's **Days off** dialog with the manager's own Add, Edit and Delete dialogs opening inside it. Since PR B2b, also: the register warning on a date that has registers (over the add or edit form, and inside a block's Days off), the rebuild notice and **Dismiss**, and the Rebuild Summaries list of marked terms clearing after a rebuild.
- **Why it waits:** the owner deferred both from public holidays PR B1 and again from PRs B2a and B2b (2026-12-10). Both have unit tests (B1 rules tests too), and e2e 01 and 02 open the pages, but nothing has pressed these buttons in a browser. e2e 00 reviews a block's holidays but was not run, because it creates a school.
- **Needs:** a QA scope, production reads and about 20 writes a run, cleaned up afterwards.
- **Starts when:** before May 2027, when schools need Refresh for Labour Day (Mon 24 May 2027).

### Tour steps for the holiday review list and a block's Days off

- **What:** add guided-tour steps for the wizard's holiday review list and its Add a holiday row, and for a time block's **Days off** button and dialog (`useTourSteps.ts`, with their ids in `calendarTourTargets.test.ts`). Since PR B2b, also the rebuild notice on the holiday manager.
- **Why it waits:** the owner kept public holidays PR B2a to function (2026-12-10); the calendar pages change again in PRs C and D.
- **Needs:** new `tour-academic-calendar-*` ids and their tour steps.
- **Starts when:** after public holidays PR D.

### A super-admin view of holidays across schools

- **What:** a page where the super admin sees each school's holidays and which ones it has turned off or edited.
- **Why it waits:** nobody needs it yet, and it reads every school's non-school days.
- **Needs:** a read-only page, paged by school.
- **Starts when:** support work needs it, or the platform-wide gazette list is built.

### Terms created by `TermForm` without an academic year

- **What:** the term form (`src/components/forms/TermForm.tsx`) saves a term with no `academicYearId`, so the term belongs to no academic year and gets none of that year's public holidays.
- **Why it waits:** the public holidays work covers years made by the academic calendar wizard; the term form was logged, not changed.
- **Needs:** a decision to retire the term form or to have it ask for a year, and a fix for terms already saved without one.
- **Starts when:** a school is found using `TermForm` terms for attendance.
- **Custom mode:** SESSION_CHANGES_SPEC.md SC26 hides Create there (ISSUES_AND_GAPS item 98).

### Finish a time block

Found while planning session changes ([SESSION_CHANGES_SPEC.md](miscellaneous-specs/SESSION_CHANGES_SPEC.md)), as is "Session changes in the offline outbox".

- **What:** mark a custom time block finished after its end date (its year and term leave `active`), by hand or on the next visit after the end, so the app can tell past blocks from current ones without reading their dates. ISSUES_AND_GAPS item 99.
- **Why it waits:** the session changes spec kept to postponing sessions and editing block dates; a block whose subject runs past its end (spec SC6) must not finish while that subject still meets.
- **Starts when:** schools have enough old blocks that the lists get long, or after session changes PR SC-D.

### Email reminders for TBD sessions

- **What:** email a subject's teachers, and the school's admins, when a postponed session still has no date after a set time.
- **Why it waits:** spec decision SC5 keeps the reminder in the app (a Home banner and a count on the register). Email needs a template, a schedule and an unsubscribe, and EmailJS has a monthly limit.
- **Starts when:** TBD sessions are found forgotten for weeks.

## Lesson plans and planning

These follow the Lesson Plans feature (`docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md`), whose first part (LP1, the pages and the review status) shipped in v2.67.0; LP2 to LP4 added review, the template, duplicating, the outdated check, files, links, slots, the reflection and the tours (v2.68.0 to v2.70.0).

### Open one lesson note or rubric from its address

- **What:** let the Lesson notes and Rubrics lists open one record from the address (for example `?open={id}`), so a lesson plan's linked note or rubric opens that record, not the list.
- **Why it waits:** LP3 links them to their lists; the lists need their own small change.
- **Needs:** reading the id from the address in each list, opening its view, and a not-found message. No rules or reads beyond the list's own.
- **Starts when:** teachers find opening the list too slow.

### Swipe between lesson plans, and a list grouped by week

- **What:** on a touch screen, swipe from one plan to the previous or next in the list (with buttons that do the same), and group the list's table by week on wider screens (spec sections 11.2 and 11.3).
- **Why it waits:** neither is needed to plan or review; LP1 and LP2 kept to the workflow.
- **Needs:** `useSwipe` under `(pointer: coarse)`, the list order passed to the detail page, and a grouped table. No rules or reads.
- **Starts when:** teachers ask for faster browsing between plans.

### Lesson-plan limits that scale with the plan's time span

- **What:** let the number of lesson dates and classes a plan may hold grow with the time the plan covers, instead of the fixed 10 dates and 5 classes (spec decision O3).
- **Why it waits:** Firestore rules can only compare a list's size with a fixed number; they can't work out a span between dates. Scaling needs a stored span in days, limits worked out by the app, and a fixed ceiling kept in the rules.
- **Needs:** a decision on the scale (for example, dates per school week covered), a rules ceiling, rules tests, and `firebase deploy --only firestore:rules`. Probably a minor.
- **Starts when:** teachers find 10 dates or 5 classes too few.

### Lesson plans on the Schedule

- **What:** show a chip on a Schedule lesson card when a plan covers it, and offer "Plan this lesson" from a slot, which opens a new plan with the subject, class, term, date and slot filled in (spec decision O9).
- **Why it waits:** it adds a plans query to every week view, which costs reads, and it should follow the core feature.
- **Needs:** a query by teacher and week (or the slot ids on each plan), a cache key next to `scheduleSlots`, and a check of the read cost.
- **Starts when:** Lesson Plans has shipped and teachers want to plan from the Schedule.

### Syllabus

- **What:** a meso-level document for one course, subject or programme over a term or semester: its aims, units or topics, objectives, assessment plan and resources. Lesson plans would point at the syllabus objectives they cover, and students would see a plan's objectives through it (spec decision O7).
- **Why it waits:** it depends on Lesson Plans, and the owner has a separate idea for how it should work.
- **Needs:** a brainstorm, research and a spec, then the usual build. Likely a link from each lesson plan to syllabus objectives, and a student-facing view.
- **Starts when:** Lesson Plans has shipped and the owner starts the Syllabus brainstorm.

### Curriculum

- **What:** the top level of the planning hierarchy, above Syllabus and Lesson Plans: the overall plan for a whole programme, with its strands and outcomes across years or levels.
- **Why it waits:** it sits above Syllabus, which comes first.
- **Needs:** a brainstorm, research and a spec.
- **Starts when:** Syllabus has shipped.

### Save lesson plans offline

- **What:** let a lesson plan be saved without the internet and sent later through the encrypted outbox, as attendance registers are.
- **Why it waits:** spec decision L10 keeps saving online only, with unsaved typing kept in the tab. The outbox handles attendance only, and plans have files, a review flow and a template version that would all need offline rules.
- **Starts when:** teachers say they plan where there is no connection.

## Gradebook and assignments

Found while planning Group Work ([GROUP_WORK_SPEC.md](miscellaneous-specs/GROUP_WORK_SPEC.md)).

### Use `gradebookIdOf` in the exam code

- **What:** seven places in the exam code still build the Gradebook id by hand (`${classId}_${subjectId}_${termId}`): `useExamGradebookSection.ts` (2), `useExamGradebookOptions.ts`, `examContent.ts`, `examGradebookChoice.ts` (2), `examGradebookMoveRun.ts`, `examResultsData.ts` and `examsAverageSync.ts`. Use `gradebookIdOf()` (`src/lib/gradebookLogic.ts`), as Group Work W3a did for the assignment code.
- **Why it waits:** the owner kept W3a to the spec's four places (2026-12-17), so the exam code isn't touched by group work.
- **Starts when:** the next change to the exam code's Gradebook link.

### A lookup table for Gradebook cells

- **What:** `scoreOf` in `list/gradebook/index.tsx` scans every result for each cell. Build a `Map` keyed by column and student once per load.
- **Why it waits:** fast enough for today's class sizes.
- **Starts when:** a Gradebook feels slow, or the next change to how cells read scores.

### Shorten `saveGradebookChanges`

- **What:** it takes 21 named inputs (`gradebookSave.ts`). Group them into a few objects (the edits, the loaded data, the context).
- **Why it waits:** it works, and every Gradebook save goes through it, so it needs careful tests.
- **Starts when:** the next change to Gradebook saving.

### A `useAssignmentList` hook for the Assignments list

- **What:** `list/assignments/index.tsx` is 542 of its 600 allowed lines, with four role-specific listeners. Move them into a hook, like `useAssignmentParticipants` on the detail page.
- **Why it waits:** no change needs the room yet.
- **Starts when:** before Group Work adds group columns to the list, or any change that would take the page past 600 lines.

### Remove the mock-data import from the Assignments list

- **What:** the page imports `assignmentsData` and `USE_MOCK` from `lib/data`, so mock code ships in a production chunk.
- **Why it waits:** it is small (59 lines) and harmless.
- **Starts when:** with the `useAssignmentList` hook above.

### Load the grade dialogs only for staff

- **What:** the assignment detail page imports `GradeDialog`, `ConversionDialog` and their libraries (`grading`, `gradebookConversion`) up front, though students and parents never open them. Load them with `lazy()` when a teacher opens one.
- **Why it waits:** a small saving; no heavy library is involved.
- **Starts when:** the next change to the detail page, or Group Work's grade dialog changes (W3).

### Put the house picker on `NameCheckList`

- **What:** `HouseForm` repeats the checkbox list that `components/forms/NameCheckList.tsx` already provides.
- **Why it waits:** both work. Group Work's W1 renames `NameCheckList`'s `classes` prop to `items`, which makes the move simple.
- **Starts when:** with Group Work W1, or the next change to `HouseForm`.

### Room in `sidebarNav.ts`

- **What:** the file is close to its 600-line cap (it passes only because comments and blank lines don't count). Move the role lists or helpers into their own module.
- **Why it waits:** no new item needs the room yet.
- **Starts when:** before the next sidebar item, such as Student Groups.

### Lesson notes into assignments

- **What:** make an assignment from a lesson note (started from the note and kept linked to it), and attach lesson notes to any assignment. The redesigned landing page already describes both ([LANDING_REDESIGN_SPEC.md](miscellaneous-specs/LANDING_REDESIGN_SPEC.md), LR19), behind an `UNSHIPPED: lesson-notes-to-assignments` marker that stops a production build of the landing page.
- **Why it waits:** the owner chose to build it after the landing redesign PRs. It needs its own spec first: what carries over, whether files are copied or linked, and who sees linked notes.
- **Starts when:** the landing redesign PRs (LR-A to LR-E) are merged. The pull request that ships it removes the marker.

## Document Viewer

Left over from [DOCUMENT_VIEWER_SPEC.md](miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md) (section 22) once V1a shipped. V1b and V2 to V4 are planned there and aren't listed here.

### A Lesson Notes page tour

- **What:** a page tour for Lesson Notes, with a step on the file rows' View and Download (DV25). Lesson Notes has no page tour today, so V1a added no step there.
- **Why it waits:** building a whole page tour is its own piece of work (`useTourSteps.ts`, its target ids and their test).
- **Starts when:** the owner asks for it.

### More from the viewer

- **What:** search inside a PDF, print from the viewer, rotate a page, page thumbnails, a submission beside the grade dialog on wide screens, and spreadsheet and Markdown rubric files in the text view (V4).
- **Why it waits:** reading a file covers the need; each adds code and tests to a part that handles untrusted files.
- **Starts when:** the owner asks for one.

## Submission files

Left over from [SUBMISSION_FILES_SPEC.md](miscellaneous-specs/SUBMISSION_FILES_SPEC.md), which is otherwise built.

### Submissions in the mobile app

- **What:** the Flutter app (students and parents) reads and submits work the new way: files from `uploads/{uploadId}/chunks`, the two-phase upload with both gates, and the removal dates (spec section 14).
- **Why it waits:** the app's developer takes it on with the app's next release; until then the app shows submissions without their files.
- **Starts when:** the mobile developer starts submissions; the hand-over notes are in the git-ignored `internal/regarding-mobile-app/`.

### View submitted files

- **What:** open a submitted PDF or picture in the page instead of downloading it. Never Office files or HTML (spec section 12).
- **Status:** planned as the Document Viewer's PR V2 ([DOCUMENT_VIEWER_SPEC.md](miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md) section 19); the viewer itself shipped with V1a for lesson notes and plans.

## Security

### Close the `lessons` placeholder's reads

- **What:** the unused `institutions/{id}/lessons` collection behind `/dashboard/list/lessons` lets every signed-in member read it, students and parents included. Tighten its rules, or remove the placeholder and its rules until the Lessons feature is designed.
- **Why it waits:** the collection is empty, so nothing is exposed today, and the Lessons feature (Schedule and timetable section) may decide what it holds.
- **Needs:** a rules change, a check that `deleteInstitution.test.ts` still matches the rules, and `firebase deploy --only firestore:rules`. A patch.
- **Starts when:** the Lessons brainstorm starts, or a security review asks for it.

### Limit who can read timetable slots

- **What:** today every signed-in member of a school can read all of its timetable slots, and the app limits students and parents to their own classes only in the browser (ISSUES_AND_GAPS #50). Tighten the rules so students read their own class's slots, parents their children's classes, and regular teachers their own.
- **Why it waits:** it was kept out of the Schedule page redesign to keep that change free of rules. Each tightened read needs a rules `get()` per query, which costs a read, and the app's queries must match the rules exactly.
- **Needs:** rules changes, rules tests, checks that every slot query (Schedule, dashboards, next-class card, grade tracking) still passes, and `firebase deploy --only firestore:rules`. Probably a patch.
- **Starts when:** the redesign has shipped, or a security review asks for it.

### Hide a password request's internal fields from the person who asked

- **What:** since v2.80.0 a signed-in person can read their own password request (`institutions/{id}/password_requests/{email}`), so the app can write "Changed password" to their My activity at the next sign-in. Firestore rules can't hide fields on a read, so they also see the request's internal fields: who approved or rejected it (`decidedBy`, `notifiedBy`, as account ids), how their identity was checked (`verifiedMethod`), the rejection reason, and `targetName`/`targetRole`. Move those into a place only administrators read, such as a subdocument under the request, so the person's read returns only `status`, `changedAt` and `activityLoggedAt`.
- **Why it waits:** it changes the Password requests page's queries, the approve, reject, resend and notice writes, the rules and their tests. Nothing in those fields is secret from the person they concern. Requests live at most 7 days, so old ones can simply expire rather than be migrated.
- **Needs:** rules changes, rules tests, the page's reads and writes, and `firebase deploy --only firestore:rules`. Probably a patch.
- **Starts when:** before a second school opens the forgot-password switch.

### Tell people when the security check can't run

- **What:** the web app proves it is genuine with App Check, which gets a token from reCAPTCHA v3 on Google's servers. Ad blockers, privacy browsers (Brave, strict tracking protection), school or office network filters and very poor connections can stop that token. While App Check is only monitoring, nothing breaks; once it is enforced, every Firestore and Realtime Database call from that browser is refused and the app looks empty or broken, with no reason given. Show a plain message instead, such as "Your browser or network is blocking a security check. Turn off the blocker for this site or try another network," with a retry.
- **Why it waits:** App Check is still in monitoring mode (2026-12-09: about 40% of Firestore, Realtime Database and Authentication requests unverified), so no one is blocked yet.
- **Needs:** a way to tell a token failure from other errors (the App Check token listener, or permission-denied errors with no token), a banner on the sign-in pages and the dashboard, its wording, and tests. No reads, rules or indexes. Probably a patch.
- **Starts when:** before App Check enforcement is turned on for any service.

### A project-wide password policy

- **What:** new passwords are checked only in the browser today (`src/lib/passwordPolicy.ts`: 8 to 64 characters, upper and lower case and a digit), so a direct call to Firebase can set a weaker one (security audit S-17). Firebase Authentication can enforce a password policy on its servers, in Notify mode first and then Require, with existing users not forced to change at once. Review the rule itself against NIST SP 800-63B (length over composition rules, a check against common or breached passwords) at the same time.
- **Why it waits:** the server-side policy is documented under Identity Platform, and whether this project's free plan offers it is not confirmed. Do not upgrade the plan for it; if it needs the paid upgrade, record that in ISSUES_AND_GAPS instead.
- **Needs:** a check in the console (Authentication, Settings, Password policy); if it is free, the setting, and the app's messages matched to it; if the rule changes, `passwordPolicy.ts`, its tests and the user guide. Probably a patch.
- **Starts when:** with the next security review, or when the plan's support for it is confirmed.

### Send the password-change emails to guardians too

- **What:** the heads-up and the "was this you?" notice for a forgotten password go only to the account's own address. For a student, a copy to their guardians would let a parent notice a change their child did not make.
- **Why it waits:** it needs a lookup from a student to their guardians' email addresses that the Password requests page can use cheaply, and each copy is one more of the school's 200 EmailJS emails a month.
- **Needs:** the guardian lookup, a choice on the page (or a school setting), the extra emails in the monthly count and the per-person limits, and tests. Probably a minor version.
- **Starts when:** once the guardian lookup exists, or a school asks for it.

### Make the Content-Security-Policy enforcing

- **What:** `vercel.json` sends the CSP as `Content-Security-Policy-Report-Only`. Move it to enforcing once the report stream is clean.
- **Why it waits:** report-only avoids breaking the app while the policy is tuned.
- **Needs:** a clean report period, then the header rename, and a check in a browser.
- **Starts when:** the reports are quiet, or a security review asks for it.

### ASVS Level 2 gap review

- **What:** review the front end and the Firestore rules against OWASP ASVS 5.0 Level 2, chapter by chapter (web frontend, encoding, validation, auth, session, authorization, data protection, logging and errors), and record where each stands. Backend chapters are for the backend.
- **Why it waits:** it is a review, best done in one pass once the principles docs are in place.
- **Starts when:** the owner schedules a security pass.

### Roles to custom claims when the backend lands

- **What:** today roles live in each user's `users/{uid}` document, so every rule does a `get()` on it (a read and a latency cost). When the backend exists, issue roles as custom claims server-side.
- **Why it waits:** it needs the backend to issue and refresh the claims.
- **Starts when:** the backend work starts.

### Supply-chain and build-integrity hardening

- **What:** pin GitHub Actions to commit SHAs; add build provenance / SLSA attestations and artifact signing when releases warrant; reproducible builds; a `.github/dependabot.yml`; and, with the backend, key management in a KMS.
- **Why it waits:** the current controls (lockfile + `npm ci`, the daily dependency-security workflow) cover today's risk; these are for when releases or the backend warrant them.
- **Starts when:** the backend work, or a release-integrity need.

### A data-retention statement for users

- **What:** surface how long each kind of data is kept, drawing on the compliance docs (`docs/compliance/`) and the PII split design (`docs/backend/PII_SPLIT_DESIGN.md`).
- **Why it waits:** the retention detail firms up with the backend and the compliance review.
- **Starts when:** the compliance review settles retention.
