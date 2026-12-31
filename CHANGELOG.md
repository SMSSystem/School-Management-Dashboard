# Changelog

All notable changes to the School Management System, newest first. Versions follow [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html) as this project applies it in [sms-system/docs/VERSIONING.md](sms-system/docs/VERSIONING.md); the layout is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Click a version to open it. Versions before v2.39.0 were recorded after the fact from the git history, one per pull request merged into `main`.

**Current version:** v2.145.0 · **Last updated:** 2026-12-31

## Unreleased

_Nothing yet._

## 2.x — data nested under each institution (2026-08-03 onward)

<a id="v2.145.0"></a>
<details open>
<summary><strong>v2.145.0</strong> · 2026-12-31 · Document Viewer for Lesson Notes and Lesson Plans</summary>

- **Added** A lesson note's and a lesson plan's PDFs and photos open in the app to read: a note's files have View beside Download, and a plan's file names open them. Nothing has to be saved first, and Download stays where it was.
- **Added** The viewer shows a PDF page by page, with selectable text, page jumps, fit width, fit page and zoom; a photo with fit, 100% and zoom. Previous and Next move between the record's files, and "?" lists the keys and touch gestures.
- **Added** It works by keyboard, screen reader and touch (pinch, double-tap, swipe between files), in both themes and high contrast. A link inside a file asks before leaving the app.
- **Changed** Offline, a file that isn't already on the device now says so at once, for View and Download, instead of waiting on the network. The Lesson Plans tour mentions viewing.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change. The build now ships pdf.js's fonts and decoders (about 2.7 MB), fetched only when a PDF needs them.

</details>

<a id="v2.144.1"></a>
<details>
<summary><strong>v2.144.1</strong> · 2026-12-31 · Dependency Security Updates</summary>

**Security**

- Updated build and test tools to fix known security issues: js-yaml 4.3.3, ws 8.23.4.

</details>

<a id="v2.144.0"></a>
<details>
<summary><strong>v2.144.0</strong> · 2026-12-30 · Landing Page FAQ</summary>

- **Added** The landing page (still switched off for visitors) has a FAQ: seven short answers on trying the demo, who sees a student's information, working offline, devices, advertising, getting started and bringing existing records.
- **Added** The landing page's menu links to the FAQ. Each question opens with a click or a key, with or without JavaScript.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.143.0"></a>
<details>
<summary><strong>v2.143.0</strong> · 2026-12-30 · Landing Page Everything Included Section</summary>

- **Added** The landing page (still switched off for visitors) has an "Everything included" section: every page in the app, in the same groups as its menu, with one line on what each does.
- **Added** On phones and tablets each group opens with a tap; on wider screens the groups sit open in columns. Without JavaScript every group is open.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.142.0"></a>
<details>
<summary><strong>v2.142.0</strong> · 2026-12-30 · Landing Page Import Section</summary>

- **Added** The landing page (still switched off for visitors) has an Import section, "Bring your records with you". It lists the six things the app imports, from students to disciplinary records, and shows a Gradebook import where one wrong score is caught before anything is saved.
- **Added** The landing page's trust strip links to the Import section ("Imports from your spreadsheets").
- **Changed** The landing page menu now reads Features, Workflows, Import, Privacy; How it works is reached by scrolling.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.141.0"></a>
<details>
<summary><strong>v2.141.0</strong> · 2026-12-30 · Landing Page Workflow Cards</summary>

- **Added** The landing page (still switched off for visitors) shows how work flows through the app in five cards: lesson plan, assignments, exams, Gradebook and report cards. Each opens to a short description and a small drawn picture of that page, with invented data.
- **Added** The landing page menu has a Workflows link.
- **Changed** The landing page can't go live while it describes making assignments from lesson notes, which the app doesn't do yet: a production build with the page switched on now names that line too.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.140.0"></a>
<details>
<summary><strong>v2.140.0</strong> · 2026-12-30 · Landing Page Live Register and Launch Guard</summary>

- **Added** The landing page (still switched off for visitors) shows a class register being marked: the session is filled with Present, three marks change and it is saved, with a Replay button. It is a drawn copy of the app's register, with invented names.
- **Added** A production build of the landing page now fails while any of its copy is still marked as a draft or as describing something not yet built, so it can never go live early.
- **Changed** The landing page's copy is split into one file per section, for review.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production. Switching it on for production will fail the build until the owner signs off its copy, as intended.

</details>

<a id="v2.139.1"></a>
<details>
<summary><strong>v2.139.1</strong> · 2026-12-30 · Dependency Security Updates</summary>

**Security**

- Updated build and test tools to fix known security issues: minimatch 11.0.31.

</details>

<a id="v2.139.0"></a>
<details>
<summary><strong>v2.139.0</strong> · 2026-12-30 · Landing Page Step Pictures and Container Layout</summary>

- **Changed** The landing page (still switched off for visitors) shows a small picture made for each of its three "How it works" steps, instead of repeating the big screenshots from higher up the page.
- **Changed** Step 2 on the landing page no longer promises that everyone gets a sign-in email, which is true only where sign-in emails are set up; it now mentions bringing students in from a spreadsheet.
- **Changed** The landing page's step and privacy cards now arrange themselves by the space they have, not the window's width.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.138.0"></a>
<details>
<summary><strong>v2.138.0</strong> · 2026-12-29 · Landing Page Motion and Section Highlighting</summary>

- **Added** The landing page (still switched off for visitors) has gentle motion: the headline rises into place, a thin bar along the top shows how far you have scrolled, the laptop picture leans towards a mouse pointer, and a soft light follows the pointer over the privacy cards.
- **Added** The landing page's menu underlines the section you are reading, and on wide screens a rail under the feature picture shows which feature is on screen; each feature title is now a link to it.
- **Changed** Switching the landing page between light and dark fades smoothly, and the closing card zooms in less.
- **Changed** The landing page's main picture starts loading sooner, so the first screen appears faster.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.137.0"></a>
<details>
<summary><strong>v2.137.0</strong> · 2026-12-29 · Landing Page Colour and Shape</summary>

- **Changed** The landing page (still switched off for visitors) has new navy and gold colours, with a warmer off-white background and gold marks under section headings and on the step numbers.
- **Changed** The landing page's cards, panels and banners share one set of softer corners, and raised panels have a gentler navy-tinted shadow.
- **Added** The landing page follows a visitor's request for more contrast (stronger lines, full-strength text, outlined cards) and keeps every card's edge in Windows contrast themes.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.136.0"></a>
<details>
<summary><strong>v2.136.0</strong> · 2026-12-29 · Landing Page Typography</summary>

- **Changed** The landing page (still switched off for visitors) now uses two typefaces instead of four: Fraunces for headings and Plus Jakarta Sans for everything else, so it downloads less.
- **Changed** The landing page's headings and opening paragraphs grow smoothly with the screen width instead of jumping at set widths, and headings break into evenly balanced lines.
- **Changed** The small labels above the landing page's section headings are now bold capitals with a little more spacing.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.135.2"></a>
<details>
<summary><strong>v2.135.2</strong> · 2026-12-29 · Landing Page Clean-up</summary>

- **Changed** The landing page (still switched off for visitors) was tidied behind the scenes, with no visible change: its styles moved out of the page's markup, so it can run under a strict security policy, and repeated buttons and images now share one definition each.
- **Changed** On a computer, the landing page's feature list is no longer an empty stop when moving through the page with the Tab key; on touch phones it still is, so the swipe strip can be scrolled with the arrow keys.
- **Changed** The landing page's Previous and Next feature buttons show their name when hovered.
- **Fixed** Without JavaScript, touch phones now show the landing page's feature list stacked, so every feature can be reached with the keyboard.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change, and the landing page stays off in production.

</details>

