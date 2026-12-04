# People List Filters: Spec

> **Status (2026-12-03): PR A merged** as SMS-058 (#147, v2.74.0; section 16). **PR B merged** as SMS-059 (#148, v2.75.0; section 17). **PR C opened** as SMS-060 (v2.76.0; tours, the people-list e2e spec and the cross-browser run, section 18). The owner made decisions P1–P12 (section 2) on 2026-12-03. The spec was merged as SMS-057 (#146). The work ships as three pull requests (section 11).
> **Base:** app v2.73.1. Where this spec says "today", it means the app as of that version.
> **Scope of this document:** what the filters do and why, for every role, plus the accessibility contract, the read cost, the tours and the test plan. Any step-by-step build plan is kept separately; this spec holds every decision.

## 1. Context

The four PEOPLE list pages are Students, Teachers, Parents and Spectators, all under `src/scenes/(dashboard)/list/`. Each one shows a table of people with a search box, a "Showing 1-20 of N" line (`ResultCount`) and pages of 20. Students also has a Class dropdown and Teachers a Subject dropdown.

The owner wants three more ways to narrow these lists:

- a **Gender** dropdown;
- a **Signed in** dropdown;
- a row of **A–Z letter chips** that filter on the first letter of a person's first name. For example, pressing "B" shows only people whose first name starts with B.

**All filters stack.** For example, a class plus Signed in plus "C" plus Male shows only signed-in male students in that class whose first name starts with C.

### 1.1 What the pages do today

| Page | File | Data | Filters today |
|---|---|---|---|
| Students | `list/students/index.tsx` | `useInstitutionUsers()`, rows with `role == 'student'` | search, Class |
| Teachers | `list/teachers/index.tsx` | `useInstitutionUsers()`, rows with `role` a teacher role | search, Subject |
| Parents | `list/parents/index.tsx` | `useInstitutionUsers()`, rows with `role == 'parent'` | search |
| Spectators | `list/spectators/index.tsx` | `useSpectators()`: the cached users list for institution_admin, a live listener on `role == 'spectator'` for super_admin | search |

Each page holds its own copy of the same steps: map users to rows, filter, search `name`, sort with `a.name.localeCompare(b.name)`, slice to the page and fetch avatar photos for that page only (`usePagePhotos`). Filtering, searching and paging all happen in the browser, as described in ISSUES_AND_GAPS #55.

### 1.2 The data each filter needs

| Filter | Field | Who has it today |
|---|---|---|
| Gender | `gender: 'Male' \| 'Female' \| null` (`src/types/people.ts`) | **students only**: required on create, edit and the CSV import (where it is optional) |
| Signed in | `mustChangePassword: boolean` | every account created by the app. Older accounts and bulk seeds have no value. |
| Letter | `firstName`, falling back to `name` | `firstName` is on students and parents. Teacher and spectator rows carry only `name`. |

## 2. Decisions (owner, 2026-12-03)

| # | Decision |
|---|---|
| P1 | Gender appears on **every** people page. A gender field is added for teachers, parents and spectators. |
| P2 | Gender values are **Male and Female**. Gender is **optional** for teachers, parents and spectators, and stays required for students. The filter offers All / Male / Female / Not recorded. |
| P3 | The Signed in filter has **three choices**: Signed in, Not signed in yet, and Unknown (no record). |
| P4 | Letter chips are **one row you swipe sideways** on phones. They wrap into rows from the `md` breakpoint up. |
| P5 | Chips filter on the **first name**. A letter with no matches is shown but disabled. A **"#"** chip covers names that do not start with A–Z. |
| P6 | **All filters stack** (AND): search, Class or Subject, Gender, Signed in and letter. |
| P7 | A **Clear all filters** button. Choices are **remembered for the browser session**. Filters are not kept in the URL, and chips show no counts; both are in BACKLOG. |
| P8 | super_admin sees empty Students, Teachers and Parents lists today (section 9.1). That is **out of scope**: it is logged in ISSUES_AND_GAPS, and the new filter bar and tour are hidden there. |
| P9 | The Signed in filter is for **admins only**: institution_admin on all four pages, and super_admin on Spectators. |
| P10 | **Teachers and Parents are taken out of teachers' sidebar**, with a route guard. A teacher's users query returns students only, so those lists are always empty for teachers. The sidebar part already existed (`TEACHER_TEMPORARILY_HIDDEN`, commit `2773a8c`, ISSUES #60); PR A adds the route guard. |
| P11 | People-page tours start **only from a "Take a tour" button**, as on Schedule and Lesson Plans. |
| P12 | **Three pull requests.** A adds the filters, B adds gender for every role, C adds the tours (section 11). |

## 3. Terminology (also for code comments)

- **Filter bar:** the strip above a people table. It holds the search box, the dropdowns, the letter chips, the count line and Clear all filters.
- **Extra dropdown:** the page's own dropdown. That is Class on Students, Subject on Teachers, and optionally Institution on super_admin's Spectators page.
- **Letter:** the bucket a person falls in: one of `A`–`Z` or `#`. It comes from the first name (section 5.3).
- **Signed in:** the person has replaced their first password (`mustChangePassword === false`). It is **not** "signed in right now", and it is not "has ever opened the app" (section 5.2).
- **Not recorded:** a person with no gender stored (`null` or missing).
- **Unknown (sign-in):** a person with no `mustChangePassword` value at all, which means an older account.

## 4. Firebase impact

| Area | Change |
|---|---|
| Collections | **None.** |
| Indexes | **None.** No new server query is added. Every filter runs over rows already in memory. |
| Rules | **None required.** institution_admin may already write any user field except `role` and `institutionId` (`firestore.rules`, users block). A rule that checks `gender` is one of `'Male'`, `'Female'` or null on `users` writes is an **optional hardening** item. It would need `firebase deploy --only firestore:rules` and a Deploy notes bullet. It stays in BACKLOG unless the owner asks for it in PR B. |
| Realtime Database / Storage | **None.** |

### 4.1 Read cost (Spark free tier)

The Spark free tier allows 50,000 document reads and 20,000 writes a day.

- **No new document reads.** The Students, Teachers and Parents lists and the institution_admin Spectators list come from the one `useInstitutionUsers` query, `getDocs(users where institutionId == X)`. It is cached for 5 minutes (`LIST_STALE_MS`) and kept in memory only. super_admin's Spectators listener is unchanged.
- **Avatar photos:** a filter change can put up to 20 different people on screen, which can fetch up to 20 photos. That is bounded by `PAGE_SIZE`, skipped when `hasPhoto === false`, and cached for 5 minutes. The worst case is that every person's photo is read once in 5 minutes, which is already true of paging through the list today.
- **Writes:** each finished or skipped tour writes `toursCompleted.<tourName>` once per user. A gender edit is part of an ordinary profile save.
- **Session memory:** remembered choices live in `sessionStorage`. That costs nothing in Firestore, and the keys are cleared at sign-out by `clearAllPersistedFilters()`.

`FIRESTORE_READ_CACHING_CALL_SITE_INVENTORY.md` gets a note saying exactly this, so a later reviewer doesn't go looking for new call sites.

## 5. Filter rules

All of the rules below are pure functions in a new `src/lib/peopleFilters.ts`, tested on their own.

### 5.1 Gender

- `genderOf(row)` returns `'Male'`, `'Female'` or `'none'`. Any other stored value counts as `'none'`, so a bad import never hides a row from every choice.
- Choices: `ALL` ("All genders"), `Male`, `Female`, `none` ("Not recorded").
- **Teachers, Parents and Spectators show the Gender dropdown only after PR B**, once the field can be filled in. Showing it earlier would put everyone under "Not recorded".

### 5.2 Signed in

- `signInOf(row)` returns:
  - `'signed_in'` when `mustChangePassword === false`;
  - `'not_signed_in'` when it is `true`;
  - `'unknown'` when there is no value.
- It agrees with `loginLinkState()` in `src/lib/loginLinkStatus.ts`. That function splits `true` into `sent` and `not_sent`, which this filter merges into one choice. Both read the same field, so they can never disagree. Prefer having `signInOf` call `loginLinkState` (or share one helper) over writing the rule twice.
- Choices: `ALL` ("Anyone"), "Signed in", "Not signed in yet", "Unknown".
- **What it really means**, which the tour step and the dropdown's help text should say in plain words:
  - "Signed in" means the person has chosen their own password.
  - An admin password reset (`scripts/reset-role-default-passwords.mjs`) sets the flag back to "Not signed in yet".
  - Accounts from the bulk seed have no flag, so they show as "Unknown".
  - The demo and QA seeds set `false` for everyone, so they all show as "Signed in".
- **Parents:** the page does not map `mustChangePassword` into its rows today. PR A adds it. Parents are never emailed a sign-in link (ISSUES #54), so the page shows the filter but no "link sent" badge.

### 5.3 Letter

`initialOf(row)`:

1. Take `firstName` if it is not blank. Otherwise take the first word of `name` (`firstNameOf` in `src/lib/commentKey.ts`), first skipping one leading honorific: Mr, Mrs, Ms, Miss, Mx, Dr, Rev, Prof, Sir or Madam, each with or without a full stop.
2. Take the first character and fold it to its base letter with one shared `Intl.Collator(undefined, { sensitivity: 'base' })`, so "É" falls under E and "ñ" under N. In practice: `normalize('NFD')`, strip combining marks, then upper-case.
3. If the result is `A`–`Z`, that is the letter. Otherwise, for a digit, punctuation, a non-Latin script or an empty name, the letter is `#`.

Chip rules:

- `lettersWithMatches(rows)` is the set of letters present in `rows`, where `rows` has been through **every other** filter (search, extra dropdown, gender, sign-in) but not the letter filter. A letter is therefore never disabled because of itself, and the disabled letters always show where pressing would help.
- A letter with no matches is shown, set to `aria-disabled="true"`, does nothing when pressed, and is read as, for example, "C, no matches".
- **A pressed letter that loses all its matches** because another filter changed **stays pressed**. The table then shows `ResultCount`'s "No students match (N total)" and Clear all filters. The choice never disappears without the person seeing why.

### 5.4 Stacking and order

`applyPeopleFilters(rows, { search, extra, gender, signIn, letter })` runs the steps in this order:

1. the extra dropdown, using the existing `filterStudentsByClass` and `filterTeachersBySubject`;
2. gender;
3. sign-in;
4. search;
5. letter.

It then sorts in **plain A–Z order** of the displayed name with `byName` (`src/lib/sortByName.ts`). People lists keep `localeCompare`, not `naturalCompare`, as ISSUES #55 decided (owner, 2026-12-03); natural order is for classes, houses and subjects. Search still matches `name` only, case-insensitively. Matching email as well is in BACKLOG; it is the owner's call.

`ResultCount`'s `total` stays the whole list before any filter, and `matching` is the length after all of them.

### 5.5 Remembered choices

- `getPersistedFilter` and `setPersistedFilter` (`src/lib/filterPersistence.ts`) store each choice under the keys `sms_filter_<page>_gender`, `_signin` and `_letter`, where `<page>` is `students`, `teachers`, `parents` or `spectators`.
- The existing keys `students_class` and `teachers_subject` stay as they are.
- A remembered value that is no longer valid falls back to "All" through `validChoice`, for example a `signin` value left over when the viewer is not an admin.
- Search is not remembered; that matches today.
- Every change resets the page to 1.

### 5.6 Clear all filters

- Shown only when at least one filter differs from "All", search included. Its label carries the count, for example "Clear all filters (3 active)".
- It resets every filter and the search, clears their remembered values, sets the page to 1 and moves focus to the search box. `ResultCount` (already `role="status"` with `aria-live="polite"`) then announces the new total.

## 6. Who sees what

| Role | Students | Teachers | Parents | Spectators |
|---|---|---|---|---|
| institution_admin | all filters | all filters | all filters | all filters |
| super_admin | page empty (P8): no filter bar, no tour | same | same | all filters (+ Institution dropdown, optional) |
| spectator | search, Class, Gender, letters | search, Subject, Gender, letters | search, Gender, letters | no access (redirected today) |
| senior_teacher, regular_teacher | search, Class, Gender, letters | **hidden from the sidebar, route redirects (P10)** | **hidden, redirects (P10)** | no access |
| student, parent | no access | no access | no access | no access |

- **Signed in** is admin-only (P9). For other roles its control is not drawn and its remembered value is ignored.
- Row action buttons are unchanged: edit, status, session reset, login email and delete still render only for institution_admin and super_admin.
- **P10 in detail:**
  - The Teachers and Parents items are already hidden from `senior_teacher` and `regular_teacher` in `src/lib/sidebarNav.ts` (`TEACHER_TEMPORARILY_HIDDEN`, commit `2773a8c`). Nothing changes there.
  - PR A guards both routes in `src/routes/peopleRoutes.tsx` with `isTeacherRole(role)` (`src/lib/departmentRequirement.ts`). Teacher roles get `<Navigate to="/dashboard" replace />`. The detail routes (`/dashboard/list/teachers/:id`) stay open.
  - A typed URL must not show an empty page that looks broken.
  - The senior-teacher rule that allows reading department colleagues (`firestore.rules`) stays. It serves the Schedule page, not these lists.

## 7. Layout and interaction

### 7.1 The filter bar, mobile-first

Rows from top to bottom:

1. **Heading.** "All Students" and so on. Today it is `hidden md:block`, which leaves phones with no heading at all, for screen readers too. Make it visible at every width, or at least `sr-only` below `md`.
2. **Search box.** The existing `SearchBox`, full width on phones, with a maximum width from `md` up.
3. **Dropdowns.** The extra dropdown, Gender and Signed in, using the existing `FilterSelect`. On phones they sit in a two-column grid. From `md` up they run inline and wrap. The "+" add link (admin) sits beside the search box. It is the shared `AddPersonLink`: one link styled as a 44 px round button, replacing the old `<Link><button>` nesting.
4. **Letter chips.** Section 7.2.
5. **Count line and Clear all filters.** `ResultCount` on the left, the button on the right, wrapping on narrow screens.

Then come the table and the pagination, as today.

New components:

- `src/components/PeopleFilterBar.tsx` draws rows 1 to 5. Each page passes its extra dropdown and its "+" link into slots, and passes which filters to show.
- `src/components/AddPersonLink.tsx` is the "+" link.
- `src/components/LetterFilter.tsx` draws the chips.
- `src/hooks/usePeopleListFilters.ts` holds the state for search, extra dropdown, gender, sign-in and letter, the remembered values, the page reset, `filtered`, `activeCount`, `enabledLetters` and `clearAll()`. It replaces the copied pipeline in all four pages.

### 7.2 Letter chips

**Structure:**
- A `role="toolbar"` with `aria-label="Filter by first letter"`.
- Inside it, native `<button type="button" aria-pressed>` chips in the order All, A … Z, #.
- The "#" chip has the accessible name "Other characters".

**Keyboard:**
- The chips use a roving tabindex, so the whole row is **one Tab stop**.
- Left and Right arrows move between chips, and Home and End jump to the first and last.
- Enter and Space press the chip under focus.
- Disabled letters stay focusable, so the arrow keys never skip unpredictably. This follows the WAI-ARIA Authoring Practices advice for toolbars.

**Phones (below `md`):**
- One row with `overflow-x: auto`, `scroll-snap-type: x proximity`, and `overscroll-behavior-x: contain`, so a sideways swipe scrolls the chips and does not move the page. The row sets no `touch-action`: `pan-x` would stop a finger that starts on the row from scrolling the page up or down or pinch-zooming (WCAG 1.4.4).
- A soft fade at whichever edge has more chips, using a CSS mask, shown only when that edge can scroll.
- A thin, visible scrollbar (`scrollbar-width: thin` in Firefox, `::-webkit-scrollbar` in Chrome and Safari). It is not hidden, so people can tell the row scrolls.
- When the page loads with a remembered letter, that chip is scrolled into view. The scroll uses `behavior: 'smooth'` only under `prefers-reduced-motion: no-preference`, and `'auto'` otherwise.

**`md` and wider:** the chips wrap onto as many rows as they need, with no scrolling.

**Sizes:**
- Chips are at least 44 × 44 CSS px under `@media (pointer: coarse)`, and at least 36 px tall with a pointer, which still meets WCAG 2.5.8's 24 px minimum.
- Sizes are in `rem`, with `clamp()` tied to the app's fluid unit (`--dialog-unit` in `src/index.css`), so chips and type grow on very wide screens instead of becoming specks.

**Hover and motion:**
- Hover styles only under `@media (hover: hover)`, so touch screens don't keep a stuck hover colour.
- Only colour transitions (`transition-colors`), which the reduced-motion backstop in `src/index.css` already cuts to near zero. Anything new uses `motion-safe:`.

### 7.3 Colour and contrast (light and dark)

- **Pressed chip:** white text on `sky-700` (#0369a1, about 5.9:1) or on `var(--brand-button-bg)`, which `brandContrast.ts` already sets to at least 4.5:1. **Do not copy `bg-sky-600`** from `SubjectFilterChips`. White `text-sm` on #0284c7 is about 4.1:1, which fails WCAG 1.4.3. PR A also fixes `SubjectFilterChips`.
- **Pressed is not shown by colour alone** (WCAG 1.4.1). A pressed chip also gets a check mark (`aria-hidden`) or a heavier weight and a thicker border.
- **Unpressed chip:** the existing `bg-white` / `dark:bg-gray-900`, with text at 4.5:1 or more in both themes. The border meets 3:1 against its background (WCAG 1.4.11).
- **Disabled letter:** dimmed but still at least 3:1. WCAG exempts inactive controls, but keeping them readable helps people with low vision.
- **Focus ring:** a visible `focus-visible` outline of at least 3:1 in both themes, not clipped by the scroll container. Give the toolbar's scroll area enough inline padding.

### 7.4 Screen readers

- The dropdowns use the existing `FilterSelect`, which is a real `<label>` around a native `<select>`.
- Each chip announces its letter and its pressed state, plus "no matches" when disabled.
- The toolbar has a name.
- Result changes are announced once by `ResultCount`'s polite live region. The chips themselves never announce.
- Clear all filters says how many filters are active.
- The "+" add button gets a 44 px target (it is 32 px today) and keeps its `aria-label`. Its `title` can go, because the label already names it.

### 7.5 JavaScript turned off

The pages are drawn by React, so a `<noscript>` element inside a page component would never appear. The app-wide notice in `index.html` (`<noscript>`, pinned by `noscriptNotice.test.ts`) already tells the person JavaScript is needed, in light and dark, at readable contrast. **No per-page `<noscript>` is added**, and this section is the record of why.

### 7.6 Browsers

The design needs only well-supported features: native `<select>` and `<button>`, flexbox and grid, `scroll-snap`, `overscroll-behavior`, CSS masks (with `-webkit-mask` for Safari), `scrollbar-width` plus `::-webkit-scrollbar`, `Intl.Collator` and `String.prototype.normalize`. It is checked in Chromium, Firefox and WebKit through Playwright (section 13).

## 8. Gender for teachers, parents and spectators (PR B)

> As built, with the owner's answers of 2026-12-03, in section 17. Where they differ, section 17 wins: spectators get gender on Create Account only, admins get none, and there is no rule.

**Type:** `gender?: 'Male' | 'Female' | null` moves from the student type to the shared user type in `src/types/people.ts`.

**Create Account (`src/lib/createUserSchema.ts`):**
- The field stays required for students.
- It is added as optional for every other role.
- The control goes in the role field components under `src/components/forms/createUser/` (`TeacherFields.tsx`, `RoleFields.tsx`).
- `createUserDocument.ts` writes `null` when the field is left empty, which matches students.

**Edit forms:** `TeacherForm.tsx` and `ParentForm.tsx`, and the spectator create and edit path. That path goes through the shared create form; confirm while building.

**Display:** gender shows on the teacher detail page and wherever parent and spectator details are shown.

**Head counts:** the class head-counts (`classes/{id}.population`) count **students only**. Teacher, parent and spectator saves **must not** touch `classPopulationDelta`. `classPopulationWriters.test.ts` lists the files that write a student's gender. If it starts matching the new forms, narrow the test's match to student writes, keep the same protection, and say so in the PR.

**Seeds (optional):** `scripts/seed-bulk-institution.mjs` and `scripts/seedDemoPrimaryLogic.mjs` may also give staff and parents a gender, and the demo seed may mix `mustChangePassword` values, so demo data shows all the filter choices. Changes to `scripts/*.mjs` ship, so they count toward PR B's version bump.

**Privacy:**
- Gender is personal data under the Jamaica Data Protection Act, not sensitive personal data. It is already disclosed for students.
- PR B updates `docs/compliance/PRIVACY_NOTICE.md` and `docs/compliance/LEGAL_REQUIREMENTS_MATRIX.md` to say gender is now collected, **optionally**, for staff, parents and spectators, and why: reporting and the people lists.
- **Who can read it:** rules have no field-level control, so anyone who can read the user document sees gender.
  - Spectators and admins in the institution see everyone's.
  - Senior teachers see their department colleagues'.
  - Parents see only their linked child's.
  - Record this in `docs/backend/PII_SPLIT_DESIGN.md`, where gender visibility is an open question.

## 9. Known gaps logged, not fixed

### 9.1 super_admin and the institution lists (P8)

super_admin's `institutionId` is `'*'` (`AuthContext.tsx`). That turns off `useInstitutionUsers`, so super_admin's Students, Teachers and Parents lists are always empty. Fixing it would need an institution picker and its own read budget. PR A logs it in `docs/ISSUES_AND_GAPS.md` and hides the filter bar and tour on those three pages for super_admin.

### 9.2 Others noted while designing

- `firstNameOf`'s comment in `src/lib/commentKey.ts` says user documents store no separate `firstName`. That is no longer true for students and parents. Correct the comment when PR A touches the helper.
- Parents and Spectators draw their name cells by hand instead of using `PersonCell`. This is a BACKLOG clean-up and not part of these PRs unless it turns out to be trivial.

## 10. Tours (PR C)

**Where the steps live:** `src/lib/peopleTourSteps.ts` exports `peopleTourSteps(page, role)`, built with `pageTourStep(title, content, selector?, side)` from `src/lib/pageTourStep.ts`, like `scheduleTourSteps.ts`.

**Tour names**, registered in `src/lib/useTourSteps.ts`: `peopleStudents`, `peopleTeachers`, `peopleParents` and `peopleSpectators`. Each is marked seen with `toursCompleted.<name>` through `markTourSeen`.

**Starting a tour:**
- A "Take a tour" button in the page header. As built: `lesson-plans/TourButton.tsx` moved to `src/components/TourButton.tsx` and its `tour` prop widened; Schedule and Rubrics keep their own buttons.
- The button shows only after the list has loaded and its targets exist.
- It is never shown on super_admin's empty pages.
- The tour never starts by itself (P11).

**Targets:** `id="tour-people-search"`, `-extra`, `-gender`, `-signin`, `-letters`, `-count`, `-row` and `-search-row` (as built: no `-clear`, and the Add step points at the whole search row, see section 18).
- Clear all filters is hidden while no filter is active, so its step uses no target (a centred card) and describes the button.
- Table columns that show only from `md` up are never step targets, because they are not visible on phones.

**Steps, filtered by page and role:**

| # | Step | Roles | Target |
|---|---|---|---|
| 1 | What this page lists | all | none (centred) |
| 2 | Search by name | all | search |
| 3 | Class (Students) / Subject (Teachers) | all on those pages | extra |
| 4 | Gender, and what "Not recorded" means | all (Teachers, Parents and Spectators only after PR B) | gender |
| 5 | Signed in: means "chose their own password"; what Unknown means | admins | signin |
| 6 | Letters: "swipe sideways on a phone; letters with nobody are dimmed" | all | letters |
| 7 | Filters add up; Clear all filters resets them | all | none (centred) |
| 8 | The count line | all | count |
| 9 | View details / the row's action buttons | all / admins | row |
| 10 | Add a person | admins | search row (as built) |

**Card layout:** cards are left-aligned to their target and narrower than 448 px, so they fit a 375 px screen (the SMS-041 and SMS-051 fixes). Escape inside a dialog no longer ends a tour (SMS-054).

**Guard test:** `src/lib/__tests__/peopleTourTargets.test.ts`, modelled on `scheduleTourTargets.test.ts`. It checks that every selector exists as an `id` in the page source, that every tour is registered in `useTourSteps.ts`, that no step has `nextRoute`, and that each role's step list matches section 6. If it globs `src` with `?raw`, add it to `ignorePatterns` in `.fallowrc.json`.

**e2e:** walk each tour at 375 px and 1280 px wide, and run axe on the first card in light and dark.

## 11. Pull requests

| PR | Contents | Version | Deploy |
|---|---|---|---|
| **A: Filters** | `peopleFilters.ts`, `usePeopleListFilters.ts`, `LetterFilter.tsx` and `PeopleFilterBar.tsx`; all four pages moved onto them; Gender on Students; Signed in (admins) on all four; letters and Clear all on all four; sign-in mapped on Parents; phone heading and 44 px add button; `SubjectFilterChips` contrast; P10 sidebar and route guard; ISSUES_AND_GAPS entries | minor | none |
| **B: Gender for every role** | Type, create and edit forms, detail pages, Gender dropdown on Teachers, Parents and Spectators, optional seed changes, Privacy Notice, compliance matrix, PII_SPLIT_DESIGN | minor | none, unless the optional gender rule is taken (then `firebase deploy --only firestore:rules`) |
| **C: Tours** | `peopleTourSteps.ts`, registrations, the shared Take a tour button, tour ids, guard test, e2e | minor | none |

Each PR follows `docs/VERSIONING.md`:
- CHANGELOG bullets under Unreleased;
- the owner picks the bump;
- `npm run version:bump`;
- an `SMS-<n> | <Kind>: <Title>` pull request title.

## 12. Code cohesion

- **Reuse before adding.** Use `FilterSelect`, `SearchBox`, `ResultCount`, `Table`, `Pagination` and `PersonCell`; `ALL`, `NONE`, `validChoice` and `countLabel` from `listFilters.ts`; `filterPersistence.ts`, `loginLinkState`, `firstNameOf`, `byName` and `pageTourStep`.
- **One pipeline.** After PR A, no people page filters, searches or sorts on its own; they all go through `usePeopleListFilters`.
- **Pure logic in `lib/`, drawing in `components/`.** `peopleFilters.ts` imports no React or Firebase.
- **File headers say why.** `peopleFilters.ts` explains that everything runs on loaded rows at no read cost, and what "signed in" means. `LetterFilter.tsx` explains the keyboard model and why disabled letters stay focusable. The hook lists its persistence keys.
- **Source-pin tests.** Moving code out of the pages breaks text pins in:
  - `listFilters.test.ts` (for example `matching={filteredData.length}`);
  - `searchBox.test.ts`;
  - `personListParts.test.ts`;
  - `hasPhotoFlag.test.ts`;
  - `deleteUser.test.ts`;
  - `loginEmail.test.ts`;
  - `spectatorPages.test.ts`;
  - `sidebarNav.test.ts`;
  - `routeTable.test.ts`.

  Re-pin each one to the new place so it keeps the same check, compare through `flat()` (`src/lib/__tests__/sourceText.ts`), and list every re-pin in the PR. Never weaken a guard.
- **Limits.** Files stay under 600 lines (`eslint.config.ts`). Format only the changed files (`npm run format:files -- <paths>`). Run `npm run quality` (Fallow) and fix anything new.

## 13. Test plan

**Unit (Vitest):**
- `peopleFilters.ts`:
  - every pair of filters stacking;
  - `genderOf` with Male, Female, null, missing and junk values;
  - `signInOf` with true, false and missing;
  - `initialOf` with an accented first letter, a leading honorific, an empty `firstName`, a digit and a non-Latin name (giving `#`);
  - `lettersWithMatches` ignores the letter filter itself;
  - plain A–Z order (`byName`).
- `usePeopleListFilters`:
  - remembered values are restored;
  - `validChoice` fallbacks;
  - the page resets to 1;
  - `clearAll` empties every key;
  - a non-admin ignores a remembered `signin`.
- `LetterFilter`:
  - roving tabindex, arrows, Home and End;
  - `aria-pressed` and `aria-disabled`;
  - pressing a disabled letter does nothing.

**Hand checks in the preview:**
- Widths: 375, 768, 1280 and 2560 px.
- Light and dark.
- Swipe the chip row on a touch emulation.
- Keyboard only.
- Screen-reader names: the toolbar, chip states and the count announcement.
- Reduced motion turned on.
- Contrast with axe.

**e2e:** moved to PR C (owner, 2026-12-03), so one run covers the filters and the tours. Run only the specs that are needed, because they use the production project's daily read quota.
- One people-list spec: filters stack, Clear all works, and a teacher is redirected from the Teachers and Parents pages.
- The tour walks with axe.

**Cross-browser (with PR C):** Chromium, Firefox and WebKit through Playwright, following the dialogs test-page pattern (`playwright.dialogs.config.ts`).

**Before each handoff:** `npm test`, `npm run lint`, `npm run quality`, and `npm run build` when files are split.

## 14. Documentation to update

| Document | When | What |
|---|---|---|
| This spec | each PR | Status line and a short "as built" note |
| `docs/ISSUES_AND_GAPS.md` | PR A | A new entry for the filters, linked to #54 and #55; super_admin's empty lists (9.1); the teachers' sidebar change (P10) |
| `docs/miscellaneous-specs/FIRESTORE_READ_CACHING_CALL_SITE_INVENTORY.md` | PR A | No new reads; the photo-read effect is bounded (4.1) |
| `docs/guides/USER_GUIDE.md` | PR A | Sections 2.3 to 2.5: the new filters and Clear all; 3.2: teachers see Students only |
| `docs/project-overview/ROLE_PRIVILEGE_ANALYSIS.md` | PR A | Teachers and Parents lists hidden from and redirected for teachers |
| `docs/BACKLOG.md` | PR A | Filters in the URL, letter counts, search by email, Parents and Spectators on `PersonCell`, the optional gender rule, super_admin institution picker |
| `docs/compliance/PRIVACY_NOTICE.md`, `LEGAL_REQUIREMENTS_MATRIX.md` | PR B | Optional gender for staff, parents and spectators |
| `docs/backend/PII_SPLIT_DESIGN.md` | PR B | Gender now on every role; who can read it |
| `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md` | PR C | The four people tours |
| `CHANGELOG.md` | each PR | Unreleased bullets in plain words |

## 15. BACKLOG (deferred by decision)

- Filters kept in the page URL, so a view can be bookmarked or shared and Back and Forward work (P7).
- A count on each letter chip, for example "C (4)" (P7).
- Search that also matches email.
- An institution picker so super_admin can use the Students, Teachers and Parents lists (P8).
- A rule that checks gender values on `users` writes (section 4).
- Parents and Spectators name cells on the shared `PersonCell`.
- An Edit spectator form (name, phone, gender). Today a spectator's gender can only be set on Create Account (section 17).
- A "Prefer not to say" gender value. This would need head counts, imports, rules and seeds to learn a third value. It was considered and not chosen (P2).

## 16. As built: PR A (2026-12-03)

- **Files:**
  - `src/lib/peopleFilters.ts` holds the pure rules.
  - `src/hooks/usePeopleListFilters.ts` holds the state, persistence and pagination.
  - `src/components/PeopleFilterBar.tsx`, `src/components/LetterFilter.tsx` and `src/components/AddPersonLink.tsx` draw them.
  - `.letter-filter` and `.letter-chip` styles are in `src/index.css`.
- **Sign-in on rows:**
  - Students, Teachers and Parents rows carry the badge state (`loginState` from `loginLinkState`). `signInOf` reads it, so "sent" and "not sent" both count as "Not signed in yet".
  - Spectator rows carry the raw `mustChangePassword`.
  - Parents rows now map it, for the filter only; there is still no badge.
- **First names:**
  - Teachers rows now carry `firstName`.
  - Spectator rows (`useSpectators`) do too.
- **Which filters show:**
  - Signed in is shown when `canManage(role)` is true.
  - Gender is shown only on Students.
  - For super_admin, the new filters are hidden on Students, Teachers and Parents (P8). Search and the Class or Subject dropdown stay.
- **Small departures from section 7.2:**
  - Pressing the pressed letter again returns to All.
  - The edge fade shows only while chips are hidden past the right edge (`data-more`).
  - The row scrolls itself sideways with `scrollTo`, never `scrollIntoView`, so the page never jumps.
- **Tests:**
  - New: `peopleFilters.test.ts` (rules) and `peopleFilterBar.test.ts` (rendered toolbar and link, source checks, the redirect).
  - Re-pinned with the same checks:
    - `listFilters.test.ts`: persistence and the count moved to the hook and the bar.
    - `searchBox.test.ts`: the bar holds the box and the placeholder.
    - `spectatorPages.test.ts`: the "+" is `AddPersonLink`.
    - `routeTable.test.ts`: teachers and parents are now 'guarded'.
  - Also new: `usePeopleListFilters.test.ts`, the hook rendered once with a stubbed session store: restored choices, fallbacks to All, a class kept while classes load, hidden filters ignored, one page of rows, and Clear all forgetting every key. The setters' return to page 1 stays a source pin (no DOM in the tests).
- **Phones:** the chip row sets no `touch-action`. An earlier `pan-x` stopped a finger on the row from scrolling the page up and down or pinch-zooming; `overscroll-behavior-x: contain` alone keeps a sideways swipe inside the row.
- **Docs:** USER_GUIDE (2.3 to 2.5, 3.2) and ROLE_PRIVILEGE_ANALYSIS describe the filters and the teachers' redirect.
- **Not done in PR A:** the e2e people-list spec and the cross-browser run, moved to PR C; hand checks at 768 and 2560 px, reduced motion and axe; a signed-in check on the real pages.

## 17. As built: PR B (2026-12-03)

- **Owner answers (2026-12-03):**
  - a Gender column on Teachers, Parents and Spectators, and gender on the teacher detail page;
  - spectators get gender on Create Account only; an Edit spectator form is in BACKLOG;
  - no Firestore rule for gender values (still in BACKLOG), so nothing to deploy;
  - both seeds write gender for every role but the admin.
- **Create Account:**
  - `src/components/forms/createUser/GenderField.tsx` is the one Gender select (it keeps `id="tour-create-user-gender"`). It shows for the roles in `ROLES_WITH_GENDER` (`src/lib/createUserSchema.ts`): students, both teacher roles, parents and spectators.
  - Required for students ("Select gender"); otherwise labelled "(optional)", with the blank choice reading "Not recorded".
  - Admins (super_admin, institution_admin) get no field and no `gender` key: they are not on the people lists.
  - `createUserDocument.ts` writes `gender: values.gender ?? null` for every role in `ROLES_WITH_GENDER`. The schema is unchanged: blank is sent as `undefined`, and its student-only rule still says "Gender is required."
- **Edit forms:** `TeacherForm.tsx` and `ParentForm.tsx` share `src/lib/optionalGender.ts` (the zod field and the stored/form conversions) and `src/components/forms/OptionalGenderSelect.tsx` (a labelled select). Blank saves `null`. `profileEditDiff.ts` now audits `gender` on both.
- **Lists:** Teachers, Parents and Spectators rows carry `gender` and show a Gender column (`hidden md:table-cell`, "—" when blank). The Gender filter shows on all four lists, still hidden for super_admin on Students, Teachers and Parents (P8).
- **Teacher detail:** a "Gender: Male / Female / Not recorded" line under Phone.
- **Fixed in passing:** on Parents the Phone and Address cells were `md:table-cell` under `lg:table-cell` headers, so on tablets the cells sat under the wrong headings. They now match.
- **Head counts:** untouched. `classPopulationWriters.test.ts` now lists `TeacherForm.tsx` and `ParentForm.tsx` as exempt (staff and parent gender; head counts are students only). The guard still checks every student writer.
- **Seeds:** `seed-bulk-institution.mjs` and `seedDemoPrimaryLogic.mjs` write gender for every role but the admins. `mustChangePassword` in the demo seed is unchanged (all `false`).
- **Tests:** `optionalGender.test.ts` (new: helpers, `GenderField` per role, `OptionalGenderSelect`), new cases in `createUserSchema.test.ts`, `createUserDocument.test.ts` and `seedDemoPrimaryRoster.test.ts`; `peopleFilterBar.test.ts` re-pinned from "Gender on Students only" to Gender on all four lists, plus the column cells.
- **Reads, rules, indexes:** none added. No deploy.

## 18. As built: PR C (2026-12-03)

- **Owner answers (2026-12-03):**
  - cross-browser: a test page with no Firebase in Chromium, Firefox and WebKit, like the dialogs suite; the real-app spec runs in Chromium only;
  - tour e2e: the admin walks all four tours at 375 and 1280 px, and a teacher walks the Students tour at 375 px;
  - the button: move `lesson-plans/TourButton.tsx` to `src/components/` and share it.
- **Steps:** `src/lib/peopleTourSteps.ts` exports `PEOPLE_TOURS`, `peopleTourSteps(page, role)` and `rowTourId` (the first row on the page gets `id="tour-people-row"`). An admin gets 10 steps on Students and Teachers and 9 on Parents and Spectators; a teacher gets 8 on Students. super_admin gets a tour on Spectators only (P8).
- **Button:** shown once the list has loaded and has a row, and only where the new filters show (always on Spectators). It sits beside the heading in `PeopleFilterBar`'s new `tour` slot.
- **Targets:** ids on wrappers in `PeopleFilterBar.tsx`, so all four pages share them. `AddPersonLink.tsx` is unchanged.
- **Departure from the table in section 10:** the Add step points at the whole search row (`#tour-people-search-row`, card bottom-left) and says "The round + at the end of this row". Pointing at the + itself put the card off the left edge of a desktop screen.
- **Fixed in passing:** Skip Tour on every tour card (`TourCard.tsx`) was too faint (2.57:1, axe colour-contrast). It is now gray-600, and gray-300 in dark mode.
- **Tests:**
  - `src/lib/__tests__/peopleTourTargets.test.ts` (new): registration, the button rule, every target drawn, no routes, the steps per role.
  - `lessonPlanTourTargets.test.ts` re-pinned to the button's new path, with the same checks.
  - Test page `e2e/people/` (`npm run test:e2e:people`, port 4182): 30 made-up teachers; filters stacking, `#` and dimmed letters, the letter row's keys, the tour at 375 and 1280 px and with reduced motion, axe in light and dark, 44 px chips on touch screens. 26 tests pass in Chromium, Firefox and WebKit.
  - `e2e/34-people-lists.spec.ts` (new, Chromium, production QA institution): filters stack and Clear all on Teachers; the admin walks the four tours at 375 and 1280 px with axe on `main` on the first card; a teacher is sent away from Teachers and Parents and walks the Students tour at 375 px. All four pass.
- **Test wiring:** the main `playwright.config.ts` now ignores `people/**`, as it already ignored the dialogs and landing test pages, so `npm run test:e2e` never runs the test page without its server.
- **axe in dark mode** runs on the test page only. e2e 34 checks the real app in light mode, on `main` only.
- **Hand checks (2026-12-03, on the test page, no Firebase):**
  - At 768 and 2560 px, in light and dark, the heading and Take a tour share a row, the menus and letters fit, and every tour card stays inside the screen.
  - Keyboard only: Tab goes Take a tour, search, +, Subject, Gender, Signed in, then the letter row as one stop. Enter starts the tour. The arrow keys move through it, its buttons can be reached with Tab, and Escape ends it.
  - Accessible names: a toolbar named "Filter by first letter"; chips with `aria-pressed`, and dimmed ones named "P, no matches" with `aria-disabled`; the count is a polite live region; the + is named "Add new teacher".
  - Noticed, not changed: opening a tour leaves focus on the button, not in the card. This is how the shared `TourCard` works on every tour.
- **Fallow:** `.fallowrc.json` gains two entry points for the test page (`e2e/people/harness/main.tsx`, `playwright.people.config.ts`).
- **Noticed, not fixed:** outside `main`, axe flags the dev-only data-mode badge's select (no name; never in production builds) and a sidebar heading button in `Menu.tsx` (label-content-name-mismatch, desktop). Specs 32 to 34 check `main` only.
- **Reads, rules, indexes:** none added. The only write is the existing `toursCompleted.<name>` flag when a tour ends. No deploy.