<a id="v2.135.1"></a>
<details>
<summary><strong>v2.135.1</strong> · 2026-12-27 · Service Worker Loads Pages From the Network First (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/263">#263</a>)</summary>

- **Fixed** A page opened right after an update no longer shows "Something went wrong on this page" until a hard reload; it loads the new version instead.
- **Fixed** While online, the app now always opens its current version. The copy kept on the device is used only offline or on a connection that doesn't answer within 4 seconds.
- **Fixed** A password-change link, or another sign-in page, opens the right page even in a browser that hasn't opened the app for a while.
- **Deploy notes** None: no Firebase rules, indexes, scripts or environment variables change. The fix takes effect from the next update on: this one is still served by each browser's old copy once, so a tab can need a hard reload (or **Update now**) one last time.

</details>

<a id="v2.135.0"></a>
<details>
<summary><strong>v2.135.0</strong> · 2026-12-26 · Inactivity Sign-Out Countdown Dialog</summary>

- **Changed** The warning before an inactivity sign-out is now a large countdown in the middle of the screen, with the page behind it blurred, shown 30 seconds before instead of 10.
- **Changed** Once the countdown shows, only **Stay signed in** (or Escape) keeps you signed in; a stray mouse move or key press no longer does. **Sign Out** leaves straight away, asking first about unsaved changes. Offline staff see **Lock now** instead.
- **Added** The browser tab's title counts down with it, and after an inactivity sign-out the login page says why.
- **Fixed** The warning now gives enough time to respond, as the WCAG 2.2.1 accessibility rule asks.
- **Fixed** Being signed out on a page with unsaved changes, during an exam or in the academic-year set-up now always returns to the login page and clears this browser's copies of school data; before, the page could stay open, signed out.

</details>

<a id="v2.134.9"></a>
<details>
<summary><strong>v2.134.9</strong> · 2026-12-26 · Super Admin Audit Log and Reserved Records</summary>

- **Fixed** The super admin's Audit Log opens again. It had crashed on two reserved records with no name.
- **Fixed** The institution pickers on the Audit Log, Brand Settings, Create User and Password Requests list only real schools, in name order. The Audit Log keeps "Platform" first for platform-wide entries.
- **Fixed** The super admin dashboard no longer lists "Platform" among the institutions, and its institution counts leave out the reserved records once they are marked.
- **Security** The database rules refuse creating users or school data inside a reserved record, and changing or deleting those records from the app.
- **Deploy notes** Deploy the Firestore rules (`npx firebase deploy --only firestore:rules`). Then run `node scripts/mark-system-institutions.mjs --key=<path>` as a dry run, and again with `--live`, to mark the three reserved records `system: true`.

</details>

<a id="v2.134.8"></a>
<details>
<summary><strong>v2.134.8</strong> · 2026-12-26 · Subject, Teacher and Lesson Note Checklists List the Running Classes and Subjects</summary>

- **Changed** For a subject taught in specific classes, the classes checklist lists only the classes running now (every active time block's, or the current school year's); the subject's saved classes stay listed.
- **Changed** A teacher's Subjects checklist lists the whole-school subjects and those of the classes running now; the teacher's own subjects stay listed.
- **Changed** The Lesson Note form offers only the classes running now and their subjects; an edited note keeps its own.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.7"></a>
<details>
<summary><strong>v2.134.7</strong> · 2026-12-26 · Class Menus List the Running Classes Where No Term Menu Is Shown</summary>

- **Changed** The Class menus on the Students and Houses lists, Create Account, Edit Student, a senior teacher's homeroom and Backfill Student Classes list only the classes running now (every active time block's, or the current school year's); a class already chosen or saved stays listed.
- **Changed** On the Schedule, the class list holds the classes of the week shown, and the page opens on a class running that week.
- **Fixed** A Schedule link with a week but no class now opens on a class of that week.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.6"></a>
<details>
<summary><strong>v2.134.6</strong> · 2026-12-26 · Linked Term Menus on the Result, Feedback Comment, Timetable Slot and Report Forms</summary>

- **Changed** On a new result or feedback comment, the Term lists only the terms of the student's class and starts on the current term; choosing a student whose class isn't in it clears the term.
- **Changed** A new timetable slot starts on the current term, and the term narrows the Subject and Class lists; choosing another term clears a subject or class it doesn't have.
- **Changed** When generating report cards or progress reports for a whole class, the Term lists only that class's terms; a class from another time block picks that block.
- **Fixed** A subject that lists no classes no longer offers every student on the Result and Feedback Comment forms.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.5"></a>
<details>
<summary><strong>v2.134.5</strong> · 2026-12-26 · Linked Term, Subject and Class Menus on the Assignment and Exam Forms</summary>

- **Changed** A new assignment or exam starts on the current term. The Subject list shows only the subjects taught in the chosen term, and the Class list only that term's classes for the subject.
- **Changed** Choosing another term clears a subject or class it doesn't have (and, for an administrator, the teacher). Nothing is picked for you, and a group assignment's or online exam's locked class, subject and term are unchanged.
- **Fixed** A teacher editing their own assignment or exam whose subject they no longer teach now sees that subject, and it is saved with its name.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.4"></a>
<details>
<summary><strong>v2.134.4</strong> · 2026-12-26 · Linked Term, Subject and Class Menus on Lesson Plans and Import</summary>

- **Changed** On Lesson Plans the Term, Week, Subject and Class filters narrow each other, and a choice that no longer fits goes back to All. On Possibly Outdated Plans, choosing another term resets Teacher and Subject.
- **Changed** A new lesson plan starts on the current term, and the term narrows the Subject and Classes lists; choosing another term unticks classes outside it.
- **Changed** In the spreadsheet import's Gradebook step the Class comes first: Subject and Term list only that class's subjects and terms, and a lone choice is picked.
- **Fixed** Editing a saved lesson plan keeps its subject listed even if its author no longer teaches it.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.3"></a>
<details>
<summary><strong>v2.134.3</strong> · 2026-12-25 · Linked Term, Subject and Class Menus on Results and Reports</summary>

- **Changed** On Results the Term menu lists only the chosen class's terms (it still starts on All Terms). On Report Card Comments and the Report Builder the Class and Subject menus list only what fits the chosen term; Report Card Comments picks a term's only class for you.
- **Changed** A teacher's first Subject choice on Results is now "All my subjects": the list and the export show only the results of the subjects they teach in that class.
- **Fixed** A teacher of a whole-institution subject now sees every class on Results, as in the Gradebook, instead of none.
- **Fixed** Choosing another term on Grade-Entry Tracking clears the teacher filter.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.2"></a>
<details>
<summary><strong>v2.134.2</strong> · 2026-12-25 · Linked Term, Subject and Class Menus on the Attendance Registers</summary>

- **Changed** On the General and Subject registers and the attendance PDF dialog, the Class menu (and the Subject menu on the Subject Register) lists only what fits the chosen time block, or the current school year; a lone class is picked for you.
- **Changed** The registers start on the current term and no longer remember the last time block. The Summary Register lists every term in the calendar's order, and choosing a term there no longer changes the term other pages show.
- **Changed** The Subject Register says when no subject is taught in the term's classes, or no class takes the chosen subject in that term.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.1"></a>
<details>
<summary><strong>v2.134.1</strong> · 2026-12-25 · Shared Rules for Linked Term, Subject and Class Dropdowns</summary>

- **Changed** Groundwork for linked Term, Subject and Class dropdowns: one set of rules now decides which classes and subjects fit a term and each other. Nothing on screen changes yet; the dropdowns follow in the next releases.
- **Changed** A subject limited to certain classes that lists none is now offered for no class everywhere, and a subject with no class setting is treated as whole-school, as the database rules already did. No current subject is affected.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.134.0"></a>
<details>
<summary><strong>v2.134.0</strong> · 2026-12-25 · One Corner Help Tip on the Login Page</summary>

- **Changed** The login page's first screen has one larger **?** in the top-right corner of the box that explains both Sign In and Register, instead of one beside each line. Its text is shorter, says that staff and parents don't register, and it shows a shaded circle on hover and while open.

</details>

<a id="v2.133.0"></a>
<details>
<summary><strong>v2.133.0</strong> · 2026-12-25 · Demo Lesson Plans for Blue Mountain Primary School</summary>

- **Added** The Blue Mountain Primary School demo now has lesson plans: one for each class and week of the Christmas Term in Language Arts, Mathematics, Science and Social Studies, each linked to that week's lesson note and, where one was set, its assignment and rubric.
- **Added** The demo plans show the whole review process: most reviewed by a senior teacher, a few returned or still waiting for review, reflections on about a third, and Easter Term drafts.
- **Added** The principal has confirmed most ended-term plans as current, so the admin sees a short "possibly outdated" list.
- **Deploy notes** No Firebase deploy. To fill the live demo, run `node scripts/seed-demo-primary-school.mjs --key=scripts/service-account.json --live --budget=14000` from `sms-system/` (dry run first without `--live`), on a day with no e2e run. It also tops the demo up from 15 Oct: about 13,200 writes if run before 11 Jan.

</details>

<a id="v2.132.0"></a>
<details>
<summary><strong>v2.132.0</strong> · 2026-12-25 · Session Changes Follow-ups, Ended-Block Assignments and a Grade Tracking Guide</summary>

- **Added** In a school with time blocks, a new assignment can use a time block that has ended while the chosen subject's sessions for the class still run past its end.
- **Added** The user guide explains the Grade-Entry Tracking page.
- **Changed** Add a session shows only on register weeks where a session can still be added. Once a time block ended more than 120 days ago, its sessions can no longer be added, changed or undone, and Home's banner of sessions waiting for a date stops listing it.
- **Changed** Spectators see which session changes had a register saved afterwards; the Take a tour button has a tooltip, and the register tour's Save wording is corrected.
- **Fixed** Deleting a leftover session change for a class taken off its subject moves that class's assignments due after the time block's end back inside it, and deleting a time block removes it from the public registration list.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment change.

</details>

<a id="v2.131.0"></a>
<details>
<summary><strong>v2.131.0</strong> · 2026-12-25 · Add Tours for Session Changes</summary>

- **Added** The Subject Register has a Take a tour button: it walks staff through the register, changing and adding sessions, and how changed sessions look.
- **Changed** The Schedule tour explains postponed, cancelled, moved and added lessons.
- **Changed** The lesson plan editor's and the Assignments list's tours mention changed sessions and due dates after a time block's end.
- **Changed** The user guide covers the administrator's Home reminder of sessions waiting for a date, and registers saved after their session was changed.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment variable.

</details>

<a id="v2.130.0"></a>
<details>
<summary><strong>v2.130.0</strong> · 2026-12-25 · Let Lesson Plans and Grade Tracking Follow Session Changes</summary>

- **Changed** The lesson plan editor says when a class's session on a lesson date was moved, postponed or cancelled, and treats a date a session was moved to, or added on, as a lesson day.
- **Changed** In a school with time blocks, a lesson plan isn't marked outdated for an ended block while its subject's sessions still run past the block's end.
- **Changed** Grade-entry tracking counts results and comments dated after the term's end in the term's last period.
- **Deploy notes** Nothing to deploy: no rules, index, script or environment variable.

</details>

<a id="v2.129.0"></a>
<details>
<summary><strong>v2.129.0</strong> · 2026-12-24 · Remind Staff of Sessions Waiting for a Date and List Each Time Block's Session Changes</summary>

- **Added** Home shows a banner while postponed sessions of the current term or time block wait for a new date, with links to up to five of them. Admins see every subject's; teachers see their own.
- **Added** Each time block on the Academic Calendar has a Session changes button. It lists the block's postponed, cancelled and added sessions, waiting ones first, with a subject filter and a link to the Subject Register.
- **Added** Admins can see there which changed sessions later got a saved register. They can also delete changes that no longer apply, such as one whose class was taken off the subject.
- **Changed** The Subject Register can open at a given subject, class, time block and week from a link.
- **Deploy notes** Deploy the Firestore rules before the app: `npm run firebase:deploy:rules` from `sms-system/`. No new index, script or environment variable.

</details>

<a id="v2.128.0"></a>
<details>
<summary><strong>v2.128.0</strong> · 2026-12-24 · Let Assignments Follow Sessions Moved Past a Time Block's End</summary>

- **Added** In a school with time blocks, an assignment may be due up to its subject's last session when that session was moved past the block's end; the form says so.
- **Changed** Moving a session past the block's end, or back, moves the end of the class's assignments for that subject; a save that would leave an assignment due after the new end is refused and names it.
- **Changed** Changing a time block's dates keeps such assignments on their subject's last session, and moving a class to another term puts them back on the old term's end.
- **Security** A subject's end-of-sessions record can be deleted on its own only once no session runs past the block's end.
- **Deploy notes** Deploy `firestore.rules` (`npm run firebase:deploy:rules`) before the app: assignments ending at a subject end past the block's end need the new assignment rule.

</details>

<a id="v2.127.0"></a>
<details>
<summary><strong>v2.127.0</strong> · 2026-12-24 · Show Session Changes on Home, the Overdue Alert and Offline Registers</summary>

- **Added** Home's next-class card and month calendar show session changes: a postponed or cancelled lesson is left out, and a moved or added lesson shows on its new date.
- **Added** Moving a class to another term warns how many session changes it has in its old term, and saving deletes them.
- **Changed** The overdue-register alert no longer counts a session postponed or cancelled today, and counts one moved or added to today.
- **Changed** Teachers' registers kept for offline use include a session moved or added to today.

</details>

<a id="v2.126.0"></a>
<details>
<summary><strong>v2.126.0</strong> · 2026-12-24 · Show Session Changes on the Schedule and Home (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/241">#241</a>)</summary>

- **Added** The Schedule page and the weekly schedule on Home show session changes: a postponed or cancelled lesson stays greyed in its place with its reason, and a moved or added lesson shows on its new date.
- **Added** A Saturday or Sunday column appears in a week with a lesson moved there, and the week arrows reach a lesson moved past the last block's end.
- **Changed** A postponed or cancelled lesson no longer counts as a lesson or a clash in the week's totals.

</details>

<a id="v2.125.0"></a>
<details>
<summary><strong>v2.125.0</strong> · 2026-12-24 · Change Sessions from the Subject Register (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/240">#240</a>)</summary>

- **Added** Change session on the Subject Register: postpone a session to a new date or "to be determined", cancel it, or undo the change, for up to six sessions at once, with a reason students and parents can see.
- **Added** Add a session to a subject and class, with its date and time.
- **Added** The register shows moved and added sessions, keeps a postponed or cancelled date as a greyed column (never marked Overdue), and lists the sessions still waiting for a new date.
- **Changed** Senior teachers can open the Subject Register for the subjects they teach, to see it and change its sessions; saving registers stays with admins and regular teachers.
- **Deploy notes** Deploy `firestore.rules` (`npm run firebase:deploy:rules`) before the app: senior teachers need the new rule to read their subjects' registers.

</details>

<a id="v2.124.3"></a>
<details>
<summary><strong>v2.124.3</strong> · 2026-12-24 · Session Changes Data, Rules and Clean-up (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/238">#238</a>)</summary>

- **Changed** Deleting a subject, class or term also deletes its session changes, ready for postponing, cancelling and adding sessions in the next releases.
- **Changed** A term's or time block's new dates are refused while a session change would fall outside them.
- **Security** New rules for session changes: only the school's admins and the subject's teachers may make them, never on a session whose register is saved, and at most 120 days past a time block's end.
- **Deploy notes** Deploy `firestore.rules` before the app: saving a term's or time block's dates, and deleting a subject, class or term, now read the new `sessionChanges` collection.

</details>

<a id="v2.124.2"></a>
<details>
<summary><strong>v2.124.2</strong> · 2026-12-24 · Shorter Deployed Firestore Rules Under the Compiled Size Limit</summary>

- **Changed** The Firestore rules are now deployed with short internal names, which makes room under Firebase's size limit for the rules of the next features. What each rule allows is unchanged.
- **Deploy notes** Deploy `firestore.rules` (`npm run firebase:deploy:rules`) after the merge or before it; the rules behave the same either way. If a deploy reports a 409 "Release … already exists", run it again with `--debug` to see the real error.

</details>

<a id="v2.124.1"></a>
<details>
<summary><strong>v2.124.1</strong> · 2026-12-24 · Monthly Time Block Check and Registration List Sync</summary>

- **Added** A monthly check for schools with time blocks: it finds blocks whose two date ranges differ, years left without a term, and terms outside every block. It fixes what it safely can, with an Audit Log entry by "Admin Script", keeps the public registration list in step with the school's time blocks, and lists the rest to fix on the Academic Calendar.
- **Deploy notes** Nothing to deploy. After the merge, run `node scripts/check-time-block-dates.mjs --key=<path> --project=<id>` (a dry run) and read its report before any `--apply`.

</details>

<a id="v2.124.0"></a>
<details>
<summary><strong>v2.124.0</strong> · 2026-12-24 · Delete Time Blocks Safely and Terms List in Custom Mode</summary>

- **Changed** Deleting a time block's term from the Terms list now deletes the whole time block, with its days off and public holidays, so nothing is left behind. It is refused while classes, timetable slots, assignments, registers or report data still use the block; the dialog says how many of each.
- **Changed** In a school with time blocks, the Terms list no longer offers Create: it points to the Academic Calendar, where time blocks are added. Only institution admins see Edit and Delete there.
- **Deploy notes** Deploy `firestore.rules` before the app: a public holiday may now be deleted together with its time block.

</details>

<a id="v2.123.0"></a>
<details>
<summary><strong>v2.123.0</strong> · 2026-12-24 · Edit Time Block Dates and Dates Differ Notice</summary>

- **Added** Time blocks have an **Edit dates** button for institution admins. A longer block lists the public holidays in the added days; a shorter one is refused while registers are saved on the days it leaves out, and offers to delete the days off you added there.
- **Added** A block whose two date ranges disagree shows **This block's dates differ** on its card, with **Make them match**. Teachers see a short note on the subject register meanwhile.
- **Changed** On a custom-calendar school, editing a time block's term from the Terms list now changes the whole block, so its dates can no longer drift apart. Making a block longer is done from Edit dates, and its status follows its dates.
- **Deploy notes** Deploy `firestore.rules` before the app: the Audit Log accepts the new "Time block dates edited" event.

</details>

<a id="v2.122.1"></a>
<details>
<summary><strong>v2.122.1</strong> · 2026-12-24 · Session Engine and Shared Date Generator</summary>

- **Fixed** The subject register no longer shows session days before a term starts or after it ends, in the first and last weeks of a term.
- **Changed** One shared rule now decides a subject's session days for the register, the overdue count and the offline register download, and one shared rule finds Home's next class and calendar marks. This prepares for postponing and cancelling single sessions.

</details>

<a id="v2.122.0"></a>
<details>
<summary><strong>v2.122.0</strong> · 2026-12-23 · Dark Mode for the Sign-In Pages</summary>

- **Added** Dark mode for the sign-in, register, forgot-password and new-password pages. They follow your theme; school logos stay on a light tile so they remain readable.
- **Changed** Until you pick a theme with the sun/moon button, the app follows the theme chosen on the home page, or else your device's light or dark setting, instead of always starting light. It changes with your device until you choose.
- **Fixed** The sign-in pages' footer text, the "(optional)" labels on the registration form and the red border around a field with an error now meet colour-contrast minimums.
- **Fixed** The photo picker's error message, on the registration form and the staff forms, is a darker red in the light theme so it is easier to read. In dark mode the page's own scrollbar is now dark too.

</details>

<a id="v2.121.1"></a>
<details>
<summary><strong>v2.121.1</strong> · 2026-12-23 · Dependency Security Updates</summary>

**Security**

- Updated es-toolkit to 1.54.0, fixing a high-severity security issue.
- Updated build and test tools to fix known security issues: hono 4.13.28.

</details>

<a id="v2.121.0"></a>
<details>
<summary><strong>v2.121.0</strong> · 2026-12-23 · Wide Two-Column Sign-In Card and Institution Help Line</summary>

- **Added** On wider screens (laptops, desktops, tablets held sideways) the sign-in box widens into two columns as you choose your institution: the institution on the left, Email Address and Password on the right. Narrower screens keep one column.
- **Added** The forgot-password page's first step uses the same wide layout; the two short steps after it stay narrow.
- **Added** A help line under Institution on both pages: "Not sure which to pick? Ask your school."

</details>

<a id="v2.120.0"></a>
<details>
<summary><strong>v2.120.0</strong> · 2026-12-22 · Login Help Tips, Wide-Screen Scaling and Register Pages on the Shared Card</summary>

- **Added** The login page's first screen explains each choice: "Already have an account? Sign in." and "New student? Register with your school.", each with a **?** help tip that opens on hover, tap or keyboard focus.
- **Changed** The register pages (the school list, the registration form and "Registration received") now use the same card and buttons as the login page.
- **Changed** The login, register and password pages grow in proportion on screens wider than 1440 pixels, as the dialogs do.
- **Fixed** The register pages' buttons, "← Back to Sign In" link and error messages now meet colour-contrast minimums, and "Forgot password?" has a larger tap area.

</details>

<a id="v2.119.2"></a>
<details>
<summary><strong>v2.119.2</strong> · 2026-12-22 · Sign In and Sign Out Wording</summary>

- **Changed** The header's button now reads Sign Out instead of Logout, the other Sign Out buttons use the same capitals, and the login page's first button reads Sign In.
- **Changed** The register pages' links now read Back to Sign In and Return to Sign In.
- **Changed** The guides use "sign in" and "sign out" throughout, and the contributing guide now states this rule.
- **Fixed** The Sign Out button's visible text now matches the name screen readers announce.

</details>

<a id="v2.119.1"></a>
<details>
<summary><strong>v2.119.1</strong> · 2026-12-22 · Remove the Finished Logo Backfill Script</summary>

- **Removed** The one-time logo script, `backfill-directory-logos.mjs`. It ran on 2026-12-22 and gave the one school still showing a full-size logo on the login page its small copy. Saving a logo now keeps the login page's copy current, so the script is no longer needed.
- **Removed** The `sharp` image tool, which only that script used. No change for users.

</details>

<a id="v2.119.0"></a>
<details>
<summary><strong>v2.119.0</strong> · 2026-12-22 · School Logos Reach the Login Page as Small Copies</summary>

- **Fixed** A school logo or name saved in Brand Settings or on the Institution Profile page now shows on the login page straight away. Before, it appeared only after someone used the school's student registration switch.
- **Fixed** Brand Settings now waits for a school's saved details before showing its form, so saving no longer blanks the motto, phone, email, address or colour.
- **Changed** The login and registration pages now load a small copy of each school's logo (at most 128 px) instead of the full image, so they open faster and use less of the free Firebase plan.
- **Added** A one-time owner script, `backfill-directory-logos.mjs`, makes the small logo copies for schools saved before this change. It lists schools missing from the login list and adds only the ones the owner names.
- **Deploy notes** Run `npm install` (adds the `sharp` dev dependency). After the deploy, run `node scripts/backfill-directory-logos.mjs --key=<key> --project=<id>` as a dry run and check its "No entry" list (the bulk-seed school and schools part-way through deletion are meant to stay off). Then run it again with `--apply`, adding `--create=<id>[,<id>]` only for schools that should appear on the login page. No Firebase rules or index deploy is needed.

</details>

<a id="v2.118.1"></a>
<details>
<summary><strong>v2.118.1</strong> · 2026-12-22 · Login Page Split and Accessibility Fixes</summary>

- **Changed** The login, Set a new password and forgot-password pages now share one card, password box and institution picker, so they look and behave alike.
- **Changed** Set a new password shows the page footer like the other signed-out pages.
- **Fixed** Screen readers now hear sign-in errors and which box each one belongs to.
- **Fixed** Error text, the show/hide password icon and the login page's Back link are easier to see.
- **Fixed** Password managers recognise the login page's email box as the username.

</details>

<a id="v2.118.0"></a>
<details>
<summary><strong>v2.118.0</strong> · 2026-12-22 · Large Files Limited to School Members (RTDB R2)</summary>

- **Security** Large lesson-note and assignment files can now be opened, saved, deleted and counted only by members of their own school.
- **Added** Each account now has a small membership record that the large-file rules check. The app adds it when an administrator creates, imports or reactivates an account, and removes it when the account is deactivated or deleted.
- **Added** An owner script, `sync-rtdb-members.mjs`, writes and repairs the membership records. Run it monthly, with the files sweep.
- **Changed** An account without a membership record sees "Large files aren't available to this account yet. Ask your school administrator." instead of a general error.
- **Deploy notes** Before merging, run `node scripts/sync-rtdb-members.mjs --key=<path> --project=<id> --apply` so every account has its record. After Vercel deploys, run `firebase deploy --only database`, then the sync script with `--apply` again to catch accounts made in between. No phone-app change is needed: its students and parents get records from the script.

</details>

<a id="v2.117.1"></a>
<details>
<summary><strong>v2.117.1</strong> · 2026-12-22 · Large-File Counters Tied to Real Files and Downloads (RTDB R1)</summary>

- **Security** The space and download counters for large files can no longer be changed on their own: they move only when a file is saved or deleted, or downloaded.
- **Security** Each account can download at most 500 MB of large files an hour, so no one account can use up the month's download allowance for every school. Past that, the app asks to try again later; files under 500KB still work.
- **Security** A save can add or remove only one large file at a time, so a school's space count always matches what is stored.
- **Changed** Deleting a school with the owner script also clears its large-file download counts, and the monthly large-file sweep removes download records older than last month.
- **Deploy notes** After merging, wait for Vercel to deploy, then run `firebase deploy --only database` straight away: until it runs, the new version can't save large files. Afterwards, tabs still open on an older version can't save or count large-file downloads until they reload. The phone app's large-file downloads need the matching change.

</details>

<a id="v2.117.0"></a>
<details>
<summary><strong>v2.117.0</strong> · 2026-12-21 · Group Work Tours and User Guide (Group Work W4)</summary>

- **Added** Take a tour on the Student Groups page and in each set: making sets, moving students, making groups of a chosen size, the warnings and copying a set to the next term. The spectator gets a view-only tour.
- **Added** A group assignment's page has its own tour: staff learn about the groups and grading a group, students about handing in for their group, and parents about their child's group.
- **Added** The user guide has new Student Groups sections for administrators and teachers, and explains group assignments for staff, students and parents.
- **Changed** The Assignments tour for staff now explains the Group assignment option.
- **Deploy notes** No deploy, index, script or setting.

</details>

<a id="v2.116.1"></a>
<details>
<summary><strong>v2.116.1</strong> · 2026-12-21 · Built-in Controls Follow the App's Theme</summary>

- **Fixed** Radio buttons, checkboxes, lists and scrollbars now follow the app's light or dark theme, not the device's, so a light page on a dark device no longer shows dark grey radio buttons.
- **Fixed** A spectator's page for an assignment in the Gradebook no longer reads the Gradebook column, which only grading uses.
- **Deploy notes** No deploy, index, script or setting.

</details>

<a id="v2.116.0"></a>
<details>
<summary><strong>v2.116.0</strong> · 2026-12-21 · Group Work for Students and Parents (Group Work W3b2)</summary>

- **Added** Group assignments for every school: a teacher can make an assignment for groups, one member hands in for the group, and the teacher grades it once, with one grade for everyone or a grade for each member.
- **Added** Students and parents now see a group's grade and feedback, or the student's own grade when each member was graded on their own, and the group's rubric scores.
- **Added** On the assignment page, a group graded member by member now lists each member's grade.
- **Fixed** A student's or parent's page for an assignment in the Gradebook no longer tries to read the Gradebook column, which was always refused and logged an error.
- **Deploy notes** No deploy, index or script. The `VITE_GROUP_ASSIGNMENTS` setting no longer exists: remove it from Vercel if it was ever set.

</details>

<a id="v2.115.0"></a>
<details>
<summary><strong>v2.115.0</strong> · 2026-12-18 · Group Grading for Staff (Group Work W3b1)</summary>

- **Added** Group grading for staff, still switched off in production: grade a group's work once for everyone or give each member their own grade, with the rubric scored once, and return the work for resubmission from the same dialog. The group's row shows its grade.
- **Fixed** Group work's files past their removal date are now removed when staff open the assignment, as students' own files already were.
- **Fixed** Grading a group in a Gradebook column that already held two results for one student now updates the one the Gradebook shows, and returning the work removes both.
- **Fixed** In the group grade dialog, Save stays off when the members' own grades fail to load, so the shared score can't replace them, and a slow load no longer fills in another group's dialog.
- **Deploy notes** No deploy, index, script or environment variable. Leave `VITE_GROUP_ASSIGNMENTS` unset on Vercel.

</details>

<a id="v2.114.1"></a>
<details>
<summary><strong>v2.114.1</strong> · 2026-12-17 · Group Grading Back End (Group Work W3a)</summary>

- **Added** The groundwork for grading group assignments: teachers will grade a group once for every member, or give each member their own grade, and return the group's work for resubmission. It has no screen yet and stays off until the next Group Work release.
- **Deploy notes** Deploy the Firestore rules (`npm run firebase:deploy:rules`) before this build goes live (deployed 2026-12-17). No index, script or new environment variable; leave `VITE_GROUP_ASSIGNMENTS` unset on Vercel.

</details>

<a id="v2.114.0"></a>
<details>
<summary><strong>v2.114.0</strong> · 2026-12-17 · Group Work Student and Parent Panels (Group Work W2b2)</summary>

- **Added** On a group assignment, a student in a group sees their group and its members, and hands in one piece of work for the whole group. Any member can resubmit, and everyone sees who submitted it.
- **Added** Parents see their child's group name and size, the group's work and files, and whether their child or another member submitted it. A parent added after the group handed in is told to ask the teacher to update the group's parents.
- **Added** Teachers and admins can download each group's files from its row on the assignment page.
- **Fixed** If deleting an assignment can't also delete the group set made for it, a message now says so and where to delete the set, instead of nothing.
- **Deploy notes** No `firebase deploy`, script or new environment variable. Leave `VITE_GROUP_ASSIGNMENTS` unset on Vercel: group assignments stay off in production until group grading (Group Work W3).

</details>

<a id="v2.113.0"></a>
<details>
<summary><strong>v2.113.0</strong> · 2026-12-17 · Group Work Staff Screens (Group Work W2b1)</summary>

- **Added** The staff side of group assignments is built but stays hidden until group grading is ready: a Group work box on the assignment form, a set made just for one assignment, and the assignment page listing each group with who handed in the work. A saved group assignment keeps its class, subject and term.
- **Changed** A group set that an assignment uses can't be deleted, and its card says how many assignments use it. Deleting a class, subject or term whose group sets are in use is refused with the reason.
- **Changed** The Student Groups editor won't move a student into a group after they handed in alone, or out of a group that has handed in, and deleting an assignment counts groups' submissions in its warning.
- **Deploy notes** Deploy the Firestore rules before this build goes live: `firebase deploy --only firestore:rules` (the deploy strips the comments first). New build-time variable `VITE_GROUP_ASSIGNMENTS`: leave it unset on Vercel; set it to `true` only for a local preview build. No index, script or backfill is needed.

</details>

<a id="v2.112.1"></a>
<details>
<summary><strong>v2.112.1</strong> · 2026-12-16 · Group Submissions Back End (Group Work W2a)</summary>

- **Added** Groups' submissions are ready behind the scenes: the database rules, indexes and upload code for one shared hand-in per group. Teachers can't make group assignments yet; that comes with the screens in a later update.
- **Changed** Deleting an assignment, deleting a school, the submission-file clean-up script and Free space now also remove groups' files, and the ungraded-work reminder counts each group's work once.
- **Security** Only a group's members may hand in its work, the members are fixed at its first hand-in, and only members, their parents and staff can read the files.
- **Deploy notes** Deploy the Firestore rules and indexes before this build goes live: `firebase deploy --only firestore:rules,firestore:indexes`. Until the two new `groupSubmissions` indexes finish building, Free space now and an admin's Home reminder leave groups out. The deploy now uploads a copy of the rules without comments, which it writes itself, because the rules passed Firebase's size limit. No script or backfill is needed.

</details>

<a id="v2.112.0"></a>
<details>
<summary><strong>v2.112.0</strong> · 2026-12-16 · Exams and the Gradebook in the User Guide and Tours (Exams in the Gradebook D)</summary>

- **Added** The user guide has a section on the Gradebook for teachers and administrators: choosing the class, subject and term, columns and weights, entering scores, and how exam columns and the Exams column work.
- **Added** The Gradebook tour ends with a step on exam columns, and the exam results tour explains Put in Gradebook, Change Gradebook choice and Excused to staff.
- **Changed** The user guide explains the exam form's Gradebook choices, and that a subject graded in the Gradebook counts only its Gradebook columns on the report card.

</details>

<a id="v2.111.1"></a>
<details>
<summary><strong>v2.111.1</strong> · 2026-12-16 · Exam Class and Gradebook Column Kept in Step (Exams in the Gradebook C2b)</summary>

- **Fixed** A published online exam that's in the Gradebook keeps its class, subject and term: the exam form shows them locked. To move it, first choose Not in the Gradebook on its results screen.
- **Fixed** Changing a published exam's questions before it opens now updates its own Gradebook column's out-of, which can't be edited in the Gradebook.
- **Deploy notes** Deploy the Firestore rules before merging: `firebase deploy --only firestore:rules`.

</details>

<a id="v2.111.0"></a>
<details>
<summary><strong>v2.111.0</strong> · 2026-12-16 · Schedule-only Exams in the Gradebook (Exams in the Gradebook C2a)</summary>

- **Added** A schedule-only exam can now go in the Gradebook: on the exam form, choose An existing column or Its own column (with its out-of and weight). Its marks are typed in the Gradebook as usual.
- **Added** The Gradebook labels a schedule-only exam's column "Scheduled exam". Its cells, out-of and Delete work as for any column.
- **Changed** When an exam leaves its own column, the column is deleted only if it has no marks; otherwise it stays as an ordinary column.
- **Changed** Ticking Online exam on a schedule-only exam that's in a column takes it out of the column when saved; choose again for the online exam.

</details>

<a id="v2.110.0"></a>
<details>
<summary><strong>v2.110.0</strong> · 2026-12-16 · Change an Online Exam's Gradebook Choice (Exams in the Gradebook C1)</summary>

- **Added** On a published online exam's results, staff can **Put in Gradebook** or **Change Gradebook choice**: the released scores move to the new place, after a summary of what will happen. Its own column is deleted once empty, and the Exams averages are worked out again.
- **Added** The Gradebook offers **Delete** on the Exams column once no exam uses it.
- **Deploy notes** Deploy the Firestore rules before merging: `firebase deploy --only firestore:rules` (an exam's staff may delete its own Gradebook column). No new indexes.

</details>

<a id="v2.109.0"></a>
<details>
<summary><strong>v2.109.0</strong> · 2026-12-16 · Excused Marks and Exams Column Details</summary>

- **Added** On the results of an exam in the Exams column, staff can mark a student with no attempt **Excused**, with an optional reason, and remove the mark until the term is completed. An excused exam doesn't count in that student's Exams average.
- **Added** The Gradebook's Exams column has **Details**: a table of each student's exams, showing the percentage, 0 for a missed exam, Excused, or not counted yet.
- **Added** Students and parents see **Excused** on their Exams list instead of Missed.
- **Added** The results CSV shows Excused as the status of an excused student.
- **Deploy notes** Deploy the Firestore rules before merging: `firebase deploy --only firestore:rules` (the new `excused` records). No new indexes.

</details>

<a id="v2.108.1"></a>
<details>
<summary><strong>v2.108.1</strong> · 2026-12-16 · Dependency Security Updates</summary>

**Security**

- Updated build and test tools to fix known security issues: semver 7.8.6/6.3.2.

</details>

<a id="v2.108.0"></a>
<details>
<summary><strong>v2.108.0</strong> · 2026-12-15 · The Exams Column (Exams in the Gradebook B1)</summary>

- **Added** An online exam's Gradebook section has a fourth choice, **The Exams column**: one column per class, subject and term, out of 100, holding each student's average of the exams that use it.
- **Added** The first exam to use the Exams column makes it when it's published, with the weight chosen on the form; later exams show its weight and how many exams use it.
- **Added** The averages update when an exam's scores are released, synced, overridden or regraded. A missed exam counts as 0 once the exam is finalized.
- **Changed** Deleting an exam that uses the Exams column takes it out of the averages; its scores stay as exam results.

</details>

<a id="v2.107.0"></a>
<details>
<summary><strong>v2.107.0</strong> · 2026-12-15 · Choose an online exam's Gradebook column</summary>

- **Added** The Add/Edit Exam form has a Gradebook section for online exams: keep the scores out of the Gradebook, put them in one of the class's empty Gradebook columns, or give the exam its own column with a weight you choose.
- **Added** An exam set to its own column gets that column in the Gradebook when it's published, named after the exam and out of its total points.
- **Added** When an exam would give a subject its first Gradebook scores, the form warns that the report card will then count only Gradebook columns, and waits until you tick I understand.
- **Changed** The Gradebook choice can be changed while the exam is a draft; once published, the form shows it read-only for now.
- **Changed** Deleting an exam frees its Gradebook column: a draft's picked column becomes an ordinary column again, and any other shows "Exam deleted" and can be deleted (by an administrator while it holds the exam's scores).
- **Changed** Assignments and exams are never graded into the same Gradebook column: each form leaves out the other's columns.
- **Deploy notes** The Firestore rules that accept the new `gradebookWeight` field on exams (`firebase deploy --only firestore:rules`) must be live before this ships; they were deployed to production on 2026-12-15.

</details>

<a id="v2.106.2"></a>
<details>
<summary><strong>v2.106.2</strong> · 2026-12-15 · Exam Scores in Gradebook Columns (Exams in the Gradebook A1)</summary>

- **Changed** The Gradebook now shows a column filled by an online exam with an "Online exam" link to its results. Its scores are read-only there, it can't be deleted from the Gradebook, and its type and max score are locked.
- **Changed** Groundwork for exam scores in the Gradebook: an online exam set to a Gradebook column writes its released scores into it, rescaled to the column's max score and rounded to one decimal place, and keeps them there after a re-grade or override. Choosing the column on the exam form comes in the next release.
- **Changed** Any teacher of a subject can now update an online exam's scores in the results, for example by re-grading, not only the teacher who first saved them.
- **Security** Teachers can no longer delete an online exam's scores from the results, even when they sit in a Gradebook column; only an administrator can.
- **Deploy notes** Deploy the Firestore rules before merging: `firebase deploy --only firestore:rules`.

</details>

<a id="v2.106.1"></a>
<details>
<summary><strong>v2.106.1</strong> · 2026-12-15 · Parents See Children in an Extra Class</summary>

- **Fixed** On an assignment's page, parents now see the work and grade of a child who is in the assignment's class as an extra class, not only their home class.
- **Fixed** When several of a parent's children are on the same assignment, the page shows each child's submission, named.

</details>

<a id="v2.106.0"></a>
<details>
<summary><strong>v2.106.0</strong> · 2026-12-15 · Student Groups Tools (Group Work W1b)</summary>

- **Added** Make groups on the Student Groups editor: choose how many students go in each group, randomly or by name, see the groups, then apply them.
- **Added** Copy to next term: copy a group set to a later term and class, keeping the students who are still there and listing those who aren't.
- **Added** The editor checks that students and parents see each group correctly, and offers Rebuild group details when they don't.
- **Changed** A student moved to another group slides into place, and new groups fade in, unless the device asks for reduced motion.
- **Changed** Deleting a class, subject or term also deletes its student group sets.
- **Deploy notes** Deploy the Firestore rules before this build: `firebase deploy --only firestore:rules` (a copied group set may record the set it came from). Already deployed to production on 2026-12-15.

</details>

<a id="v2.105.0"></a>
<details>
<summary><strong>v2.105.0</strong> · 2026-12-15 · Student Groups (Group Work W1a)</summary>

- **Added** A Student Groups page for teachers, senior teachers and admins: make sets of groups for a class, subject and term, and move students between groups. The spectator can view them.
- **Added** Saving warns when someone else changed the set first, and each change is recorded in the audit log.
- **Changed** Deleting a student also takes them out of their groups.
- **Deploy notes** Deploy the Firestore rules before this build: `firebase deploy --only firestore:rules` (new `groupSets` rules and the `group_set_edit` audit type). Already deployed to production on 2026-12-15.

</details>

<a id="v2.104.0"></a>
<details>
<summary><strong>v2.104.0</strong> · 2026-12-14 · Assignments Tours</summary>

- **Added** "Take a tour" on the Assignments list and on each assignment's page, with steps for teachers, administrators, students, parents and spectators.
- **Changed** The user guide and privacy notice now describe the ungraded-work reminder, the monthly clean-up of submitted files, how long submission records are kept, and how to open students' files safely.

</details>

<a id="v2.103.0"></a>
<details>
<summary><strong>v2.103.0</strong> · 2026-12-14 · Ungraded Work Reminder on Home</summary>

- **Added** In a term's last 14 days, teachers, senior teachers and admins see on Home how much work is still ungraded, with links to it. From 3 days before the term ends it warns that the files will be removed.
- **Deploy notes** Deploy the new Firestore index before this build: `firebase deploy --only firestore:indexes` (submissions, across the school: institutionId, termId, status).

</details>

<a id="v2.102.0"></a>
<details>
<summary><strong>v2.102.0</strong> · 2026-12-14 · Ungraded Work Reminder on Assignments</summary>

- **Added** In a term's last 14 days, the assignment page shows the people who grade how much work is still ungraded, and from 3 days before the term ends it warns that the files will be removed at the term's end. Ungraded students are listed first.
- **Added** The Assignments list shows an "{n} ungraded" badge on those assignments, with a "Has ungraded work" filter.

</details>

<a id="v2.101.1"></a>
<details>
<summary><strong>v2.101.1</strong> · 2026-12-14 · Submission files sweep and counter rebuild scripts</summary>

- **Added** A monthly clean-up script for the super administrator removes submission files past their removal date in every school, uploads that were replaced or abandoned, and submission records past their 182 days, so records are kept no longer than the Privacy Notice says.
- **Added** A script recalculates the submission space counters from the stored files, for when a meter looks wrong.
- **Removed** The old attachment trim script: since the conversion to the new file format there is nothing left for it to trim.
- **Deploy notes** Deploy the Firestore indexes (`firebase deploy --only firestore:indexes`) for the new single-field index on `uploads.status`, before running the sweep.
- **Deploy notes** Run `node scripts/sweep-submission-files.mjs --key=<path>` (a dry run), then with `--live`; after that, monthly. Run `node scripts/rebuild-submission-file-usage.mjs --key=<path>` as a dry run to confirm the counters.

</details>

<a id="v2.101.0"></a>
<details>
<summary><strong>v2.101.0</strong> · 2026-12-14 · Submission Space Meters, Free Space Now and the Pause Switch</summary>

- **Added:** administrators see their school's submission space on Home: how much of the 75 MB is used, a warning from 80%, and how far over it is.
- **Added:** **Free space now** removes, at once, the files of up to 50 submissions already past their removal date, and says if more remain. Grades and file names stay.
- **Added:** the super administrator sees the space used by every school together and by each school, and can pause large submissions everywhere, without a deploy.
- **Deploy notes:** deploy `firestore.rules` and `firestore.indexes.json` before the build goes live (`firebase deploy --only firestore:rules,firestore:indexes`), and wait for the new `submissions` index to finish building. No scripts to run and no new environment variables.

</details>

<a id="v2.100.1"></a>
<details>
<summary><strong>v2.100.1</strong> · 2026-12-13 · Remove the Finished Removal-Date Fix</summary>

- **Removed:** the one-time script that brought forward the file-removal date of work graded before v2.100.0. It ran on 2026-12-14 and changed 1 submission; a second dry run found none left.

</details>

<a id="v2.100.0"></a>
<details>
<summary><strong>v2.100.0</strong> · 2026-12-13 · Submission Files Removed on Schedule</summary>

- **Added:** students' submitted files are now removed to save space: at the end of the term, or 14 days after the work is graded if that is sooner. Grading again starts the 14 days again, and a Return keeps the files until the term ends. The grade and the file names stay.
- **Added:** under a submission's files, the page says "Files kept until" a date, and afterwards that the files were removed. Download is no longer offered once that date has passed.
- **Changed:** a downloaded copy on the device is removed by the school's removal date at the latest.
- **Removed:** the code that read files handed in before v2.96.0. Every such file was converted on 2026-12-13.
- **Deploy notes:** deploy `firestore.rules` before the build goes live (`firebase deploy --only firestore:rules`). After the build is live, run `node scripts/fix-graded-files-delete-at.mjs --key=<path>` as a dry run, then with `--live`, to bring forward the removal date of work graded before this release. No index changes and no new environment variables.

</details>

<a id="v2.99.0"></a>
<details>
<summary><strong>v2.99.0</strong> · 2026-12-13 · Download All and Encrypted Copies of Submission Files</summary>

- **Added:** Download all for a student's files. Teachers and admins get it in the Grade dialog, and parents on their child's work; on a computer it saves one zip named after the student and the assignment. Phones and tablets follow the same switch as lesson notes.
- **Changed:** a submission file you download is kept on the device, encrypted with your own key, so opening it again is quicker and costs no reads. Copies stay after sign-out for up to 14 days, only the same account can open them, and the device keeps at most 50 MB of them.
- **Changed:** the Privacy Notice and the user guide describe the kept copies.
- **Deploy notes:** none. No rules, index or script changes, and no new environment variables.

</details>

<a id="v2.98.1"></a>
<details>
<summary><strong>v2.98.1</strong> · 2026-12-13 · Animations That Now Play</summary>

- **Fixed:** animations that never played now do. The phone menu slides in, the sidebar collapses smoothly, arrows turn, quick-action cards lift on hover and buttons fade. Colour changes and the light/dark switch fade at the same speed as before.
- **Deploy notes:** none. No rules, index or script changes.

</details>

<a id="v2.98.0"></a>
<details>
<summary><strong>v2.98.0</strong> · 2026-12-13 · Several Files, Photo Compression and Take Photo for Submissions</summary>

- **Added:** students can hand in up to 12 files at once (5 MB each, 15 MB in total). Files go into a list, each with its size and a Remove button, and one Submit sends them all, with each file's progress shown.
- **Added:** on a phone or tablet, Take photo opens the camera; on a computer, files can be dropped on the page.
- **Added:** large photos are made smaller on the student's device before they are sent, which also removes their location details. HEIC photos get a message saying to save them as JPEG.
- **Added:** students can download the files they handed in.
- **Deploy notes:** none. No rules, index or script changes.

</details>

<a id="v2.97.1"></a>
<details>
<summary><strong>v2.97.1</strong> · 2026-12-13 · Remove the Finished Submission Files Conversion</summary>

- **Removed:** the one-time script that moved old submission files into chunks. It ran on 2026-12-13 and nothing is left for it to convert.

</details>

<a id="v2.97.0"></a>
<details>
<summary><strong>v2.97.0</strong> · 2026-12-12 · Submission Files Removed With Their Assignment, and Old Files Converted</summary>

- **Fixed:** deleting an assignment now also removes every student's uploaded files and gives their space back to the school.
- **Changed:** students hand in work only through the upload with progress and Cancel. A page opened before v2.96.0 must be reloaded before it can submit.
- **Added:** an owner-run script moves work handed in before v2.96.0 into the same storage as new work, and removes the second copy each attempt kept.
- **Changed:** deleting an institution also frees its submission space on the all-schools total, and the orphan clean-up script removes leftover uploads with their counted space.
- **Deploy notes:** deploy the Firestore rules before this build goes live: `firebase deploy --only firestore:rules` from `sms-system/`. Once it is live, run `node scripts/prune-orphan-submissions.mjs` and then `node scripts/convert-legacy-submission-files.mjs`, each as a dry run first and then with `--live` (`--limit` splits a large conversion over days). The mobile app can no longer submit until it uses the chunked upload.

</details>

<a id="v2.96.0"></a>
<details>
<summary><strong>v2.96.0</strong> · 2026-12-12 · Larger Submissions in Firestore Chunks</summary>

- **Added:** students can hand in a file of up to 5 MB (was 500 KB), with a progress bar, Cancel, and Retry when the connection drops. Cancel keeps the previous submission.
- **Added:** teachers, admins and linked parents can download work handed in either way, before or after this version.
- **Changed:** submission files are kept in pieces outside the submission itself, so lists and rosters no longer load them, and each school's submission space (75 MB, 300 MB across all schools) is counted. When a school's space is full, only work over 500 KB is refused.
- **Security:** a student may start at most 10 uploads an hour and one at a time per assignment.
- **Deploy notes:** deploy the Firestore indexes and rules before this build goes live: `firebase deploy --only firestore:indexes,firestore:rules` from `sms-system/`. The rules still accept submissions from older open tabs. The mobile app's inline submit keeps working until the next submissions release (C2); the mobile notes say so.

</details>

<a id="v2.95.0"></a>
<details>
<summary><strong>v2.95.0</strong> · 2026-12-11 · Closing Dates and Return for Resubmission</summary>

- **Added** an optional "Submissions close on" date for each assignment. Left blank, work can be handed in until 3 days before the term ends (never before the due date), and the form shows that date. A later date shows a warning that late work may be removed at term end before it is graded.
- **Added** Return for resubmission in the grade dialog: the teacher hands graded work back, the grade is removed from the gradebook and report cards, and the student can resubmit until the closing date. The work shows as Returned.
- **Changed** students can no longer submit after an assignment closes, or resubmit work once it is graded unless the teacher returns it. The page says why.
- **Changed** a term edit now also moves a teacher's closing date that falls after the new term end, and lists it before saving.
- **Security** the Firestore rules now require every assignment's due, closing and term-end times and check them against its dates, refuse submissions after closing and on graded work, and let a teacher delete a result only when returning that work.
- **Deploy notes:** deploy the Firestore rules before merging: `firebase deploy --only firestore:rules --project school-sms-v1`. They accept what v2.94.1 writes. No indexes, environment variables or script runs.

</details>

<a id="v2.94.1"></a>
<details>
<summary><strong>v2.94.1</strong> · 2026-12-11 · Remove the Finished Due-Times Backfill</summary>

- **Removed** the one-time script that moved older assignments' due times to 11:59 pm Jamaica time. It ran on 2026-12-11 and updated 214 assignments, so it is no longer needed.
- **Changed** where the demo-school seed gets its due-date helpers; the assignments it creates are the same as before.
- **Deploy notes:** none. No rules, indexes, environment variables or script runs.

</details>

<a id="v2.94.0"></a>
<details>
<summary><strong>v2.94.0</strong> · 2026-12-11 · Due Dates in Jamaica Time and Term Date Checks</summary>

**Added**

- Teachers can pick a due time for an assignment, in Jamaica time, in 15-minute steps. Without one, work is due at 11:59 pm on the due date.
- Changing a term's dates lists the assignments the new dates affect before saving. Work due after the new end date moves to it.

**Changed**

- An assignment's due date must fall within its term, and terms that have ended are no longer offered.
- A term's end date must be after its start date, in every form and on the server.

**Fixed**

- Work handed in on its due day is no longer marked late. Assignments were due at 7 pm the evening before, Jamaica time.
- Older assignments whose due date falls outside their term can still be edited.

**Deploy notes**

- Run `firebase deploy --only firestore:rules` before the new build goes live.
- After the build is live, run `node scripts/backfill-assignment-due-times.mjs --key=<path>` as a dry run, check what it lists, then run it again with `--live`.

</details>

<a id="v2.93.1"></a>
<details>
<summary><strong>v2.93.1</strong> · 2026-12-11 · Safer Assignment Submissions</summary>

**Security**

- A submission's time is now checked against the server's clock, so work can no longer be backdated to avoid being marked late. If a device's clock is far out, the student is asked to check it and try again.
- Students can hand in work only for published assignments of their own classes.
- The server now checks each submitted file's size, name and type, and allows at most 20 attempts per piece of work. A student who has used all 20 is told so. Each attempt must match the submission it belongs to.

**Changed**

- The app's file-size limits are kept in one place. The limits themselves are unchanged.

**Deploy notes**

- Deploy the Firestore rules (`npm run firebase:deploy:rules`) before this build goes live. The current build already writes what the new rules accept, as long as the device clock is right.

</details>

<a id="v2.93.0"></a>
<details>
<summary><strong>v2.93.0</strong> · 2026-12-11 · Holidays on the Dashboard Week Schedule</summary>

**Changed**

- The week schedule on the teacher and parent Home pages and on a teacher's detail page is now the same week grid as the Schedule page. Public holidays and school closures show in their day's column, and **Open Schedule** opens the full page. On a phone it shows one day at a time.
- On a teacher's detail page, administrators and spectators can open that teacher's week on the Schedule page.
- During a school break, the week shows the first week of the next term, for parents as for teachers. A parent whose child has no class yet is told so, as on the Schedule page.
- The week schedule loads once and is reused for a few minutes instead of staying connected, which saves database reads.

**Removed**

- The senior teacher's Home no longer has the Events card, which only ever said events were coming soon. The month calendar now takes the full width.
- The old calendar library and its date library are gone, so the app downloads less.

**Deploy notes**

- None: no `firebase deploy`, script or environment variable.

</details>

<a id="v2.92.0"></a>
<details>
<summary><strong>v2.92.0</strong> · 2026-12-11 · Holidays on the Registers and Attendance Summary</summary>

**Changed**

- The General Register names each day off in its column: **Holiday** for a public holiday, **Closed** for a day the school is closed.
- The Subject Register says when a holiday or closure takes away a lesson, for example "No lesson on Mon May 25. Public holiday: National Labour Day (observed)."

**Fixed**

- The overdue-registers alert on the admin and spectator Home pages no longer counts weekends and days off, follows each subject's own meeting days, and works for schools on time blocks. The senior teacher's overdue-register banner follows the same school days.
- The Attendance Summary Register no longer counts registers taken on a day that later became a holiday; such days show **H** in the summary, the PDF and the spreadsheets.

**Deploy notes**

- None.

</details>

<a id="v2.91.0"></a>
<details>
<summary><strong>v2.91.0</strong> · 2026-12-10 · Holidays on the Month Calendar</summary>

**Added**

- The month calendar on every dashboard marks public holidays and days the school is closed, each with its own icon and colour, and explains them in a key.
- An **Upcoming days off** list under the month calendar shows the next three.

**Changed**

- The Schedule and lesson-plan date warnings name a day off the same way everywhere, for example "Public holiday: National Labour Day (observed)" or "School closed: Sports Day".

</details>

<a id="v2.90.0"></a>
<details>
<summary><strong>v2.90.0</strong> · 2026-12-10 · Holiday Register Warning and Rebuild Notice</summary>

**Added**

- Making a day a holiday when registers were already taken that day asks first; the registers are kept but stop counting.
- A holiday change inside a term with attendance shows every admin a notice to rebuild that term's attendance percentages, until someone dismisses it or runs **Rebuild Summaries**.
- **Rebuild Summaries** lists the terms a holiday change touched since the last rebuild.

</details>

<a id="v2.89.0"></a>
<details>
<summary><strong>v2.89.0</strong> · 2026-12-10 · Holidays for Time Blocks and Holiday Review List</summary>

**Added**

- Schools on time blocks get public holidays: creating a block lists the holidays inside its dates to review, and each block has a **Days off** list to add, edit, turn off and refresh them.
- The holiday step of the year wizard and the time-block forms has an **Add a holiday** row for a holiday the Minister appoints in the Gazette.

**Fixed**

- Editing a draft year again no longer drops Gazette holidays saved as a range or turned off, and keeps every saved day off in place.
- Schools on time blocks no longer read the days off of blocks that have ended.
- Changing a draft year's or a new time block's dates keeps the Gazette holidays that still fall inside them.

</details>

<a id="v2.88.0"></a>
<details>
<summary><strong>v2.88.0</strong> · 2026-12-10 · Holiday Manager and Public Holiday Refresh</summary>

**Added**

- The Academic Calendar's **Holidays and days off** list shows every holiday and closure by date, with filters, and lets administrators edit a day, turn it off or on, delete a day they added, and add a public holiday from the Gazette.
- **Refresh public holidays** adds any holiday missing from the year, such as the Monday a weekend holiday moves to (Mon 24 May 2027 for Labour Day), and turns off the old weekend entry. Schools set up earlier see a notice until they use it.
- The automatic next-year draft now comes with its terms and public holidays, and the confirmation page lists them with that year's Easter dates.

**Fixed**

- Setting up a year saves the year, terms, holidays and closures together, so a dropped connection can't leave half a calendar.
- A holiday unticked in a draft year is kept as turned off instead of being lost, and a closure range can no longer end before it starts.
- A draft year's terms no longer show as the current term before the year is activated, and activating a year marks the previous year's terms completed.

**Security**

- The rules now check every holiday and closure an administrator saves, and a public holiday from the law can be turned off but not deleted.

**Deploy notes**

- Before merging, run `node scripts/non-school-days-report.mjs --key=<path> --read` (read-only) and fix any document it lists, then `firebase deploy --only firestore:rules`.
- Send the mobile developer the note on turned-off holidays (`isActive: false`).

</details>

<a id="v2.87.0"></a>
<details>
<summary><strong>v2.87.0</strong> · 2026-12-09 · Password Requests Tours and Guide</summary>

**Added**

- A **Take a tour** button on Password requests walks administrators and spectators through opening requests, the email count, the tabs, approving, rejecting and the emails.
- While a school takes password requests, the People list tours explain the key badge, and the administrator's home tour shows the Password requests card.
- The user guide explains how to ask for a new password from the sign-in page, and how administrators handle requests.

**Deploy notes**

- None: no Firestore rules, indexes, environment variables or scripts change.

</details>

<a id="v2.86.3"></a>
<details>
<summary><strong>v2.86.3</strong> · 2026-12-09 · Password Change Email Wording</summary>

**Fixed**

- The password change link now opens the School Portal's own page, so a school's request is marked Changed, **Send notice** can send the "was this you?" email, and "Changed password" appears in My activity. Firebase Support updated the project's email for us.

**Changed**

- The heads-up email and the "Forgot password?" page now say the link comes in an email from School Portal with the subject "Change your School Portal password".

**Deploy notes**

- In EmailJS, each school's password-change template must have **To Email** `{{to_email}}`, **Subject** `{{subject}}` and **Reply To** `{{reply_to}}` (Settings beside the content). With EmailJS's sample `{{email}}`, every heads-up and notice fails with code 422. GENR8-3D's template was corrected on 2026-12-09.

</details>

<a id="v2.86.2"></a>
<details>
<summary><strong>v2.86.2</strong> · 2026-12-09 · One Day-Off Check and Jamaica Time on the Schedule</summary>

**Fixed**

- The Schedule and the next-class card now follow Jamaica's clock on every device, for both the date and the time of day, so "On now", "Today" and the current week match the registers.
- A badly stored holiday or term date no longer stops the registers or the Schedule from opening; the day is skipped.

**Changed**

- Every attendance count, register, Schedule day and lesson plan warning now decides whether a day is off with one shared check, and the date helpers live in one place. Nothing else changes on screen.
- The General and Subject Attendance registers share one week bar.

</details>

<a id="v2.86.1"></a>
<details>
<summary><strong>v2.86.1</strong> · 2026-12-09 · Public Holiday Weekend Rules and Jamaica Time</summary>

**Fixed**

- Public holidays now follow Jamaica's weekend rules. National Labour Day on a Saturday or Sunday moves to the Monday; New Year's Day, Emancipation Day and Independence Day on a Sunday move to the Monday; and a Sunday Christmas makes Monday and Tuesday the days off. New academic years store these observed days, so a day like Monday 24 May 2027 is no longer counted as a school day. Existing years keep their saved days until a later update lets admins refresh them.
- The academic year set-up shows each moved holiday's statutory date, and a hint in years when Boxing Day falls on a Sunday.
- "Today" now follows Jamaica's clock on every device. After 7 pm the registers, the attendance pages, the calendar, the lesson plan checks and the offline register copies no longer jump to tomorrow or next week.
- The attendance PDF's "Current week" no longer starts on a Tuesday in the evening.
- "National Heroes' Day" is spelled with its apostrophe.

**Deploy notes**

- None: no Firestore rules, indexes or environment variables change, and no script needs running.

</details>

<a id="v2.86.0"></a>
<details>
<summary><strong>v2.86.0</strong> · 2026-12-09 · Exam Paper Tours</summary>

**Added**

- A **Take a tour** button on an online exam's results page walks staff through the summary, the toolbar, the students' rows, a student's paper and turning on the students' review. Spectators get a shorter tour of what they can view.
- A **Take a tour** button on a student's paper review walks them through their score, the notes, the summary line and filter, and each question's result.

**Deploy notes**

- None: no Firestore rules, indexes, environment variables or scripts change.

</details>

<a id="v2.85.0"></a>
<details>
<summary><strong>v2.85.0</strong> · 2026-12-08 · Student Exam Paper Review</summary>

**Added**

- Students can review their own online exam paper once their score is released and the exam closed more than two hours ago: each question, the options they chose and whether each was correct, with a filter for the ones they got wrong or left blank. They never see the correct answers or the points, and parents never see a paper.
- A **Review your paper** link on the exam's finished screen and a **Review** link on the student's Exams list, or the time the review opens.
- New online exams allow the review, and the exam form says so. For an older exam, staff can press **Turn on review** on the results page; it cannot be turned off.

**Changed**

- Extra time can no longer take a student past two hours after the exam closes, so nobody is still sitting when reviews open.

**Deploy notes**

- Deploy the Firestore rules in two steps. Before merging, deploy a transitional copy of `sms-system/firestore.rules` that does not yet require `review == true` on a new exam or one becoming online (`firebase deploy --only firestore:rules`), so the live app keeps saving exams. Once Vercel serves this version, deploy the repository's `sms-system/firestore.rules`.
- No new indexes, environment variables or scripts.

</details>

<a id="v2.84.0"></a>
<details>
<summary><strong>v2.84.0</strong> · 2026-12-08 · Exam Paper PDFs</summary>

**Added**

- Staff who manage an online exam can download one student's paper as a PDF from that student's paper (**Download PDF**).
- **Download all papers (PDF)** on an exam's results page saves every paper of the class in one file, in name order, with a cover page showing the average, lowest and highest score, how many were graded and how hard each question was.
- Each paper download is recorded in the audit log as "Exam paper downloaded". If the record can't be written, for example offline, no file is saved. Spectators can view papers on screen but can't download them.
- Paper PDFs print maths symbols (such as √, ≤ and π), Greek letters and accented names correctly.

**Deploy notes**

- Deploy the Firestore rules (`firebase deploy --only firestore:rules`) before this version goes live: they add the `exam_paper_download` audit event. Until then, downloads are refused and no file is saved. No new indexes, environment variables or scripts.

</details>

<a id="v2.83.0"></a>
<details>
<summary><strong>v2.83.0</strong> · 2026-12-08 · Exam Papers Kept and Staff Paper View</summary>

**Added**

- Staff can open each student's paper from an online exam's results: every question with what the student chose, the correct options, whether they got it right and the points, plus when they left the exam page. Spectators can view it too.
- Each student's answers are now saved as a paper when they are graded or given a score.

**Changed**

- Finalizing an online exam now keeps every student's paper instead of deleting their answers. The Finalize dialog says so.
- An online exam's answer key can no longer change after the exam is finalized.
- Deleting an exam, a student or an institution also deletes their exam papers.

**Deploy notes**

- Deploy the Firestore rules **before** this version goes live: `firebase deploy --only firestore:rules`. The new app writes papers that the old rules refuse. Under the new rules an older app can still grade but can't finalize until it reloads.
- Deploy the Firestore indexes too: `firebase deploy --only firestore:indexes`. It stops Firestore indexing every answer in each kept paper, which would otherwise take several times the paper's own storage.

</details>

<a id="v2.82.1"></a>
<details>
<summary><strong>v2.82.1</strong> · 2026-12-05 · Sidebar Follow-ups</summary>

**Changed**

- Students' and parents' Home card now reads **Lesson Notes**, like their other cards. Senior teachers keep "View Lesson Notes".

**Fixed**

- On phones, opening the menu moves focus into it and keeps the page behind it out of reach; closing it by tapping outside or picking a page puts focus back on the menu button.
- Screen readers no longer hear an unnamed region around the main navigation.

</details>

<a id="v2.82.0"></a>
<details>
<summary><strong>v2.82.0</strong> · 2026-12-05 · Sidebar Regroup by Task</summary>

**Changed**

- The sidebar is grouped by task. Teaching, Assessment, Conduct, Collectives, Admissions and System join the existing groups, and Terms moves beside the Academic Calendar. Everyone still sees the same pages.
- "Lessons" is now **Lesson Notes** everywhere: in the sidebar, as the page heading for every role, and on the Home cards ("View Lesson Notes").

**Fixed**

- Sidebar group headings and the collapse button are easier to read in light and dark mode.
- Sidebar hover effects stay still when your device asks for reduced motion, the Start Tour button is easier to tap on phones, and screen readers hear when Institution Profile needs attention.

</details>

<a id="v2.81.0"></a>
<details>
<summary><strong>v2.81.0</strong> · 2026-12-05 · Sidebar Group Order</summary>

**Changed**

- The sidebar's groups now run People, Attendance, Timetable, Curriculum, Outcomes, Reports, Administration and Other, for every role, so attendance and the timetable sit near the top. Each group keeps the same pages, and you still see only the pages your role can open.
- The demo testing guide now names the sidebar groups where Create Account, Academic Calendar, Houses and Institution Profile are found.

</details>

<a id="v2.80.1"></a>
<details>
<summary><strong>v2.80.1</strong> · 2026-12-05 · Dependency Security Updates</summary>

**Security**

- Updated build and test tools to fix known security issues: minimatch 11.0.10.

</details>

<a id="v2.80.0"></a>
<details>
<summary><strong>v2.80.0</strong> · 2026-12-05 · Password Request Badge, Activity Entry and Cleanup</summary>

**Added**

- The Students, Teachers, Parents and Spectators lists show "Password change requested" or "Change link sent" under a person's name while their school takes password requests. The badge opens the Password requests page.
- After someone changes their password through a change link, their next sign-in adds "Changed password" to their My activity.
- An owner-run cleanup that deletes password requests more than 7 days old, for schools whose administrators rarely open the Password requests page.

**Changed**

- The password-change emails read more clearly: the heads-up says nothing has changed yet and names the sender and subject of the separate link email. The email template now uses 10 variables instead of 12.

**Deploy notes**

- Run `firebase deploy --only firestore:rules` before the app goes live (a person may read their own password request at sign-in and stamp it once; the `password_change` activity type).
- Before merging, paste the new `docs/email-templates/password-change-email.html` into the existing EmailJS password-change template and save it (same template id). It also works with v2.79.0.
- `node scripts/cleanup-password-requests.mjs --key=<path>` is optional; it is a dry run unless `--live` is given.

</details>

<a id="v2.79.0"></a>
<details>
<summary><strong>v2.79.0</strong> · 2026-12-05 · Password Change Emails</summary>

**Added**

- Password requests can now email the person from the school: a heads-up when a request is approved (ticked by default), and a "was this you?" notice after the password is changed. Both use the school's own email template and never contain the link or a password.
- A Send heads-up button for approved requests that had none, and a Send notice button for changed requests.
- The Password requests page shows how many school emails were sent this month, out of the 200 the email plan allows (sign-in emails included). Each person gets at most 12 of these emails, and one heads-up a day.

**Deploy notes**

- Run `firebase deploy --only firestore:rules` before the app goes live (two new audit types and the email stamps on requests).
- To let a school open password requests: create its EmailJS template from `sms-system/docs/email-templates/password-change-email.html` and add the template's id to `institutions/<id>/email_settings/config` as `changeTemplateId`. It is the second template, which is all EmailJS's free plan allows.

</details>

<a id="v2.78.0"></a>
<details>
<summary><strong>v2.78.0</strong> · 2026-12-04 · Password Request Approvals</summary>

**Added**

- A Password requests page for administrators: see who asked for a password change, approve a request so the person gets a one-time link by email, or reject it. Spectators can view the page.
- An Open/Close switch for password requests, on that page and on Institution Profile. It can only be opened once the school's password-change email template is set up, which arrives in the next update.
- A home card counting waiting requests, shown while a school's requests are open.

**Security**

- Inactive accounts cannot be approved, and only the platform owner can approve a request for an administrator account. Each approval, rejection and switch change is in the audit log.

**Deploy notes**

- Run `firebase deploy --only firestore:rules,firestore:indexes` before the app goes live, and wait for the two new `password_requests` indexes to finish building.

</details>

<a id="v2.77.0"></a>
<details>
<summary><strong>v2.77.0</strong> · 2026-12-04 · Forgot Password Public Pages</summary>

**Added**

- A "Forgot password?" link on the sign-in page, and a page where a person asks their school for a link to choose a new password. Both stay hidden until a school turns password requests on, which arrives in the next update.
- The page that opens from the change-password email: the person confirms the account, chooses a new password and goes back to sign in with their school picked.

**Security**

- The request page never says whether an account exists, the one-time code is removed from the address bar at once, and the new public request is limited in size, one per address, and refused while one is already open.

**Deploy notes**

- Run `firebase deploy --only firestore:rules` before the app goes live.
- After the app is live, in the Firebase console set the password-reset email's action URL to `https://<production domain>/password/change`, turn on email enumeration protection, and check the email's wording and sender.

</details>

<a id="v2.76.2"></a>
<details>
<summary><strong>v2.76.2</strong> · 2026-12-04 · Shared Password Rule and School Sign-in Address</summary>

**Changed**

- A sign-in address can now name a school (`/login/<school id>`), so the sign-in form opens with that school already picked.
- Every page where someone chooses a password now uses the same password rule and the same password fields, so the rule can no longer drift apart between them.
- The password fields' hint and error text are easier to read, and the show/hide button is easier to tap.

</details>

<a id="v2.76.1"></a>
<details>
<summary><strong>v2.76.1</strong> · 2026-12-04 · Dependency Security Updates</summary>

**Security**

- Updated dependencies within their version ranges to reduce known security issues.

</details>

<a id="v2.76.0"></a>
<details>
<summary><strong>v2.76.0</strong> · 2026-12-04 · People Pages Tours (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/149">#149</a>)</summary>

**Added**

- The Students, Teachers, Parents and Spectators lists have a **Take a tour** button beside the heading. It walks through the search, the menus, the letter chips, Clear all filters, the count line and a row; admins also see the Signed in menu and the **+**. Teachers get the Students tour.

**Fixed**

- **Skip Tour** on every tour card is easier to read; it was too faint against the card, in light and dark mode.

</details>

<a id="v2.75.0"></a>
<details>
<summary><strong>v2.75.0</strong> · 2026-12-03 · People Pages Gender (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/148">#148</a>)</summary>

**Added**

- Admins can record an optional gender (Male or Female) for teachers, parents and spectators when creating the account, and later for teachers and parents in their edit forms. Leaving it blank shows as "Not recorded". Students' gender stays required, and admin accounts have none.
- The Teachers, Parents and Spectators lists now have the **Gender** filter and a Gender column, as Students already did.
- A teacher's page shows their gender.

**Changed**

- The demo and test data now give staff, parents and spectators a gender too.

**Fixed**

- On tablets, the Parents list's Phone and Address cells no longer sit under the wrong headings.

</details>

<a id="v2.74.0"></a>
<details>
<summary><strong>v2.74.0</strong> · 2026-12-03 · People Pages Filters (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/147">#147</a>)</summary>

**Added**

- The Students, Teachers, Parents and Spectators lists have new filters that work together with the search and the Class or Subject dropdown: a row of first-letter chips (A to Z, and # for anything else) and, for admins, a **Signed in** filter (Signed in, Not signed in yet, Unknown). The Students list also has a **Gender** filter.
- A **Clear all filters** button resets every filter at once. Your choices are kept while you move around the app and are cleared when you sign out.
- On a phone, the letter chips are one row you swipe sideways.

**Changed**

- Teachers who type the address of the Teachers or Parents list are now taken to the dashboard. Those lists were already hidden from them and always empty.

**Fixed**

- The people lists now show their heading on phones, for screen readers too.
- The round "+" button on the people lists is bigger and is announced once by screen readers.
- The pressed subject chip has stronger contrast.

</details>

<a id="v2.73.1"></a>
<details>
<summary><strong>v2.73.1</strong> · 2026-12-02 · Dependency Security Updates</summary>

**Security**

- Updated websocket-driver to 0.8.3, fixing a critical-severity security issue.
- Updated react-router to 7.18.7, fixing a high-severity security issue.
- Updated build and test tools to fix known security issues: cross-spawn 7.1.2, ws 8.23.1.

</details>

<a id="v2.73.0"></a>
<details>
<summary><strong>v2.73.0</strong> · 2026-12-02 · Dialogs in the Top Layer: Exams, Grading, Gradebook, Lesson Notes and PDF Previews</summary>

**Changed**

- More dialogs, all but the create and edit forms, now open above everything with the page behind them paused: the exam's Submit and Import, an assignment's Grade and Convert to Gradebook, the gradebook's Add column and Edit column, the lesson-note view, and the report card, progress report, report builder and attendance gridsheet PDF previews.
- In all of them, Escape closes the dialog, and so does the X where there is one (the exam's Submit has Go back instead), the keyboard stays inside it, and focus goes back to the button that opened it. A dialog can't be closed while it saves, except as below.
- On a phone, a lesson note is a sheet you can swipe down to close.
- While **Download all** runs, a lesson note's X and Escape stop the download instead of closing it.
- If the connection drops while a gradebook column is being added or deleted, the dialog can be closed, and messages say the change isn't confirmed and, later, how it ended. Neither can be started while offline.
- The PDF previews fill the screen under a dark bar with the title, **Download PDF** and the X.

**Fixed**

- The gradebook's tour now shows its card above the Add column dialog, moves on when the dialog opens and when a column is saved, and steps back if the dialog is closed without saving.
- Escape in a menu inside a dialog (the exam import's Download template, the gridsheet preview's Export) closes only the menu.
- The exam import's Download template menu has its width and rounded corners back.
- The Export button's colour is deeper, so its white text is readable (4.5:1).
- Several of these dialogs' labels are now tied to their fields, their errors are announced, and their buttons keep white text readable (4.5:1).

</details>

<a id="v2.72.0"></a>
<details>
<summary><strong>v2.72.0</strong> · 2026-11-30 · Dialogs in the Top Layer: Attendance, Calendar, Houses, Registrations and Accounts</summary>

**Changed**

- More dialogs now open above everything with the page behind them paused: the attendance registers' save, fill and PDF export dialogs, the academic calendar's New Time Block and Edit Session Days, the house delete and Manage Students, a registration and its "Convert to accounts" steps, and the account dialogs (Deactivate, Clear session, Delete).
- In all of them, Escape and the X close the dialog, the keyboard stays inside it, and focus goes back to the button that opened it. A dialog can't be closed while it saves.
- Confirmations that delete something or change an account are announced as alerts, and Cancel or Escape backs out.
- Their buttons, and the session-day and scope toggles, use colours that keep white text readable (4.5:1).

**Fixed**

- A "Leave without saving?" question left open when the session locked or signed out no longer stays over the lock or sign-in screen.
- "Convert to accounts" can no longer be closed halfway through creating an account.
- The register's PDF export fields, and the session-day and scope buttons, now have names and states screen readers can read.

</details>

<a id="v2.71.0"></a>
<details>
<summary><strong>v2.71.0</strong> · 2026-11-29 · Dialogs in the Top Layer</summary>

**Added**

- On a phone, a sheet that rises from the bottom (such as an exam's list of questions) closes with a downward swipe on its handle.
- Dialogs grow in proportion on very wide screens and TVs, and stay within the screen on the narrowest phones.
- The notice shown when JavaScript is turned off now follows the device's light or dark setting.

**Changed**

- Confirmations, the "You're leaving" check and other shared dialogs now open above everything else, and the page behind them can't be clicked or read by a screen reader until they close. Escape closes only the top one.
- Animations and fades now run only when the device allows motion; with "reduce motion" on, they stop everywhere in the app.
- Buttons in the school's colour are darkened just enough to keep their white text readable (4.5:1).

**Fixed**

- Screen readers now announce messages such as errors and the sign-out countdown, and those messages stay visible and clickable while a dialog is open.
- A checked outside link no longer shows an error page when the check can't load (offline, or just after an update); the link opens as usual.

</details>

<a id="v2.70.0"></a>
<details>
<summary><strong>v2.70.0</strong> · 2026-11-29 · Lesson Plans Tours</summary>

- **Added:** a **Take a tour** button on the Lesson Plans list, with steps for each role: teachers, senior teachers, administrators and a short read-only tour for spectators.
- **Added:** a **Take a tour** button in the lesson plan editor, walking through the dates and their warnings, timetable slots, activities, resources, homework and saving.
- **Changed:** the user guide now covers lesson plan files, links, slots, warnings and reflections for administrators, and what spectators can see.
- **Fixed:** finishing or skipping any tour no longer logs an error when the app can't record that it was seen.

</details>

<a id="v2.69.0"></a>
<details>
<summary><strong>v2.69.0</strong> · 2026-11-29 · Lesson Plans Resources</summary>

- **Added:** files on lesson plans (up to 12, 15 MB in all, as for lesson notes), downloaded one at a time or all together.
- **Added:** link a lesson plan to existing lesson notes, assignments, rubrics and exams, and choose the assignment its homework is.
- **Added:** timetable slots on a lesson plan, and warnings in the editor when a date is outside the term or time block, on a holiday or a day it doesn't meet, or when the activities run longer than the lesson.
- **Added:** a reflection on a lesson plan, written by its author from the first lesson date and read by reviewers.
- **Fixed:** a reviewed or ready lesson plan's files can no longer be changed.
- **Deploy notes:** `firebase deploy --only firestore:rules` before this version goes live (a plan's files are written only while it is a draft or returned; plans may keep slot labels).

</details>

<a id="v2.68.0"></a>
<details>
<summary><strong>v2.68.0</strong> · 2026-11-29 · Lesson Plans Review</summary>

- **Added:** reviewing lesson plans. Administrators and senior teachers have a To review tab, and the number of plans waiting shows on the sidebar and on Home. A reviewer marks a plan reviewed, with an optional note, or returns it with a comment the author must see.
- **Added:** a school lesson plan template for administrators: rename the sections of every plan, hide the optional ones, and rename the differentiation groups.
- **Added:** Duplicate on a lesson plan opens a new plan filled from it, without its dates.
- **Added:** an Outdated label on lesson plans whose term has ended, that were written with an older template, or that haven't been updated for a year, and a screen where administrators confirm a term's plans are still current.
- **Deploy notes:** `firebase deploy --only firestore:rules,firestore:indexes` before this version goes live (returning a plan needs a comment; a new `lessonPlans` index on `termId` + `firstLessonDate`).

</details>

<a id="v2.67.0"></a>
<details>
<summary><strong>v2.67.0</strong> · 2026-11-28 · Lesson Plans Core</summary>

- **Added:** Lesson Plans, under Curriculum, for administrators and teachers. Write a plan for a lesson (objectives, key concepts, activities with timings, resources and web links, assessment, differentiation, homework and notes) for a subject, its classes, a term or time block and lesson dates, and see its week. Teachers submit plans for review and can withdraw them before review; administrators mark their own plans ready. The spectator can read plans. A plan prints on its own, in light colours, without the app around it.
- **Added:** unsaved typing in a lesson plan is kept on the tab, so a reload or an offline lock doesn't lose it, and saving waits while offline.
- **Fixed:** the "Choose a subject first" note in class checklists is now dark enough to read easily.
- **Deploy notes:** `firebase deploy --only firestore:rules,firestore:indexes`, before this version goes live (the new lesson plan rules and four indexes on `lessonPlans`).

</details>

<a id="v2.66.4"></a>
<details>
<summary><strong>v2.66.4</strong> · 2026-11-28 · Shared Picker Fields</summary>

- **Changed:** screen readers now read the name of every Term, Subject, Class, Teacher and Student dropdown on the exam, assignment, result and feedback comment forms.
- **Fixed:** editing a result or a feedback comment no longer opens with a blank Subject, Student or Term when those lists load after the form.

</details>

<a id="v2.66.3"></a>
<details>
<summary><strong>v2.66.3</strong> · 2026-11-28 · Shared Search Box</summary>

- **Changed:** every search box (teachers, students, parents, spectators, disciplinary actions, lessons, rubrics and the registration page) now has a name for screen readers, is easier to tap, and has a Clear button. Escape clears it too.

</details>

<a id="v2.66.2"></a>
<details>
<summary><strong>v2.66.2</strong> · 2026-11-28 · Shared Record Files Module</summary>

- **Changed:** lesson-note file handling (adding files, downloading one or all, the zip) now runs on shared code that lesson plans will reuse. Nothing changes for users.
- **Changed:** file bodies of lesson notes are no longer indexed by the database, as rubric files already weren't.
- **Deploy notes:** `firebase deploy --only firestore:indexes`, for the new exemption on `attachment.dataUrl`.

</details>

<a id="v2.66.1"></a>
<details>
<summary><strong>v2.66.1</strong> · 2026-11-28 · Docs refresh and Realtime Database deploy script</summary>

**Added**

- A new command, npm run firebase:deploy:database, deploys the Realtime Database rules on their own.

**Changed**

- The app README now lists every role and current feature, and explains how to deploy the Realtime Database rules.

</details>

<a id="v2.66.0"></a>
<details>
<summary><strong>v2.66.0</strong> · 2026-11-27 · Schedule Page Tour (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/130">#130</a>)</summary>

**Added**

- A tour of the Schedule page: the **Take a tour** button beside the heading walks you through whose week it is, moving between weeks, the timetable and, for those who can, adding lessons and giving access. Each role sees the steps that apply to it, and the tour never starts by itself.

**Fixed**

- The tour cards fit a phone screen. They were 448 px wide and ran off a 375 px screen, which matters now that students and parents have a page tour.

</details>

<a id="v2.65.0"></a>
<details>
<summary><strong>v2.65.0</strong> · 2026-11-27 · Week and Day Schedule (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/129">#129</a>)</summary>

**Added**

- A new Schedule page: one week of a class's or a teacher's timetable on real dates, as a week grid or a day list, with arrows to move between weeks and a Today button. Holidays and breaks show their name, the lesson on now is ringed, today is tinted, and gaps of 15 minutes or more show as free time.
- Admins and spectators can show any class or teacher; senior teachers can too, and open on their own week. Regular teachers see their own week.
- Students see one timetable across all their classes; parents switch between children with chips. Phones get the day view with day chips.
- Staff see a Clash tag on lessons that overlap, and the week's lesson and clash counts. The page address keeps the class or teacher, the week and the view, so a link opens the same timetable.

**Changed**

- The Schedule page has no Term picker: the week decides the term, inside the active school year (or the active time blocks). Choosing a week no longer changes the term on Gradebook and the other pages.
- A senior teacher with schedule access can edit only lessons whose teacher is in their own department, the same teachers the slot form lets them pick.

**Fixed**

- Senior teachers with schedule access can pick their own department's teachers when adding or editing a timetable slot (the list was empty), and can edit their department's lessons on the Schedule page.

**Removed**

- The old list of weekdays on the Schedule page, and its separate phone layout.

**Deploy notes**

- Deploy the Firestore rules **before** this build ships: `npm run firebase:deploy:rules` from `sms-system/` (`firebase deploy --only firestore:rules`). The new clause lets a senior teacher read the profiles of their own department's teachers; without it, senior teachers still get an empty teacher list and no Edit buttons.

</details>

<a id="v2.64.1"></a>
<details>
<summary><strong>v2.64.1</strong> · 2026-11-27 · Schedule Week Logic and Timetable Cache Refresh (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/128">#128</a>)</summary>

**Changed**

- Groundwork for the new Schedule page: how a week is laid out (days, lesson rows, free time, clashes, holidays and term breaks, in both calendar modes), who may look at which class or teacher, and the reads it makes. Nothing on the page changes yet.
- After someone adds, changes or deletes a timetable slot, their own screens show the change at once. Other people's devices still pick it up within ten minutes.

</details>

<a id="v2.64.0"></a>
<details>
<summary><strong>v2.64.0</strong> · 2026-11-26 · Public Landing Page, Off Until Launch (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/127">#127</a>)</summary>

**Added**

- A public landing page for the system, ready behind a switch and **off for everyone** until launch. When switched on, the home address shows a page that introduces the system to schools, with a link to the demo school and to sign in. It works with a keyboard and screen readers, without JavaScript, with reduced motion, in light and dark, on phones (swipe through the features), tablets and very large screens, in Chrome, Edge, Firefox and Safari.
- Scroll effects on the landing page: the opening picture shrinks into a card, the three set-up steps stack on top of each other, the privacy cards slide in one after another, and the closing card grows into view. All of them stay still for visitors who ask their device for reduced motion.

**Changed**

- Every app page is now served from a second copy of the app's page (app.html) so the home address can become the landing page later. Nothing changes for users while the landing page is off.

**Deploy notes**

- No Firebase deploy. Leave `VITE_LANDING_ENABLED` unset in production; set it to `true` on a preview to try the landing page (needs a redeploy). The service worker now answers app pages with `app.html`; devices update to it the usual way.

</details>

<a id="v2.63.0"></a>
<details>
<summary><strong>v2.63.0</strong> · 2026-11-26 · You're Leaving Check for Outside Links (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/126">#126</a>)</summary>

**Added**

- Opening a link that a teacher added to a lesson note now first shows a **You're leaving** check, with the full address and a note that teachers add these links and the app doesn't check them. **Continue to site** opens it in a new tab; **Go back** stays. The changelog link in Settings asks the same way.

**Fixed**

- The changelog link in Settings now opens with the same new-tab protection as every other outside link.
- The email link on the institution profile now handles addresses with unusual characters.

</details>

<a id="v2.62.0"></a>
<details>
<summary><strong>v2.62.0</strong> · 2026-11-26 · Lock Button for Offline Staff (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/125">#125</a>)</summary>

**Added**

- Teachers, senior teachers and institution admins can now lock the screen on purpose before stepping away from a shared computer while offline: a **Lock** button appears in the top bar while the device is offline. The account password unlocks it, as with the lock after 5 idle minutes, and the lock screen says why it locked.

**Changed**

- For staff who work offline, the 10-second warning before an idle timeout now says "The screen will lock" when the device is offline, instead of "You'll be signed out".

**Fixed**

- In a tab that was opened while offline, the register Save buttons and the Grade dialog could keep saying the device was offline after the internet came back.

</details>

<a id="v2.61.0"></a>
<details>
<summary><strong>v2.61.0</strong> · 2026-11-26 · Offline App Loading and Safe Updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/124">#124</a>)</summary>

**Added**

- The app now keeps its own code on each device, never school data, so teachers, senior teachers and institution admins who are signed in can reload the page and open the attendance registers with no internet. The sign-in page also opens offline, though signing in still needs the connection.
- Other pages opened offline now say they need the internet, instead of showing an error.
- A new version of the app switches in by itself at a safe moment: when changing page online, with no register being marked and nothing waiting to send. Until then a small "Update ready" notice offers to update now.

**Deploy notes**

- Nothing to deploy. If the service worker ever needs to be removed from every device, add the Vercel environment variable `SERVICE_WORKER=remove` for Production and redeploy; delete it and redeploy to restore it. The steps are in the offline attendance spec (slice E).

</details>

<a id="v2.60.0"></a>
<details>
<summary><strong>v2.60.0</strong> · 2026-11-26 · Scoring with Rubrics (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/123">#123</a>)</summary>

- **Added:** teachers can grade with an assignment's rubric: pick a level for each criterion in the Grade dialog, and the score fills in from the total (scaled to the column in a gradebook assignment). The score can still be changed, and using the rubric is optional.
- **Added:** students and parents see the rubric score and the level awarded for each criterion in the assignment's Rubric section, once the work is graded.
- **Changed:** Save Grade waits while you're offline, and keeps your picks in the dialog.
- **Fixed:** clearing the feedback when re-grading now removes it, instead of keeping the old text.
- **Deploy notes:** `firebase deploy --only firestore:rules`, so graders can save rubric scores with a grade.

</details>

<a id="v2.59.0"></a>
<details>
<summary><strong>v2.59.0</strong> · 2026-11-25 · Rubrics Kept with Graded Work</summary>

- **Added:** the first time a submission is graded, the assignment keeps a copy of its rubric's criteria. Later edits to the shared rubric, or deleting it, no longer change how graded work was marked, and the page says when grading started.
- **Fixed:** editing an assignment no longer drops its rubric: while the rubric list loads, or after the rubric was deleted, the picker keeps it and says so. Once grading has started, the rubric can't be changed.
- **Fixed:** the assignment and exam edit forms show their Term, Subject and Class when they open, instead of blank fields that cleared when touched.
- **Changed:** deleting, editing or replacing a shared rubric now says that graded assignments keep the grid they were graded with.
- **Deploy notes:** `firebase deploy --only firestore:rules`, for the frozen grid's own document under each assignment.

</details>

<a id="v2.58.0"></a>
<details>
<summary><strong>v2.58.0</strong> · 2026-11-25 · Offline Idle Lock (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/121">#121</a>)</summary>

**Added**

- Teachers, senior teachers and institution admins who step away while offline now find the screen locked instead of being signed out. The page is hidden, and the account password unlocks it without the internet, so unsaved register work carries on where it was.
- A tab left locked for 30 minutes after the internet returns signs out, so the account can be used on another device. Unsent register saves are kept.
- Five wrong passwords on the lock screen sign out; unsent register saves are kept and sent at the next sign-in. The lock screen can also sign out on purpose, after a warning.
- Online, and for students, parents and other roles, the idle sign-out works as before.

</details>

<a id="v2.57.2"></a>
<details>
<summary><strong>v2.57.2</strong> · 2026-11-24 · Remove Unused Lesson Note Indexes</summary>

**Changed**

- Removed four database indexes that lesson notes no longer use. Lesson notes are listed by when they were created, which has its own indexes, so nothing changes for users, and the database does a little less work on every save.

**Deploy notes**

- After merging, from `sms-system/` on `main`: run `npm ci` first, so the project's own Firebase CLI version is used. List what's deployed with `npx firebase firestore:indexes` and compare both the composite indexes and the field overrides with `firestore.indexes.json`: the only difference should be the four lesson-note `updatedAt` indexes. Then run `npm run firebase:deploy:indexes -- --force`, which deletes them. `--force` deletes every deployed index and field override missing from the file, so don't run it if anything else is missing.

</details>

<a id="v2.57.1"></a>
<details>
<summary><strong>v2.57.1</strong> · 2026-11-23 · Dependency Security Updates</summary>

**Security**

- Updated zod to 4.6.7, fixing a high-severity security issue.
- Updated build and test tools to fix known security issues: body-parser 2.4.0/1.20.9, vite 8.3.8, @hono/node-server 2.1.11, @vitest/mocker 4.1.12, fast-uri 3.1.9, hono 4.13.21, fast-xml-parser 5.12.1.

</details>

<a id="v2.57.0"></a>
<details>
<summary><strong>v2.57.0</strong> · 2026-11-21 · Offline Unsent-Work Tray and Expiry (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/117">#117</a>)</summary>

**Added**

- Staff see "N unsent" in the header while register saves wait on the device. It opens a list of every unsent register, with choices to send now, settle a clash, discard (with a second click to confirm) or export.
- Logout warns first when registers haven't been sent, with the choice to send now, export them or sign out anyway. The work stays on the device for the next sign-in.
- After signing in, a notice says when saves from an earlier session are being sent.
- Saves not sent within 7 days stop sending on their own and ask what to do: send anyway, export to a spreadsheet file, or discard. Nothing is deleted without a click.

**Fixed**

- The "can't reach the server" banner now sits at the bottom of the screen, behind any open dialog, so it no longer covers the Logout button or a dialog's buttons. The page keeps room for it, so nothing at the end of a page is hidden.

**Deploy notes**

- None: no Firestore rules, indexes, scripts or environment variables change. The `offlineOutbox` switch stays off for schools until the pilot, which can start once this release is live.

</details>

<a id="v2.56.0"></a>
<details>
<summary><strong>v2.56.0</strong> · 2026-11-20 · Offline Register Outbox (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/116">#116</a>)</summary>

**Added**

- Register saves can now be kept on the device and sent when the connection allows. The Save button says "saved on this device", then "Sending…", then ✓. Nothing typed is lost if the connection drops while saving.
- If someone else changed the same students on another device in the meantime, the register asks which mark to keep for each, instead of overwriting.
- This is off until switched on for a school.

**Deploy notes**

- Deploy the Firestore rules (`firebase deploy --only firestore:rules`) before the release: a regular teacher may now read a subject register that doesn't exist yet, by its fixed id.
- The outbox stays off until a super admin sets `offlineOutbox: true` (a boolean) on an institution document in the Firebase console. It takes effect at each person's next sign-in or reload.

</details>

<a id="v2.55.0"></a>
<details>
<summary><strong>v2.55.0</strong> · 2026-11-19 · Offline Attendance Registers and Today's Prefetch (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/115">#115</a>)</summary>

**Added**

- In a tab that's already open, the General and Subject Attendance registers keep working without the internet, from a copy saved on the device the last time they were opened online. A notice says when the copy was saved. Loading the app itself offline comes later.
- After an online sign-in, teachers' registers for today are fetched in the background, once a day on each device: a senior teacher's homeroom, and each class a regular teacher has a subject session with today. In an open tab, they open even if the connection drops before the teacher gets to them.

**Changed**

- A register saved while offline now shows "Waiting for connection" instead of spinning, and says the marks are kept on the device until the connection returns.

</details>

<a id="v2.54.0"></a>
<details>
<summary><strong>v2.54.0</strong> · 2026-11-19 · Offline-Safe Start and Encrypted Attendance Drafts (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/114">#114</a>)</summary>

**Changed**
- Reloading the page while offline no longer signs staff out. The app carries on from a copy of their profile saved earlier in that tab, and checks with the server again when the connection returns.
- If there's no saved copy yet, a "Can't reach the server" screen waits for the connection instead of signing out.

**Security**
- Unsaved attendance drafts, including excuse reasons, are now encrypted on the device rather than kept in plain browser storage. Existing drafts move across automatically.
- Each staff member gets a random encryption key, readable only by them, and the device's copy is removed at sign-out.

**Deploy notes**
- Deploy the Firestore rules first: `firebase deploy --only firestore:rules`. They add the owner-only key document (`users/{uid}/deviceKeys/outbox`). If the app goes out first, it behaves as before until the rules are live.

</details>

<a id="v2.53.0"></a>
<details>
<summary><strong>v2.53.0</strong> · 2026-11-18 · Bug Sweep: Filters, Exams and Forms</summary>

- **Added:** Assignments and both Exams lists get a Subject dropdown and subject chips, and Lesson Notes gets a Newest first / A–Z sort. On Create Account and Edit Student, Additional classes is now a search box instead of a long list of checkboxes, and the Spectators page shows whether each spectator has signed in yet.
- **Changed:** Lesson Notes lists notes by when they were created, so editing a note no longer moves it to the top. Student Details shows the additional classes in their own card, and a student's or parent's Rubric section on an assignment starts folded.
- **Changed:** the register Fill button can now overwrite the students marked differently in a column, and never changes those who already have that mark. The Gradebook's Class list shows only the classes of the selected term.
- **Fixed:** on the exam screen, the flag button reads "Flag" on phones, the timer stays in view on wide screens and older browsers, "Not saved to the server yet" is gone, a failed save says so plainly, and "Time's up!" is a real heading.
- **Fixed:** the Student, Subject and Class options in the Result and feedback comment forms are alphabetical, and the Exams lists fit narrow screens.
- **Deploy notes:** run `firebase deploy --only firestore:indexes` and wait for the four new `lessonNotes` `createdAt` indexes to finish building **before** this build goes live, or the Lesson Notes page will not load. No rules change. The four older `lessonNotes` `updatedAt` indexes stay for now and can be removed in a later change.

</details>

<a id="v2.52.0"></a>
<details>
<summary><strong>v2.52.0</strong> · 2026-11-17 · Upcoming Exam Card on the Student Home Page</summary>

- **Added:** the student Home page now opens with an orange "Upcoming exam" card when one of the student's classes has an exam in the next seven days. It sits above Next class.
- **Added:** the card shows the soonest exam's day, time and type, and lists up to three more. A button opens the Exams page, and it reads "Take it now" while an online exam is open.
- **Changed:** students with no exam that week see Home as before. The card reuses the Exams page's cached exam list, so it costs no extra reads after the Exams page has loaded.

</details>

<a id="v2.51.1"></a>
<details>
<summary><strong>v2.51.1</strong> · 2026-11-16 · Simpler Exam, Assignment and Rubric Forms</summary>

- **Changed:** the forms for exams, assignments and rubrics, and the add, edit and delete dialog, were reorganised behind the scenes so they are easier to maintain. Nothing changes in how they look or work.

</details>

<a id="v2.51.0"></a>
<details>
<summary><strong>v2.51.0</strong> · 2026-11-16 · Deleting Assignments with Their Submissions (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/110">#110</a>)</summary>

- **Changed:** deleting an assignment now also deletes every student's submission for it, with each attempt and file. The dialog says how many, and grades already given stay in Results, the gradebook and report cards.
- **Added:** a report for the owner that finds submissions left behind by assignments deleted before this change, and removes them only when asked.
- **Added:** editing a rubric's criteria now warns that the change affects every assignment using it, including any already graded.
- **Changed:** the rubric tour and the user guide now explain what is kept when a file is read into a grid, and that students can technically read any rubric file.
- **Deploy notes:** `firebase deploy --only firestore:rules` (already done on 2026-11-16). Optionally run `node scripts/prune-orphan-submissions.mjs --key=<path>` as a dry run, then with `--live`.

</details>

<a id="v2.50.2"></a>
<details>
<summary><strong>v2.50.2</strong> · 2026-11-16 · Rubric File Report (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/109">#109</a>)</summary>

- **Added:** a read-only report for the owner of each school's rubric files: how many there are, their total and largest size, how close the school is to the 200-file limit, and how many are PDF, Excel, Word, Markdown or CSV. It counts first and only reads the rubrics when asked, and never downloads the files.

</details>

<a id="v2.50.1"></a>
<details>
<summary><strong>v2.50.1</strong> · 2026-11-15 · Shared Rubric List and Shorter Level Rows (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/108">#108</a>)</summary>

- **Changed:** the Rubrics page and the rubric list on the assignment form now share one live list, so opening one after the other, or coming back within five minutes, doesn't load the rubrics again.
- **Changed:** when you edit a rubric or review one read from a file, each level's label, points and description now sit on one row on larger screens, so the grid is shorter. On phones they still stack.

</details>

<a id="v2.50.0"></a>
<details>
<summary><strong>v2.50.0</strong> · 2026-11-15 · Reading Rubrics from Text PDFs (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/107">#107</a>)</summary>

**Added**
- Rubrics can be read from PDFs that have real text, one table per page, in any of the layouts the app reads. A scanned PDF has no text to read, so it is still saved as a file.

**Changed**
- A rating scale with one entry that gives no points, such as "U. Unsatisfactory", is now read without that entry, with a warning at review, rather than not read at all.

</details>

<a id="v2.49.0"></a>
<details>
<summary><strong>v2.49.0</strong> · 2026-11-15 · Shared Scales, Mark Ranges and Allotted Marks in Rubric Files</summary>

**Added**
- Rubric files in three more layouts can be read into a grid: a rating scale beside the criteria, such as "5. Excellent"; levels beside mark ranges, such as "8-10 marks", worth the top of each range; and a list of criteria with their allotted marks and no levels.
- The review warns when mark ranges overlap or leave gaps, or a Total row doesn't match the criteria.

**Changed**
- A column of one student's marks, and form fields such as "Name: …", are never read into a rubric or offered as its title.
- A table whose level cells are all numbers, such as a mark sheet, is no longer read as a rubric.

</details>

<a id="v2.48.0"></a>
<details>
<summary><strong>v2.48.0</strong> · 2026-11-06 · Grid-Only Rubric Files and Several Rubrics per File (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/106">#106</a>)</summary>

**Added**
- A rubric file can hold several rubrics. The app lists each one it finds, and the teacher ticks the ones to keep and chooses each title: the heading in the file, the file's name, or their own.
- A criterion can have no levels. It is then marked out of its maximum points only.
- A teacher can delete a rubric they uploaded, even when only its grid was kept.

**Changed**
- When the app reads a grid from an uploaded file, only the reviewed grid is saved, and the file itself is no longer stored. A file it can't read is still stored as before.
- A table where no level has points, such as a mark sheet, is no longer read as a rubric.
- Replacing a rubric's file with one the app can read replaces its grid and removes the stored file.

**Deploy notes**
- The Firestore rules for this change were deployed on 2026-11-06, before merging (`firebase deploy --only firestore:rules`). No indexes, scripts or environment variables.

</details>

<a id="v2.47.0"></a>
<details>
<summary><strong>v2.47.0</strong> · 2026-11-06 · Rubrics List Filter, Page Tour and Student Help (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/105">#105</a>)</summary>

**Added**
- The Rubrics page has a search box for titles and descriptions, and a filter by type: grid, grid with a file, or file only.
- A Take a tour button on the Rubrics page walks through uploading, templates, reviewing a grid and the row actions. A read-only account sees only the parts about viewing.
- Students and parents see a short note on an assignment's rubric explaining how to move through it and keep a copy.

</details>

<a id="v2.46.0"></a>
<details>
<summary><strong>v2.46.0</strong> · 2026-11-05 · Reading Rubric Files into a Grid, and Rubric Templates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/104">#104</a>)</summary>

**Added**
- When a rubric file is uploaded as an Excel, CSV, Word or Markdown file in the template's layout, the app reads its criteria into a grid. The teacher checks and corrects the grid before saving, or saves the file alone. Files in other layouts, and PDFs, are still saved as files only.
- A Download Template button on the Rubrics page gives a rubric template in Excel, CSV, Word or Markdown, with help on how to fill it in.
- Replacing or attaching a rubric file can also replace the rubric's grid, after a review. Otherwise the grid stays as it is.

</details>

<a id="v2.45.1"></a>
<details>
<summary><strong>v2.45.1</strong> · 2026-11-05 · Confirmation Before Saving a Rubric File (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/103">#103</a>)</summary>

**Security**
- Before a rubric file is saved, the person must tick a box saying it holds no student names, marks or answer keys, because students and parents can download the whole file.
- An Excel file with more than one sheet, or a hidden one, now lists its sheets before it is saved, since everyone who downloads it gets them all.

**Deploy notes**
- No Firebase rules or indexes to deploy, no scripts to run and no new environment variables.
- Files uploaded before this version were not checked.

</details>

<a id="v2.45.0"></a>
<details>
<summary><strong>v2.45.0</strong> · 2026-11-04 · Rubric File Uploads, Downloads and a Criteria Carousel (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/102">#102</a>)</summary>

**Added**
- Administrators and teachers can upload a rubric as an Excel, CSV, Word, PDF or Markdown file of up to 500 KB. Old file types, files with macros and CSV files with formulas are refused, and an Excel file with formulas gets a warning.
- Rubrics can be downloaded as the original file, or as PDF, Excel, Word or Markdown. Students and parents download from the assignment page. Read-only accounts can view a rubric but not download it.

**Changed**
- A rubric now shows one criterion at a time, in its view window and on the assignment page, with arrows, a list of criteria, arrow keys and swipe on phones and tablets.
- Only the person who uploaded a rubric's file, or an administrator, can replace or remove it. A teacher can delete a rubric they created if it holds their own file.

**Fixed**
- The Rubrics page no longer appears for platform administrators, where it never finished loading.

**Security**
- The database rules now limit a rubric's size, stop anyone changing who created it, and refuse a rubric's stored file to read-only accounts.

**Deploy notes**
- Already deployed on 2026-11-04, before this merge: `firebase deploy --only firestore:rules` and `firebase deploy --only firestore:indexes`. Deploy them again only if `firestore.rules` or `firestore.indexes.json` change before merging.
- No scripts to run and no new environment variables.

</details>

<a id="v2.44.0"></a>
<details>
<summary><strong>v2.44.0</strong> · 2026-11-04 · Fixed Attendance Register Documents, Per-Student Saving, and Duplicate and Migration Scripts (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/101">#101</a>)</summary>

**Added**
- A read-only report of duplicate attendance registers, gradebook results and feedback comments, for administrators.
- A script that moves existing attendance registers to their new fixed ids, one institution at a time.

**Changed**
- Each attendance register now has one fixed document, so saving the same register twice can no longer create a second copy. Spreadsheet imports follow the same rule.
- A register save now changes only the students it touched, so marks another teacher saved in the meantime stay. If two people change the same student, the last save still wins.

**Fixed**
- Removing a school day from a time block is now refused when a subject register falls on that day, as it already was for general registers.

**Deploy notes**
- No Firebase rules or indexes to deploy. Existing registers keep working at their old ids until they are moved.
- After deploying, outside school hours, run `node scripts/migrate-register-ids.mjs --key=<path> --institution=<id>` to preview, then add `--live`. Seeded registers already have fixed ids.
- A day or so later, run `node scripts/find-duplicate-records.mjs --key=<path> --institution=<id> --read` to catch registers created by tabs still on the old build.

</details>

<a id="v2.43.4"></a>
<details>
<summary><strong>v2.43.4</strong> · 2026-11-04 · Subject Register and Gradebook Comment Dates Stay Correct, and Rule Tests for Offline Saving (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/100">#100</a>)</summary>

**Fixed**
- Editing a subject attendance register no longer deletes the date it was first created.
- Saving comments in the gradebook no longer changes the date they were first written. The Feedback list keeps the original date, and Grade Entry Tracking no longer counts a comment in a later period just because it was edited.

**Deploy notes**
- Nothing to deploy. Past data isn't repaired: registers already edited stay without a created date, and comments keep the date of their last gradebook save.

</details>

<a id="v2.43.3"></a>
<details>
<summary><strong>v2.43.3</strong> · 2026-11-04 · New Accounts Appear in Lists Without a Reload (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/99">#99</a>)</summary>

**Fixed**
- New students, teachers and parents now appear in their lists straight away, without reloading the page. This covers accounts created by form, by converting a registration, or by student import.
- A class's student list also picks up new students straight away.

**Deploy notes**
- Nothing to deploy.

</details>

<a id="v2.43.2"></a>
<details>
<summary><strong>v2.43.2</strong> · 2026-11-04 · Unused Code Removal, Finished Script Deletion, Shared Script Helper and Backlog (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/98">#98</a>)</summary>

**Changed**
- Unused code was removed from the app. Nothing changes for users.

**Removed**
- Eight finished one-time admin scripts and two npm commands are gone: `npm run migrate` and `npm run backfill:department-ids`.

**Deploy notes**
- Nothing to deploy. The removed scripts remain in git history: `backfill-assignment-fields`, `migrate-lesson-note-files`, `backfill-department-ids`, `backfill-nanp-phone-format`, `backfill-registration-directory`, `migrate-to-institutions`, `backfill-student-class-ids` and `backfill-has-photo`.

</details>

<a id="v2.43.1"></a>
<details>
<summary><strong>v2.43.1</strong> · 2026-11-04 · Code Quality Checks with Fallow and Formatting Commands with Prettier (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/97">#97</a>)</summary>

**Added**
- Developers and coding agents now have a code-quality check that reports new dead code, duplication and complexity on their changes. It only reports and never blocks a merge.
- There are new commands to apply the same code formatting that the editor applies on save.

**Deploy notes**
- Nothing to deploy. The new `.github/workflows/fallow.yml` runs on pull requests that change `sms-system/`.

</details>

<a id="v2.43.0"></a>
<details>
<summary><strong>v2.43.0</strong> · 2026-11-03 · Parents read only their children's classes' lesson-note files (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/96">#96</a>)</summary>

**Security**
- A parent can now open only the lesson-note files of their children's classes, including any additional classes. Before, a parent who wrote their own query could read any class's files.

**Added**
- Each parent's account now keeps a list of their children's classes, which updates when a link or a child's classes change. Owners have a new script that fills in and repairs these lists.

**Changed**
- A parent refused a file is told it is for a class their child isn't in and to contact the school.

**Deploy notes**
- Do not deploy the rules until the script has run: a parent with no list is refused every file.
- After the merge and the Vercel deploy, run `node scripts/sync-parent-linked-classes.mjs --key=<path>`, then again with `--live`, then once more to confirm nothing is left to change.
- Then run `firebase deploy --only firestore:rules` and `npx playwright test e2e/09-lesson-notes.spec.ts`.

</details>

<a id="v2.42.1"></a>
<details>
<summary><strong>v2.42.1</strong> · 2026-11-03 · Students read only their own classes' lesson-note files (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/95">#95</a>)</summary>

**Security**
- A student can now open only the lesson-note files of their own classes, including any additional classes. Before, a student who wrote their own query could read another class's files.

**Changed**
- A student refused a file is told it is for another class and to ask their teacher. Download all skips that file and carries on.

**Deploy notes**
- `firebase deploy --only firestore:rules` was run on 2026-11-03, before the merge. Run it again only if the rules were rolled back.

</details>

<a id="v2.42.0"></a>
<details>
<summary><strong>v2.42.0</strong> · 2026-11-03 · Download all, monthly download limits and kill switches (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/94">#94</a>)</summary>

**Added**
- On a computer, a lesson note with two or more files has Download all, which saves one zip. It shows progress and can be stopped, with a choice to keep what was fetched.
- Files already downloaded are kept on the device until sign-out, so downloading them again uses none of the monthly allowance. A note can't be fetched in full twice: the button offers only what is missing, then Save again from this device.
- Download all stops at monthly limits, and large-file downloads stop at a higher limit, so the free allowance is not used up.
- Owners can pause large-file downloads or new large uploads for everyone with a script.

**Fixed**
- A large download with no connection now fails with a message instead of waiting for good.

**Deploy notes**
- Run `firebase deploy --only database --project school-sms-v1` before the merge. It was run on 2026-11-03.
- Set `VITE_SEQUENTIAL_DOWNLOADS=true` for Vercel Preview only. Download all stays off on phones and tablets in production until it has been tested on real devices; then set the variable for Production and redeploy.
- New script: `scripts/set-large-files-paused.mjs`, a dry run unless `--apply` is given.

</details>

<a id="v2.41.0"></a>
<details>
<summary><strong>v2.41.0</strong> · 2026-11-03 · Lesson notes with up to 12 files (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/93">#93</a>)</summary>

**Added**
- A lesson note can have up to 12 files instead of 5. The 15 MB total and the 5 MB limit per file stay the same.
- The lesson note form shows how much of the 15 MB is used, and progress while large files upload.
- The form warns when a school has used 80% of its large-file storage.

**Changed**
- Choosing more files than fit now adds what fits and names the rest.
- A note that would overfill the school's large-file storage is refused before anything uploads.

**Fixed**
- Removing several large files at once could leave some behind, using up storage until the clean-up script ran.
- The overall large-file limit could allow more than the free Realtime Database holds. It is now 700 MB, about 933 MB once stored.

**Deploy notes**
- Check the counters first with `node scripts/sweep-orphan-blobs.mjs --key=<path> --project=<id>`, and stop if the total is above 700,000,000.
- Run `npm run firebase:deploy:rules` and `firebase deploy --only database --project school-sms-v1` before the merge. Both were run on 2026-11-03. Do not put the file limit in the rules back to 5 once a note has more files.

</details>

<a id="v2.40.0"></a>
<details>
<summary><strong>v2.40.0</strong> · 2026-11-01 · Public page footer (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/91">#91</a>)</summary>

**Added**
- The sign-in and registration pages have a footer with the copyright, the app version, a "Try the demo" link to the public demo and a "Designed by GENR8-3D" credit.

**Changed**
- The version on the sign-in screens moved into this footer, which stays at the bottom of the screen and no longer covers the sign-in card on short screens.

**Deploy notes**
- None: no Firebase deploy, script or environment variable.

</details>

<a id="v2.39.0"></a>
<details>
<summary><strong>v2.39.0</strong> · 2026-11-01 · Version tracking and changelog (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/90">#90</a>)</summary>

**Added**
- The app shows its version at the bottom of the sidebar and on the sign-in screens, and Settings has an About panel with the version, build and environment.
- Error screens and console error reports name the version, so a screenshot or a copied log says which build it came from.
- This changelog, a version policy (`sms-system/docs/VERSIONING.md`), `npm run version:bump`, `version:check` and `version:extract`, and a test that keeps `package.json`, `package-lock.json` and this file in step.
- Every merge to `main` is tagged `vX.Y.Z` and gets a GitHub Release by a workflow; a pull-request check says when shipped code changed without a new version, and when a title does not start with `SMS-<number> | `.
- Earlier versions are recorded back to v0.0.1, with a script that creates their git tags.

**Deploy notes**
- None: no Firebase deploy, script or environment variable. The retroactive tags were created and pushed on 2026-11-01.

</details>

<a id="v2.38.0"></a>
<details>
<summary><strong>v2.38.0</strong> · 2026-10-30 · Institution delete and QA setup scripts (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/89">#89</a>)</summary>

**Added**
- A guarded script that deletes one institution and all of its data (Firestore, sign-in accounts and Realtime Database files), dry run by default, resumable under the daily quota.
- A script that sets up the QA institution the end-to-end tests run against.

**Changed**
- The end-to-end tests read the QA institution, names and addresses from `.env.qa` instead of having them written into the specs, and moved to a new QA institution.

**Fixed**
- The orphaned-file sweep corrects the usage counters and exits when it finishes.

</details>

<a id="v2.37.0"></a>
<details>
<summary><strong>v2.37.0</strong> · 2026-10-27 · Question pictures, exam activity log, supervision presets and phone layout (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/88">#88</a>)</summary>

**Added**
- Exam questions can have a picture, added in the builder or imported from Word, PDF, Markdown and Google Forms printouts.
- The teacher sees when a student left the exam page during an attempt.
- A teacher chooses how an exam is supervised: unsupervised exams ask for fullscreen, mark the paper and can turn off copying; any exam can be set to be answered in order only.
- On a phone, the exam shows one question at a time with swiping, a Questions sheet, and the timer always in view; the builder and results pages are laid out for phones too.
- The exam builder asks before leaving with unsaved changes.

**Changed**
- Exam dates and times read like "3:00 PM on April 14, 2026", in Jamaica time.
- Submit waits until every question is answered and says when time is up.

**Deploy notes**
- Deploy `firestore.rules` and `firestore.indexes.json`.

</details>

<a id="v2.36.0"></a>
<details>
<summary><strong>v2.36.0</strong> · 2026-10-22 · Online multiple-choice exams and lesson notes for several classes (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/87">#87</a>)</summary>

**Added**
- Online multiple-choice exams: teachers build them by hand or import them from a spreadsheet, Word or PDF file and preview them as a student; students sit them against the server clock; staff grade, release and finalize them, add extra time, and the scores reach the report cards.
- Students and parents see their exams and results.
- A lesson note can be for several classes and several subjects.

**Deploy notes**
- Deploy `firestore.rules` and `firestore.indexes.json`. The rules now have emulator tests (`npm run test:rules`).

</details>

<a id="v2.35.0"></a>
<details>
<summary><strong>v2.35.0</strong> · 2026-10-20 · Additional classes, stored head-counts, faster loading and error reporting (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/86">#86</a>)</summary>

**Added**
- A student can belong to additional classes, with all subjects or chosen subjects in each, and sees the timetable, lesson notes and assignments of every class they are in.
- Class and house lists show each one's Male/Female head-count.
- A failed load now says why in a plain-language message instead of leaving the page empty or loading forever, and a broken dashboard card is contained to its own box.
- Scripts to rename an institution and to check the sign-in email template.

**Changed**
- Pages load on demand, so the first download is much smaller; a tab left open across a deploy reloads itself.
- A failed sign-in says why instead of always "Incorrect password".

**Security**
- The site sends security headers, with a report-only Content Security Policy.

**Fixed**
- Several lists and dialogs read data without filtering on the institution, which the rules refused.

**Deploy notes**
- Deploy `firestore.rules` and `firestore.indexes.json`. Run `backfill-student-class-ids.mjs`, then `recount-class-populations.mjs`; run `backfill-has-photo.mjs` and `rotate-spectator-default-passwords.mjs` after the deploy.

</details>

<a id="v2.34.0"></a>
<details>
<summary><strong>v2.34.0</strong> · 2026-10-15 · Demo institution seed, Feedback page fixes and fewer reads (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/85">#85</a>)</summary>

**Added**
- Scripts that seed a demo primary school (with rubrics, results, discipline and report cards), reset the QA admin's password and clear the demo spectator's activity log.

**Fixed**
- The Feedback page no longer crashes or shows "Invalid Date", and a page that fails to render shows a message inside the dashboard instead of a blank app.
- The Feedback list and Grade-Entry Tracking read fewer documents.

</details>

<a id="v2.33.0"></a>
<details>
<summary><strong>v2.33.0</strong> · 2026-10-13 · List filters, natural ordering and result counts (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/84">#84</a>)</summary>

**Added**
- The people and setup lists have dropdown filters, sort names with numbers in natural order, and show how many rows match.

**Changed**
- The profile page's columns line up and Activity uses the full width.

**Fixed**
- Every house shows while class data is still loading.

</details>

<a id="v2.32.0"></a>
<details>
<summary><strong>v2.32.0</strong> · 2026-10-13 · Sign-in link status, audited sign-in emails and offline banner (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/83">#83</a>)</summary>

**Added**
- Admins see whether each account's sign-in link was sent and used; sending one is recorded in the audit log.
- A banner says when the app is offline.

**Removed**
- Dashboard cards that showed placeholder data.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.31.0"></a>
<details>
<summary><strong>v2.31.0</strong> · 2026-10-13 · Optional assistant teacher on subjects (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/82">#82</a>)</summary>

**Added**
- A subject can have an assistant teacher besides its lead teacher; gradebooks name the lead teacher.

**Fixed**
- Deleting a user re-reads the subjects first, so a subject is not left pointing at a deleted teacher.

</details>

<a id="v2.30.0"></a>
<details>
<summary><strong>v2.30.0</strong> · 2026-10-10 · Class population and house class columns (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/81">#81</a>)</summary>

**Added**
- The Classes list shows each class's population and the Houses list shows each house's classes, without reading every user.

**Fixed**
- House counts stay current, and detail pages match their lists.

</details>

<a id="v2.29.0"></a>
<details>
<summary><strong>v2.29.0</strong> · 2026-10-10 · In-memory Firestore cache and counted dashboards (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/80">#80</a>)</summary>

**Changed**
- Dashboard user counts use aggregation queries instead of listening to every user document.

**Security**
- Firestore data is no longer kept in the browser after sign-out.

</details>

<a id="v2.28.0"></a>
<details>
<summary><strong>v2.28.0</strong> · 2026-10-10 · Schedule without a term picker for students and parents (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/79">#79</a>)</summary>

**Changed**
- Students and parents see the current timetable without choosing a term, served from the shared timetable cache.

</details>

<a id="v2.27.1"></a>
<details>
<summary><strong>v2.27.1</strong> · 2026-10-09 · Missing profile photo fix</summary>

**Fixed**
- Deleting a teacher who has no photo works, and the Students and Teachers lists no longer log permission errors for rows without a photo.

</details>

<a id="v2.27.0"></a>
<details>
<summary><strong>v2.27.0</strong> · 2026-10-09 · Admins can delete student and teacher accounts (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/78">#78</a>)</summary>

**Added**
- Institution admins can delete a student or teacher account and the records that belong to it.
- A script that removes sign-in accounts left without a user record.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.26.0"></a>
<details>
<summary><strong>v2.26.0</strong> · 2026-10-09 · Stale subject enrollments and admins as teachers (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/77">#77</a>)</summary>

**Added**
- An institution admin can also be a subject's teacher.
- Scripts to remove stale subject enrollments and to fix an account's sign-in address.

**Fixed**
- Students moved out of a class are removed from its subjects.

</details>

<a id="v2.25.0"></a>
<details>
<summary><strong>v2.25.0</strong> · 2026-10-09 · Several files per lesson note and optional links (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/76">#76</a>)</summary>

**Added**
- A lesson note can have up to five files and optional links, under a three-line header.
- The email settings show a logo, and a failed send shows EmailJS's error code.

**Deploy notes**
- Deploy `firestore.rules` first (they accept both shapes), then run `migrate-lesson-note-files.mjs`.

</details>

<a id="v2.24.0"></a>
<details>
<summary><strong>v2.24.0</strong> · 2026-10-09 · First sign-in links by email (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/75">#75</a>)</summary>

**Added**
- Admins can email a new account its first sign-in link through the institution's own EmailJS account.

**Deploy notes**
- Set `VITE_EMAIL_ENABLED` and `VITE_APP_URL`, and deploy `firestore.rules`.

</details>

<a id="v2.23.0"></a>
<details>
<summary><strong>v2.23.0</strong> · 2026-10-09 · 5 MB attachments for lesson notes and assignments (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/74">#74</a>)</summary>

**Added**
- Teachers and admins can attach files up to 5 MB to lesson notes and assignments, stored in the Realtime Database.
- A script that sweeps orphaned attachment files.

**Deploy notes**
- Deploy `database.rules.json` and `firestore.rules`.

</details>

<a id="v2.22.0"></a>
<details>
<summary><strong>v2.22.0</strong> · 2026-10-09 · Read-only spectator role (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/73">#73</a>)</summary>

**Added**
- A spectator role that sees what an institution admin sees, read-only, with its own dashboard; admins create and manage spectator accounts.
- A "No access" page for an unrecognised role.
- Read-only scripts to count and clean up the seed institution and the old flat collections.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.21.0"></a>
<details>
<summary><strong>v2.21.0</strong> · 2026-10-03 · Collapsible sidebar groups and class, subject and term pages (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/72">#72</a>)</summary>

**Added**
- Detail pages for a class, a subject and a term, and fill tools for the attendance register.
- Sidebar groups can be collapsed; Reports and Administration have their own groups, and the group holding the current page opens.

**Fixed**
- The mobile menu closes when Start Tour is pressed, and a class page refreshes its students after an edit.

</details>

<a id="v2.20.0"></a>
<details>
<summary><strong>v2.20.0</strong> · 2026-10-02 · Audit log and activity log (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/71">#71</a>)</summary>

**Added**
- Admin actions on other accounts and teachers' saves of attendance, grades, comments and notes are recorded in the audit log.
- The Audit Log page and the profile's activity sections are paged, and the profile has "Actions I performed".

**Deploy notes**
- Deploy `firestore.rules` and `firestore.indexes.json`.

</details>

<a id="v2.19.0"></a>
<details>
<summary><strong>v2.19.0</strong> · 2026-10-02 · Tab-scoped sign-in and one active session per account (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/70">#70</a>)</summary>

**Added**
- Closing the tab signs out, and an account can be signed in in only one place at a time; an admin can reset a stuck session.

**Removed**
- The placeholder "Active sessions" row in Settings.

**Deploy notes**
- Create the Realtime Database, set `VITE_FIREBASE_DATABASE_URL` and `VITE_SINGLE_SESSION_ENABLED`, and deploy `database.rules.json` and `firestore.rules`.

</details>

<a id="v2.18.0"></a>
<details>
<summary><strong>v2.18.0</strong> · 2026-10-02 · Class days on the calendar, favicon and login polish (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/69">#69</a>)</summary>

**Added**
- The student and parent calendar marks class days.
- A favicon set and touch icon.

**Changed**
- Login buttons are 44 px tall, and the default logo is smaller to download.

</details>

<a id="v2.17.0"></a>
<details>
<summary><strong>v2.17.0</strong> · 2026-10-02 · NANP phone formatting (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/68">#68</a>)</summary>

**Added**
- Phone numbers are formatted and checked as North American numbers, with a script that reformats stored ones.

**Deploy notes**
- Deploy `firestore.rules`, then run `backfill-nanp-phone-format.mjs`.

</details>

<a id="v2.16.0"></a>
<details>
<summary><strong>v2.16.0</strong> · 2026-10-02 · Student mobile layout and next-class card (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/67">#67</a>)</summary>

**Added**
- The student pages are laid out for phones first, with a next-class card, and Schedule and Lessons are redesigned for small screens.

**Changed**
- Attendance pages are wider and use long dates.

**Fixed**
- Attendance in custom-calendar institutions.

</details>

<a id="v2.15.0"></a>
<details>
<summary><strong>v2.15.0</strong> · 2026-10-01 · Lesson notes, required teacher departments and users lockdown (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/66">#66</a>)</summary>

**Added**
- Lesson Notes: teachers share notes with their classes, with dashboard shortcuts.
- Admins can deactivate and reactivate accounts.

**Changed**
- Every teacher needs a department, and the forms warn when one is missing.

**Security**
- Users can edit only a short list of their own fields, can no longer change their department, and log times are set by the server.

**Deploy notes**
- Order matters: deploy `firestore.indexes.json`, then the app, then `firestore.rules`. Rules deployed before the app refuse the old app's log writes.

</details>

<a id="v2.14.1"></a>
<details>
<summary><strong>v2.14.1</strong> · 2026-09-30 · Houses, attendance registers and rubrics follow-up (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/65">#65</a>)</summary>

**Added**
- The General Attendance register shows the student count and can auto-fill empty cells; rubrics have a read-only view.

**Fixed**
- House links, the Edit House flicker, attendance drafts lost on save, and rosters sorted by full name.

</details>

<a id="v2.14.0"></a>
<details>
<summary><strong>v2.14.0</strong> · 2026-09-29 · Assignments workflow (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/64">#64</a>)</summary>

**Added**
- Assignments have a detail page, student submissions and attempts, teacher grading with rubrics, and a button that sends grades to the gradebook.
- A script that trims submission attachments after four months.

**Deploy notes**
- Deploy `firestore.indexes.json` and `firestore.rules`, then run `backfill-assignment-fields.mjs`.

</details>

<a id="v2.13.0"></a>
<details>
<summary><strong>v2.13.0</strong> · 2026-09-27 · Role-default password reset script (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/63">#63</a>)</summary>

**Added**
- A script that resets existing accounts to their role's default temporary password.

</details>

<a id="v2.12.1"></a>
<details>
<summary><strong>v2.12.1</strong> · 2026-09-27 · Custom calendar follow-up and account security (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/62">#62</a>)</summary>

**Changed**
- Timetable slots can be on Saturday.

**Security**
- Every account an admin creates must change its password at first sign-in.

**Fixed**
- The calendar shows custom-mode time blocks and starts its week on Sunday, and stale login-directory entries repair themselves.

</details>

<a id="v2.12.0"></a>
<details>
<summary><strong>v2.12.0</strong> · 2026-09-27 · Custom calendar mode (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/61">#61</a>)</summary>

**Added**
- An institution can run on custom time blocks instead of terms, with programmes, repeat blocks and editable session days.

**Fixed**
- Term status values match between the forms and the data.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.11.0"></a>
<details>
<summary><strong>v2.11.0</strong> · 2026-09-23 · Cached Firestore reads and accessibility polish (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/60">#60</a>)</summary>

**Added**
- Toast messages and a countdown before the automatic sign-out.

**Changed**
- Lists and reference data are cached and shared between pages, so fewer documents are read.
- Icon buttons have labels for screen readers.

</details>

<a id="v2.10.0"></a>
<details>
<summary><strong>v2.10.0</strong> · 2026-09-22 · Photo upload (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/59">#59</a>)</summary>

**Added**
- Admins can upload, replace and remove student and teacher photos, and students can add one when registering; photos show in the lists, the profile and the header.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.9.0"></a>
<details>
<summary><strong>v2.9.0</strong> · 2026-09-22 · Students import, JSON files and forced password change (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/58">#58</a>)</summary>

**Added**
- Students can be imported from a spreadsheet, and imports accept JSON files.
- An account can be made to change its password at the next sign-in.

**Deploy notes**
- Deploy `firestore.indexes.json`.

</details>

<a id="v2.8.1"></a>
<details>
<summary><strong>v2.8.1</strong> · 2026-09-21 · Dependency updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/54">#54</a>–<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/57">#57</a>)</summary>

**Security**
- Updated vitest, hono, js-yaml and morgan.

</details>

<a id="v2.8.0"></a>
<details>
<summary><strong>v2.8.0</strong> · 2026-09-21 · Create Account, registration form and list page improvements (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/53">#53</a>)</summary>

**Added**
- Optional ID and phone fields on Create Account, and search and sort on the Teachers and Parents pages.

**Changed**
- The Student detail page and the Students list share one edit dialog.

**Fixed**
- Create Account errors and sign-in handling.

**Deploy notes**
- Deploy `firestore.rules`.

</details>

<a id="v2.7.1"></a>
<details>
<summary><strong>v2.7.1</strong> · 2026-09-21 · Bulk seed read cap (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/52">#52</a>)</summary>

**Fixed**
- The bulk seed caps its reads per run so it does not use up the daily Firestore quota.

</details>

<a id="v2.7.0"></a>
<details>
<summary><strong>v2.7.0</strong> · 2026-09-09 · Bulk seed and teardown for stress tests (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/51">#51</a>)</summary>

**Added**
- Scripts that fill a large dummy institution over several daily runs and remove it again.

</details>

<a id="v2.6.0"></a>
<details>
<summary><strong>v2.6.0</strong> · 2026-09-09 · Progress reports (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/50">#50</a>)</summary>

**Added**
- A Progress Reports page that generates progress reports and exports them to PDF.

**Deploy notes**
- Deploy `firestore.rules` and `firestore.indexes.json`.

</details>

<a id="v2.5.0"></a>
<details>
<summary><strong>v2.5.0</strong> · 2026-09-07 · Spreadsheet import (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/49">#49</a>)</summary>

**Added**
- Results, discipline records, gradebook scores and both attendance registers can be imported from CSV or XLSX files, with downloadable templates and a preview before committing.

</details>

<a id="v2.4.0"></a>
<details>
<summary><strong>v2.4.0</strong> · 2026-09-07 · Institution-gated login (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/48">#48</a>)</summary>

**Changed**
- Signing in starts by choosing the institution, and the account must belong to it.

**Deploy notes**
- Run `backfill-registration-directory.mjs` so existing institutions appear in the login list.

</details>

<a id="v2.3.0"></a>
<details>
<summary><strong>v2.3.0</strong> · 2026-09-06 · Export to CSV and spreadsheet (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/47">#47</a>)</summary>

**Added**
- The attendance gridsheet, results and report cards can be exported to CSV or XLSX.
- Results can be filtered by class, subject and term, and students and parents see only their own.

</details>

<a id="v2.2.0"></a>
<details>
<summary><strong>v2.2.0</strong> · 2026-09-06 · Attendance, academic calendar and filter improvements (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/46">#46</a>)</summary>

**Added**
- An app-wide current term, class and subject choices kept until sign-out, Save All and a Blank state in the attendance register, and grade-entry tracking by month or two months.
- Editable holiday dates and draft academic years in the calendar wizard.

**Changed**
- "Create User" is now "Create Account", and new subjects default to 40% coursework and 60% exam.

**Fixed**
- A stale dashboard briefly showing after sign-in, and several attendance and calendar save problems.

</details>

<a id="v2.1.0"></a>
<details>
<summary><strong>v2.1.0</strong> · 2026-09-06 · Student registration form (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/45">#45</a>)</summary>

**Added**
- Prospective students can register online for institutions that accept registrations; admins review them, see likely duplicates and turn them into accounts.
- Parents have a relationship label.

**Security**
- Firebase App Check protects the public registration form.

**Deploy notes**
- Set `VITE_FIREBASE_APPCHECK_SITE_KEY` and deploy `firestore.rules`.

</details>

<a id="v2.0.2"></a>
<details>
<summary><strong>v2.0.2</strong> · 2026-09-06 · Exam, assignment and report card fixes (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/44">#44</a>)</summary>

**Fixed**
- Report cards made before discipline records existed no longer show "undefined".
- Editing an exam or assignment without touching Subject keeps its names and teacher list.
- A confirmed exam clash no longer lets a different class or date through.

</details>

<a id="v2.0.1"></a>
<details>
<summary><strong>v2.0.1</strong> · 2026-08-14 · Dependency updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/35">#35</a>–<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/43">#43</a>)</summary>

**Security**
- Updated react-router, undici, hono, re2, js-yaml, ip-address, fast-uri and fast-xml-parser.

</details>

<a id="v2.0.0"></a>
<details>
<summary><strong>v2.0.0</strong> · 2026-08-03 · Data nested under each institution, Firebase CLI (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/34">#34</a>)</summary>

**Breaking**
- Each institution's data moved from shared top-level collections to `institutions/{id}/...`. Data written by v1 is not read by v2 until it is migrated, and the v1 app cannot use the new rules.

**Added**
- `firestore.rules` and `firestore.indexes.json` are kept in the repository and deployed with the Firebase CLI.
- The "+" buttons on the Teachers, Students and Parents pages open Create Account with that role chosen; the exam and assignment dialogs load their choices live.

**Fixed**
- A timetable slot with missing fields no longer crashes the Schedule page.

**Deploy notes**
- Back up, run `migrate-to-institutions.mjs` and `backfill-department-ids.mjs`, then deploy the rules and indexes.

</details>

## 1.x — live product on shared collections (2026-06-02 to 2026-07-24)

<a id="v1.10.1"></a>
<details>
<summary><strong>v1.10.1</strong> · 2026-07-24 · Dependency updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/31">#31</a>–<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/33">#33</a>)</summary>

**Security**
- Updated postcss, @tailwindcss/postcss, brace-expansion and websocket-driver.

</details>

<a id="v1.10.0"></a>
<details>
<summary><strong>v1.10.0</strong> · 2026-07-24 · Disciplinary actions (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/30">#30</a>)</summary>

**Added**
- Merits, demerits, detentions and suspensions are recorded on a Disciplinary Actions page and the student page, and counted on report cards.

</details>

<a id="v1.9.0"></a>
<details>
<summary><strong>v1.9.0</strong> · 2026-07-24 · Personalised preset comments (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/29">#29</a>)</summary>

**Changed**
- Preset feedback comments use the student's pronouns and the subject's name.

</details>

<a id="v1.8.1"></a>
<details>
<summary><strong>v1.8.1</strong> · 2026-07-03 · People page fixes (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/27">#27</a>)</summary>

**Fixed**
- The edit dialogs for parents, students and teachers drop fields that were not used, teachers' subjects and classes can be edited, and the teacher view link works.

</details>

<a id="v1.8.0"></a>
<details>
<summary><strong>v1.8.0</strong> · 2026-07-02 · Gradebook tour (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/26">#26</a>)</summary>

**Added**
- A guided tour of the gradebook, and page-level "Take a tour" buttons collapse the sidebar.

**Fixed**
- Opening a page's address directly on the hosted site works.

</details>

<a id="v1.7.1"></a>
<details>
<summary><strong>v1.7.1</strong> · 2026-07-01 · Documentation reorganised (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/25">#25</a>)</summary>

**Changed**
- The project documents are grouped into topic folders.

</details>

<a id="v1.7.0"></a>
<details>
<summary><strong>v1.7.0</strong> · 2026-06-30 · More tours (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/24">#24</a>)</summary>

**Added**
- Tour steps that depend on the role, and short tours for the gradebook and the report builder.

**Fixed**
- The tour spotlight drifting and cards going off-screen, including in dark mode.

</details>

<a id="v1.6.0"></a>
<details>
<summary><strong>v1.6.0</strong> · 2026-06-29 · Gradebook (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/23">#23</a>)</summary>

**Added**
- An editable grade grid for each class, subject and term.

</details>

<a id="v1.5.0"></a>
<details>
<summary><strong>v1.5.0</strong> · 2026-06-26 · Grade-entry tracking (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/22">#22</a>)</summary>

**Added**
- Admins can see which teachers have entered grades.

</details>

<a id="v1.4.0"></a>
<details>
<summary><strong>v1.4.0</strong> · 2026-06-25 · Walkthrough tour (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/21">#21</a>)</summary>

**Added**
- A guided walkthrough for institution admins that starts on first sign-in and from a Start Tour button.

</details>

<a id="v1.3.0"></a>
<details>
<summary><strong>v1.3.0</strong> · 2026-06-24 · Report builder (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/20">#20</a>)</summary>

**Added**
- A configurable report builder for analytics.

</details>

<a id="v1.2.0"></a>
<details>
<summary><strong>v1.2.0</strong> · 2026-06-22 · Updated interface (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/19">#19</a>)</summary>

**Changed**
- New icons and an updated look across the app.

</details>

<a id="v1.1.1"></a>
<details>
<summary><strong>v1.1.1</strong> · 2026-06-21 · Updated project technology (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/18">#18</a>)</summary>

**Changed**
- Libraries and build tools updated to their current versions, and remaining files moved to TypeScript.

</details>

<a id="v1.1.0"></a>
<details>
<summary><strong>v1.1.0</strong> · 2026-06-18 · Post-MVP additions (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/17">#17</a>)</summary>

**Added**
- Report Cards (replacing Reports), an Attendance Summary Register with PDF export, a timetable calendar, live dashboard charts, student gender, and loading placeholders on every list.
- A user guide for every role.

**Changed**
- Brand theming and many interface improvements; light mode is the default.

**Fixed**
- Production builds always use live data, and many bugs found in a demo run.

</details>

<a id="v1.0.0"></a>
<details>
<summary><strong>v1.0.0</strong> · 2026-06-02 · MVP: live Firestore data (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/16">#16</a>)</summary>

**Added**
- Every dashboard and list reads and writes live Firestore data.
- A two-step wizard that creates an institution and its admin.
- Schedule management with teacher-clash checks and delegated access for senior teachers.
- Deleting records from the edit dialogs.

**Security**
- Scores cannot exceed the maximum, and institutions are readable only by their own users and the super admin.

**Deploy notes**
- Set the `VITE_FIREBASE_*` variables (see `.env.example`).

</details>

## 0.x — development (2024-12-05 to 2026-05-22)

<a id="v0.4.0"></a>
<details>
<summary><strong>v0.4.0</strong> · 2026-05-22 · Super admin dashboard (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/15">#15</a>)</summary>

**Added**
- The super admin dashboard shows platform figures, an institutions table and charts.

</details>

<a id="v0.3.1"></a>
<details>
<summary><strong>v0.3.1</strong> · 2026-05-20 · Relative sizing (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/14">#14</a>)</summary>

**Changed**
- The dashboard uses relative sizes so it scales with the screen and text size.

</details>

<a id="v0.3.0"></a>
<details>
<summary><strong>v0.3.0</strong> · 2026-05-19 · Create user (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/13">#13</a>)</summary>

**Added**
- The super admin can create user accounts.

</details>

<a id="v0.2.0"></a>
<details>
<summary><strong>v0.2.0</strong> · 2026-05-18 · Data types and first security rules (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/12">#12</a>)</summary>

**Added**
- TypeScript types for the stored data, the teacher type in the signed-in session, and the first Firestore security rules.

</details>

<a id="v0.1.0"></a>
<details>
<summary><strong>v0.1.0</strong> · 2026-05-14 · Firebase sign-in (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/11">#11</a>)</summary>

**Added**
- Real sign-in with Firebase Authentication replaces the mock session, and the header shows the signed-in role.

</details>

<a id="v0.0.12"></a>
<details>
<summary><strong>v0.0.12</strong> · 2026-05-14 · Five-role session schema (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/10">#10</a>)</summary>

**Changed**
- The session uses the five roles of the specification, and the list pages check those roles.
- Firebase was added (after a Supabase trial).

</details>

<a id="v0.0.11"></a>
<details>
<summary><strong>v0.0.11</strong> · 2026-01-30 · Chart clean-up (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/9">#9</a>)</summary>

**Fixed**
- Unused code removed from the charts.

</details>

<a id="v0.0.10"></a>
<details>
<summary><strong>v0.0.10</strong> · 2026-01-30 · Profile and settings pages (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/8">#8</a>)</summary>

**Added**
- Profile and Settings pages that depend on the role.

</details>

<a id="v0.0.9"></a>
<details>
<summary><strong>v0.0.9</strong> · 2026-01-30 · Login clean-up (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/7">#7</a>)</summary>

**Changed**
- The role selector was removed from the login page, and its inputs are easier to read.

</details>

<a id="v0.0.8"></a>
<details>
<summary><strong>v0.0.8</strong> · 2025-11-16 · Dark sidebar fix (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/6">#6</a>)</summary>

**Fixed**
- The sidebar follows the dark theme.

</details>

<a id="v0.0.7"></a>
<details>
<summary><strong>v0.0.7</strong> · 2025-11-15 · Dependency updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/5">#5</a>)</summary>

**Security**
- Dependencies updated to fix known vulnerabilities.

</details>

<a id="v0.0.6"></a>
<details>
<summary><strong>v0.0.6</strong> · 2025-10-25 · Dark mode and dashboard layout (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/4">#4</a>)</summary>

**Added**
- Dark mode, a 12-column dashboard grid, and keyboard-friendly menu highlighting.

</details>

<a id="v0.0.5"></a>
<details>
<summary><strong>v0.0.5</strong> · 2025-10-24 · Protected routes and logout (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/3">#3</a>)</summary>

**Added**
- Dashboard pages require sign-in, and there is a logout button.

</details>

<a id="v0.0.4"></a>
<details>
<summary><strong>v0.0.4</strong> · 2025-10-24 · Login page (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/2">#2</a>)</summary>

**Added**
- A login page that stores the chosen role.

</details>

<a id="v0.0.3"></a>
<details>
<summary><strong>v0.0.3</strong> · 2025-10-13 · Dependency updates (<a href="https://github.com/SMSSystem/School-Management-Dashboard/pull/1">#1</a>)</summary>

**Security**
- Dependencies updated to fix known vulnerabilities, and the browser tab has the app's name.

</details>

<a id="v0.0.2"></a>
<details>
<summary><strong>v0.0.2</strong> · 2025-01-04 · Minor changes</summary>

**Changed**
- Small interface adjustments.

</details>

<a id="v0.0.1"></a>
<details>
<summary><strong>v0.0.1</strong> · 2024-12-05 · Dashboard prototype</summary>

**Added**
- The first complete dashboard: every list page and role dashboard, built in React and TypeScript with sample data.

</details>
