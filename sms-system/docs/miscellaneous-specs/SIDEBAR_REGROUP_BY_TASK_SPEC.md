# Sidebar Regroup by Task — Spec

> **Status: shipped in v2.82.0** (SMS-072, #161, merged as b73728df on 2026-12-05). The owner approved the groups, the rename and the accessibility fixes on 2026-12-05.
>
> **Follow-ups (§15) done 2026-12-05 in v2.82.1**, the pull request after SMS-072. Where they change what this spec says, a dated note sits beside the old text.
>
> **Built as specified, with three small departures:** the two `@/routes/lazyPages` imports in `Menu.tsx` stay separate, because `routePrefetch.test.ts` pins the first one; the item links' `transition-all` became `motion-safe:transition-colors`, the only property they animate; and e2e 16 now finds the Institution Profile dot by the link's id, because the dot's new `sr-only` text adds "(needs attention)" to the link's name.
>
> **Supersedes:** §12 ("Part C") of [SIDEBAR_REORGANIZATION_SPEC.md](SIDEBAR_REORGANIZATION_SPEC.md), which now points here. That spec still describes how the sidebar works (groups, collapsing, the mobile drawer).

## 1. Summary

The sidebar's groups are sorted by task. Today TIMETABLE and CURRICULUM each hold several unrelated jobs, so a teacher looking for Exams or Lesson Plans has to know which catch-all group they're in. After this change:

- the sidebar has **13 groups** with single-word names: PEOPLE, ATTENDANCE, TIMETABLE, TEACHING, ASSESSMENT, OUTCOMES, CONDUCT, REPORTS, COLLECTIVES, ADMISSIONS, ADMINISTRATION, SYSTEM and OTHER;
- the sidebar item **"Lessons" becomes "Lesson Notes"**. The page heading reads "Lesson Notes" for every role, and the Home cards read "View Lesson Notes";
- **who sees what doesn't change**: every item keeps its roles, its link and its tour id;
- **five small accessibility fixes** in the sidebar go out with it: heading contrast, toggle contrast, reduced motion, a text alternative for one dot, and a 44 px Start Tour button on phones;
- the data file stays under the 600-line lint limit because its helper functions move to a new file.

There are no Firebase changes. No rules, collections, indexes, reads or writes are added.

## 2. Why

**Two groups mix unrelated jobs:**

- TIMETABLE holds the timetable (Schedule), the school year (Terms), teaching material (Lessons) and assessment (Exams, Assignments, Rubrics).
- CURRICULUM holds the school's groups of people (Departments, Classes, Houses) alongside what is taught (Subjects, Lesson Plans).
- ADMINISTRATION mixes admissions (Registrations), the school year (Academic Calendar), account requests and data tools (Import Data, Rebuild Summaries).
- OUTCOMES mixes marks with behaviour (Feedback, Disciplinary Action).

**What other school systems do:** they usually split navigation into teaching or academics, assessment, timetable, attendance, and pastoral care or conduct. See [iSAMS academics](https://www.isams.com/platform/academics/), [iSAMS modules](https://www.isams.com/platform/mis/modules/), [IRIS Ed:gen](https://www.iris.co.uk/education/school-management-suite/iris-edgen/) and [openSIS navigation](https://help.opensis.com/portal/en/kb/articles/understanding-opensis-navigation).

**Local wording:** Jamaican schools say "register" and "timetable" ([MySchool Jamaica teacher guide](https://app.myschooljamaica.com/help/teacheronlineguide.pdf), [MoEY PEP bulletin](https://pep.moey.gov.jm/wp-content/uploads/2024/02/PRIORITY-BULLETIN-14-2024-PRIMARY-EXIT-PROFILE-–-GRADE-6-PEP-TIMETABLES-FOR-2024.pdf)), so both names stay.

**How many groups is too many:** Nielsen Norman Group's guidance on menus gives no fixed limit (the "7±2" rule doesn't apply to menus people can scan). Clear, task-based labels and grouping matter more than the count ([NN/g on menus](https://www.nngroup.com/topic/menus/)). Each role also sees only its own groups: a student sees 6 headings, a teacher 11 and an institution admin 13. Every group with two or more items can be collapsed.

## 3. Decisions (owner, 2026-12-05)

| #   | Decision                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Regroup TIMETABLE and CURRICULUM, and review every other group.                                                                                          |
| C2  | Group names are single words. OUTCOMES and OTHER keep their names.                                                                                       |
| C3  | CURRICULUM becomes **COLLECTIVES**: Departments, Classes, Houses. Houses stays here, not in a conduct group.                                             |
| C4  | New **TEACHING**: Subjects, Lesson Plans, Lesson Notes. New **ASSESSMENT**: Exams, Assignments, Rubrics. TIMETABLE keeps Schedule only.                  |
| C5  | Terms joins ADMINISTRATION, beside Academic Calendar.                                                                                                    |
| C6  | New **CONDUCT**: Feedback and Disciplinary Action, taken out of OUTCOMES.                                                                                |
| C7  | ADMINISTRATION splits three ways. **ADMISSIONS**: Registrations. **SYSTEM**: Import Data, Rebuild Summaries. ADMINISTRATION keeps the rest.              |
| C8  | The sidebar item "Lessons" is renamed **Lesson Notes**, the name the page already uses for staff.                                                        |
| C9  | Daily work comes first, in the order of §4. Items keep their current order within each group, except as listed in C4 and C5.                             |
| C10 | Who sees each item doesn't change. Every item keeps its `visible` roles and the temporary student and teacher hides.                                     |
| C11 | The Lesson Notes page heading reads **"Lesson Notes" for every role**. Today it reads "My Lessons" for students and "Lessons" for parents.               |
| C12 | The Home quick-action cards read **"View Lesson Notes"**. Today they read "View My Lessons" (students and senior teachers) and "View Lessons" (parents). |
| C13 | This spec is its own file. §12 of the reorganisation spec points here.                                                                                   |
| C14 | The build includes the regroup plus the small accessibility fixes in §10.1 (A1–A5). Bigger refactors are follow-ups (§15).                               |
| C15 | The helpers move from `sidebarNav.ts` into a new `sidebarNavHelpers.ts` so the data file stays under the 600-line limit. The limit isn't raised.         |
| C16 | The group headings and the collapse toggle get readable colours in both themes (A1, A2).                                                                 |

_Later change (2026-12-05):_ the students' and parents' Home card now reads **"Lesson Notes"**, like their other cards (Assignments, Results, My Attendance), which have no verb. The senior teacher's card keeps "View Lesson Notes", beside Manage Exams and Grade Results.

## 4. Final groups and items

Home stays first, with no heading. Then:

| Group                        | Items, in order                                                                       | Where the items were                          |
| ---------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------- |
| PEOPLE                       | Create Account, Teachers, Students, Parents, Spectators                               | unchanged                                     |
| ATTENDANCE                   | General Register, Summary Register, Subject Register, My Attendance, Child Attendance | unchanged                                     |
| TIMETABLE                    | Schedule                                                                              | TIMETABLE                                     |
| TEACHING (new)               | Subjects, Lesson Plans, Lesson Notes                                                  | CURRICULUM, CURRICULUM, TIMETABLE ("Lessons") |
| ASSESSMENT (new)             | Exams, Assignments, Rubrics                                                           | TIMETABLE                                     |
| OUTCOMES                     | Gradebook, Results, Grade Tracking                                                    | OUTCOMES                                      |
| CONDUCT (new)                | Feedback, Disciplinary Action                                                         | OUTCOMES                                      |
| REPORTS                      | Report Card Comments, Report Cards, Progress Reports, Report Builder                  | unchanged                                     |
| COLLECTIVES (was CURRICULUM) | Departments, Classes, Houses                                                          | CURRICULUM                                    |
| ADMISSIONS (new)             | Registrations                                                                         | ADMINISTRATION                                |
| ADMINISTRATION               | Academic Calendar, Terms, Backfill Classes, Audit Log, Password Requests              | ADMINISTRATION; Terms from TIMETABLE          |
| SYSTEM (new)                 | Import Data, Rebuild Summaries                                                        | ADMINISTRATION                                |
| OTHER                        | User Profile, Brand Settings, Institution Profile, Institution Info                   | unchanged                                     |

**Totals:** 42 items including Home (41 after it), the same as today. The unit test pins this count.

**What doesn't change:**

- No route changes.
- No item's `visible` roles change.
- No tour id changes. `tour-sidebar-nav-lessons` keeps its id, because nothing selects it by label. _Later change (2026-12-05): renamed to `tour-sidebar-nav-lesson-notes` (§15)._

**What each group is for**, written as a comment above `menuSections`:

| Group          | Purpose                                    |
| -------------- | ------------------------------------------ |
| PEOPLE         | Accounts and the people lists.             |
| ATTENDANCE     | Taking and reading registers.              |
| TIMETABLE      | When classes meet.                         |
| TEACHING       | What is taught and the material for it.    |
| ASSESSMENT     | Setting and marking work.                  |
| OUTCOMES       | Marks.                                     |
| CONDUCT        | Behaviour and comments on it.              |
| REPORTS        | What goes home.                            |
| COLLECTIVES    | The school's groups of students and staff. |
| ADMISSIONS     | Joining the school.                        |
| ADMINISTRATION | The school year and oversight.             |
| SYSTEM         | Data tools.                                |
| OTHER          | Your profile and the school's.             |

## 5. What each role sees

Worked out on 2026-12-05 by running the live `visible` arrays and hides through `visibleItems`. A group with nothing to show is hidden, as today. "(1)" marks a one-item group: it shows a plain heading with no collapse button (`isGroupCollapsible`).

| Role              | Groups and items                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| institution_admin | PEOPLE (all 5) · ATTENDANCE (General, Summary, Subject) · TIMETABLE (1) · TEACHING (all 3) · ASSESSMENT (all 3) · OUTCOMES (all 3) · CONDUCT (both) · REPORTS (all 4) · COLLECTIVES (all 3) · ADMISSIONS (1) · ADMINISTRATION (all 5) · SYSTEM (both) · OTHER (User Profile, Institution Profile)                                                                                                                                 |
| super_admin       | PEOPLE (all 5) · ATTENDANCE (General, Summary, Subject) · TIMETABLE (1) · TEACHING (1: Subjects) · ASSESSMENT (Exams, Assignments) · OUTCOMES (all 3) · CONDUCT (both) · REPORTS (Report Cards, Progress Reports, Report Builder) · COLLECTIVES (Departments, Classes) · ADMISSIONS (1) · ADMINISTRATION (Terms, Backfill Classes, Audit Log, Password Requests) · SYSTEM (1: Import Data) · OTHER (User Profile, Brand Settings) |
| spectator         | PEOPLE (Teachers, Students, Parents) · ATTENDANCE (General, Summary, Subject) · TIMETABLE (1) · TEACHING (all 3) · ASSESSMENT (all 3) · OUTCOMES (all 3) · CONDUCT (both) · REPORTS (all 4) · COLLECTIVES (all 3) · ADMISSIONS (1) · ADMINISTRATION (Academic Calendar, Terms, Audit Log, Password Requests) · OTHER (User Profile, Institution Info). No SYSTEM.                                                                 |
| senior_teacher    | PEOPLE (1: Students) · ATTENDANCE (General, Summary) · TIMETABLE (1) · TEACHING (Lesson Plans, Lesson Notes) · ASSESSMENT (all 3) · OUTCOMES (Gradebook, Results) · CONDUCT (both) · REPORTS (Report Cards, Progress Reports, Report Builder) · COLLECTIVES (1: Classes) · SYSTEM (1: Import Data) · OTHER (User Profile, Institution Info). No ADMISSIONS or ADMINISTRATION.                                                     |
| regular_teacher   | As senior_teacher, except ATTENDANCE (1: Subject Register) and REPORTS (Report Cards, Progress Reports).                                                                                                                                                                                                                                                                                                                          |
| student           | ATTENDANCE (1: My Attendance) · TIMETABLE (1) · TEACHING (1: Lesson Notes) · ASSESSMENT (Exams, Assignments) · OUTCOMES (1: Results) · OTHER (User Profile, Institution Info). No CONDUCT or REPORTS: their items are among the temporary student hides.                                                                                                                                                                          |
| parent            | ATTENDANCE (1: Child Attendance) · TIMETABLE (1) · TEACHING (1: Lesson Notes) · ASSESSMENT (Exams, Assignments) · OUTCOMES (1: Results) · CONDUCT (1: Disciplinary Action) · REPORTS (Report Cards, Progress Reports) · OTHER (User Profile, Institution Info)                                                                                                                                                                    |

**What each role notices:**

- **Institution admin and spectator** see the most change:
  - five new headings;
  - Terms moves next to Academic Calendar;
  - Registrations gets its own heading, which makes it easier to find during admissions;
  - the spectator has no SYSTEM group, as today.
- **Super admin:** same moves; a few one-item groups (TEACHING, SYSTEM).
- **Teachers:**
  - Lesson Plans and Lesson Notes now sit together under TEACHING;
  - Exams, Assignments and Rubrics sit together under ASSESSMENT;
  - Feedback is under CONDUCT;
  - Import Data is under SYSTEM.
- **Students and parents:**
  - "Lessons" becomes "Lesson Notes" under TEACHING;
  - Exams and Assignments move under ASSESSMENT;
  - for parents, Disciplinary Action moves from OUTCOMES to CONDUCT.

## 6. Architecture today

| Piece               | File                                                           | What it does                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data and helpers    | `src/lib/sidebarNav.ts` (628 lines, about 600 counted by lint) | `MenuItem`/`MenuSection` types; `menuSections`; `STUDENT_TEMPORARILY_HIDDEN` and `TEACHER_TEMPORARILY_HIDDEN` (keyed by label); `isItemActive`, `visibleItems`, `findActiveSectionTitle`, `isGroupCollapsible`, `groupNeedsAttention`         |
| Rendering           | `src/components/Menu.tsx` (267 lines)                          | See the list below.                                                                                                                                                                                                                           |
| Layout              | `src/scenes/(dashboard)/index.tsx`                             | Drawer below `md`; closes on route change and Escape (Escape returns focus to the menu button); desktop collapse in localStorage `sidebar-collapsed`; `<aside id="tour-sidebar" inert={isMobile && !drawerOpen}>`; `SidebarContext` for tours |
| Menu button         | `src/components/TopHeader.tsx`                                 | `md:hidden` 44 px button with `aria-expanded` and `aria-controls="tour-sidebar"`                                                                                                                                                              |
| Group state storage | `src/lib/filterPersistence.ts`                                 | sessionStorage `sms_filter_sidebar_<TITLE>`, cleared on logout by `clearAllPersistedFilters`                                                                                                                                                  |

**What `Menu.tsx` renders and runs:**

- `<nav aria-label="Main navigation">`;
- each group's open or closed state, persisted per title;
- auto-opens the group holding the current page;
- the collapsed rail (dividers and icons with `title`);
- the Lesson Plans review badge (`useLessonPlanReviewCount`) and the amber attention dots;
- `prefetchIntent` on hover and focus;
- the Start Tour button and `AppVersionTag`;
- two app-wide side effects: `useOutboxSender()` and `preloadRegisterPages()`.

**Pins on the source text** (tests that read the source as a string), which the build must keep green:

| Test                             | What it pins                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `examStudentRows.test.ts`        | Slices `sidebarNav.ts` between `export const STUDENT_TEMPORARILY_HIDDEN` and `export const TEACHER_TEMPORARILY_HIDDEN`, so both stay in that file, in that order. |
| `routePrefetch.test.ts`          | Menu's prefetch handlers, and the `menuSections` hrefs.                                                                                                           |
| `navigationGuardWiring.test.ts`  | The Start Tour `onClick`.                                                                                                                                         |
| `outboxWiring.test.ts`           | `useOutboxSender();`                                                                                                                                              |
| `registerCopiesWiring.test.ts`   | `preloadRegisterPages`                                                                                                                                            |
| `spectatorPages.test.ts:113–116` | The Lesson Notes heading ternary (changes, §8).                                                                                                                   |

_Later changes (2026-12-05, §15):_

- Every item has an `id`, and the two hide sets, the React keys and the attention dots use it instead of the label. The Institution Profile dot comes from `badge: "profileIncomplete"`, so `groupNeedsAttention` takes the set of badges flagged now, not a set of labels.
- `Menu.tsx` shares its repeated class strings (`NAV_ROW`, `NAV_ROW_IDLE`, `NAV_ICON`, `GROUP_HEADING_TEXT`, `ATTENTION_DOT`), and a `GroupHeading` component draws each group's heading.
- `useOutboxSender()` and `preloadRegisterPages()` run in the dashboard layout, not in `Menu`. The `outboxWiring` and `registerCopiesWiring` pins read the layout now.
- In the layout, `#tour-sidebar` is a `<div>`, not an `<aside>`. On a phone, opening the drawer moves focus to its first link and makes `<main>` inert; closing it by the backdrop or a link puts focus back on the menu button.

## 7. Changes, file by file

### 7.1 Source

**`src/lib/sidebarNav.ts`:**

- Rewrite `menuSections` into the 13 groups of §4, moving each item object whole, and change the label `"Lessons"` to `"Lesson Notes"`.
- Above `menuSections`, add a short comment that:
  - lists the groups and their purpose (§4);
  - says group titles are user-facing and also key the saved open/closed state and the DOM ids (`sidebar-group-<lowercase title>`), so they must stay single words;
  - states the rule that no link is a segment-prefix of a link in another group, which `findActiveSectionTitle` relies on.
- Keep both hide sets here, in order.

**New `src/lib/sidebarNavHelpers.ts`** (C15):

- Move `TEACHER_ROLES`, `isItemActive`, `visibleItems`, `findActiveSectionTitle`, `isGroupCollapsible` and `groupNeedsAttention`, about 60 lines.
- It imports the types and the hide sets from `sidebarNav.ts`. Imports go one way only: `sidebarNav.ts` doesn't import or re-export from it, which avoids an import cycle.
- The only files importing the helpers today, `Menu.tsx` and `sidebarNav.test.ts`, change their import lines.
- After the move, `sidebarNav.ts` counts about 575 lines (checked) and the helpers file about 60.

**`src/components/Menu.tsx`:**

- The fixes A1–A5 (§10.1).
- Import the helpers from `sidebarNavHelpers`.
- Keep the two `@/routes/lazyPages` imports separate: `routePrefetch.test.ts` pins the first.
- No change to state, effects, the tour button logic or the side effects.

**`src/scenes/(dashboard)/list/lesson-notes/index.tsx`:**

- `heading` becomes the constant `"Lesson Notes"`, or the `<h1>` holds the text directly.
- Delete the role ternary.
- The result count ("lesson"/"lessons") and the "Search lessons" placeholder stay: they describe the notes.

**Home cards:**

- `src/components/StudentParentQuickActions.tsx`: lines 13 and 45 become `"View Lesson Notes"`.
- `src/components/SeniorTeacherQuickActions.tsx`: line 13 becomes `"View Lesson Notes"`.

**Not changed:** `(dashboard)/index.tsx`, `TopHeader.tsx`, the routes, `useTourSteps.ts`, `.fallowrc.json`, `eslint.config.ts`, `lint/maxLinesAllowList.json`, scripts, rules and indexes.

### 7.2 Config and scripts

None.

## 8. Pre-existing logic affected

**Saved open/closed state:**

- It is keyed by group title.
- New titles (TEACHING, ASSESSMENT, CONDUCT, COLLECTIVES, ADMISSIONS, SYSTEM) have no saved value, so they start open once.
- The old `CURRICULUM` key is simply never read again, and logout clears it.
- No migration is needed.

**Auto-open of the current group** (`findActiveSectionTitle`):

- It still works, because the prefix rule holds. `/dashboard/list/lesson-notes` and `/dashboard/lesson-plans` share no segment-prefix, and both now sit in TEACHING anyway.
- The existing unit test re-checks the rule over all hrefs.

**DOM ids and e2e selectors:**

- The ids come from the lowercase title: `sidebar-group-teaching`, `-assessment`, `-conduct`, `-collectives`, `-admissions` and `-system` are new, and `-curriculum` is gone.
- e2e 16 uses these ids.

**Label-keyed logic:**

- The hide sets, `attentionFor` (Institution Profile, Lesson Plans) and React `key={item.label}` all use labels.
- None of those labels change, and "Lessons" is in none of them.

**One-item groups:**

- More groups are one-item for some roles (§5).
- `isGroupCollapsible` already gives them a plain heading with no button, so no new logic is needed.

**Lesson Notes heading:**

- `spectatorPages.test.ts` pins the ternary's first branch to prove spectators see "Lesson Notes".
- The pin moves to the new single heading, compared through `flat()` from `src/lib/__tests__/sourceText.ts`. It still proves every role, spectators included, sees "Lesson Notes".
- The guard isn't weakened.

**Collapsed desktop rail:**

- Each titled group draws a divider, so there are more dividers.
- There's no logic change. Check the look on the preview (§14).

## 9. Firebase

- **Rules, collections, indexes:** none needed.
- **Reads and writes:** none added. The sidebar is static data. Its only query, the Lesson Plans review count (`getCountFromServer` through react-query), is unchanged.
- **Spark free tier:** no effect.

## 10. Accessibility and UX

### 10.1 Fixes in this build (C14)

**A1. Group heading contrast (WCAG 1.4.3).**

- The headings are 10 px uppercase text, so they need 4.5:1.
- Today they use `text-slate-400` on white (about 2.6:1) and `dark:text-slate-600` on `slate-950` (about 2.5:1). Both fail.
- Change both the collapsible and the plain heading to `text-slate-500` (about 4.8:1 on white) and `dark:text-slate-400` (about 7:1 on `slate-950`).
- Hover goes one step stronger: `hover:text-slate-700 dark:hover:text-slate-300`.
- With 13 headings carrying the navigation, readable headings matter more than before.

**A2. Collapse toggle in dark mode (WCAG 1.4.11).**

- The desktop collapse toggle's icon uses `dark:text-slate-600`, which is below the 3:1 needed for controls.
- Change it to `dark:text-slate-400`.

**A3. Reduced motion (WCAG 2.3.3, `prefers-reduced-motion`).**

- Prefix with `motion-safe:`:
  - the chevron's `transition-transform`;
  - the item links' `transition-all`;
  - the icon's `group-hover:scale-105` (on the links and on the Start Tour button).
- The global backstop in `src/index.css` already shortens durations to near zero, but the hover scale still applies. With `motion-safe:` the scale and transitions aren't applied at all when the user asks for reduced motion.
- The rotated chevron (open or closed state) stays: it shows state, not motion.

**A4. Text for the Institution Profile dot (WCAG 1.1.1).**

- The amber dot beside **Institution Profile** has no text alternative.
- Give it the same meaning as the group-heading dot: an `sr-only` "(needs attention)" next to it, with the dot itself `aria-hidden`.

**A5. Start Tour button size on phones (WCAG 2.5.8; 44 px house rule).**

- The drawer's links and headings are `min-h-11` (44 px) on phones, but the Start Tour button isn't.
- Add `min-h-11` when `mobile`, as the links do.

### 10.2 Already right (keep)

- **APG disclosure navigation pattern:** each collapsible heading is a real `<button>` inside an `<h2>`, with `aria-expanded` and `aria-controls`. There is no `menu` or `menuitem` role, which the pattern warns against for site navigation ([APG disclosure navigation](https://www.w3.org/WAI/ARIA/apg/example-index/disclosure/disclosure-navigation.html), [APG disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure)).
- **Current page:** NavLink sets `aria-current="page"`, and the group holding the current page opens itself.
- **Collapsed lists** stay mounted with `hidden`, so `aria-controls` always resolves and hidden links leave the tab order.
- **Closed drawer:** it is `inert`, so it's out of the tab order and the accessibility tree.
- **Escape** closes the drawer and returns focus to the menu button.
- **Phone targets:** links and headings are 44 px (checked by e2e 16). On desktop, links (32 px or more) and headings meet the 24 px minimum or its spacing exception ([WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- **Focus ring:** the browser's default focus ring shows, since Tailwind v4's preflight doesn't remove it. Check it in both themes on the preview (§14).
- **Review badge:** shows an `sr-only` "(N to review)".
- **Group dot:** has `role="img"` and "Needs attention".

### 10.3 UX notes

- **Length:** the institution admin's rail grows from 8 to 13 headings, with the same 42 items. Collapsing a group is remembered for the tab session, so an admin can fold away groups they rarely use.
- **Order:** daily work first (people, registers, timetable, teaching, assessment, marks, conduct, reports), then set-up and system groups.
- **One-item groups** read as a label and don't add a click.
- **Phones and tablets:** the drawer is `w-72 max-w-[85vw]` and scrolls. Nothing in the layout changes. More headings mean a little more scrolling for admins, which is what collapsing is for.
- **Gestures:** none are added. The drawer opens from the menu button and closes on the backdrop, Escape or navigation, as today.
- **Scaling from phones to TVs:**
  - text and spacing use fixed px or rem sizes, so they grow with browser zoom and TV scaling;
  - the desktop rail keeps its `md:w-60` / `md:w-14` widths;
  - no viewport-unit text is involved.
- **Skeleton loaders:** not needed. The sidebar draws from static data at once, and the review badge appears only when its count is above 0, so nothing moves while it loads.
- **Dark mode:** all new colours are paired light and dark values (A1, A2).

## 11. Tests

### 11.1 Unit (run with `npm test`)

**`src/lib/__tests__/sidebarNav.test.ts`:**

- the group order (13 titles after Home);
- each group's items;
- the total of 42;
- the per-role table (§5), with "Lessons" changed to "Lesson Notes";
- the `TITLES` list;
- the `findActiveSectionTitle` cases (CURRICULUM and TIMETABLE routes now land in TEACHING, ASSESSMENT, COLLECTIVES or ADMINISTRATION);
- the `isGroupCollapsible` cases;
- the helper imports, which now come from `../sidebarNavHelpers`.

**`src/lib/__tests__/spectatorPages.test.ts`:** the heading pin (§8).

No test should need its guard loosened.

### 11.2 End-to-end (production Firebase; run only these, with the owner's agreement)

| Spec                             | Change                                                                                                                                                                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/16-sidebar.spec.ts`         | The group slugs it lists. `curriculum` becomes `collectives`, or `teaching` where it tests Lesson Plans. A teacher's one-item groups. The parent's Disciplinary Action is now in `conduct`. Exams and Assignments are in `assessment`. |
| `e2e/09-lesson-notes.spec.ts`    | The link name "Lesson Notes". The heading "Lesson Notes" where it expected "My Lessons" or "Lessons". The Home card "View Lesson Notes".                                                                                               |
| `e2e/lesson-notes-ui-support.ts` | `openLessonsViaSidebar` clicks "Lesson Notes". It may be renamed `openLessonNotesViaSidebar`.                                                                                                                                          |
| `e2e/14-audit-activity.spec.ts`  | The link name.                                                                                                                                                                                                                         |
| `e2e/12-student-mobile.spec.ts`  | `SHOWN_FOR_STUDENT` lists "Lesson Notes".                                                                                                                                                                                              |

`e2e/33-lesson-plans.spec.ts` uses "Lesson Plans" and needs no change.

### 11.3 The rest of the handoff

Run `npm run lint` (confirms the line limit), `npm run quality`, and `npm run build` (a new file is added).

## 12. Docs and in-code comments

**In code:** the group-purpose comment above `menuSections` (§7.1), and a one-line header comment in `sidebarNavHelpers.ts` saying these are the pure helpers for `menuSections`.

**Docs to update in the build PR:**

| Doc                                                       | Change                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/guides/USER_GUIDE.md`                               | The navigation line (~100) lists the 13 groups. About 50 "(under **X**)" lines move to their new group: 14 TIMETABLE, 6 CURRICULUM, 6 OUTCOMES (Feedback), 4 ADMINISTRATION. "click **Lessons**" (385, 739, 896, 994) becomes "click **Lesson Notes**". "**Lessons** has a Subject menu" (246). The Home card names "View My Lessons" and "View Lessons" (896, 994). |
| `docs/guides/DEMO_TESTING_GUIDE.md`                       | Paths for Houses (COLLECTIVES), Registrations (ADMISSIONS), Import Data (SYSTEM) and Terms (ADMINISTRATION).                                                                                                                                                                                                                                                         |
| `docs/miscellaneous-specs/LESSON_NOTES_FEATURE_SPEC.md`   | The sidebar label and the per-role headings (~260).                                                                                                                                                                                                                                                                                                                  |
| `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md:254`   | "Lessons NavLink" becomes "Lesson Notes NavLink"; the id is unchanged.                                                                                                                                                                                                                                                                                               |
| `docs/ISSUES_AND_GAPS.md:945`                             | "("Lessons" in the sidebar)" is no longer true.                                                                                                                                                                                                                                                                                                                      |
| `docs/miscellaneous-specs/SPECTATOR_ROLE_SPEC.md`         | Only if it names the old headings or groups.                                                                                                                                                                                                                                                                                                                         |
| `docs/miscellaneous-specs/SIDEBAR_REORGANIZATION_SPEC.md` | A dated "shipped" note pointing here.                                                                                                                                                                                                                                                                                                                                |
| This spec                                                 | The status changes to shipped, with the version.                                                                                                                                                                                                                                                                                                                     |
| `CHANGELOG.md`                                            | Bullets under Unreleased (§13). Don't format this file.                                                                                                                                                                                                                                                                                                              |

## 13. Versioning and CHANGELOG

**Bump:** **minor**. This is a visible reorganisation and a rename (`docs/VERSIONING.md`). The owner confirms before the bump.

**Proposed CHANGELOG bullets:**

- **Changed:** The sidebar is grouped by task: Teaching, Assessment, Conduct, Collectives, Admissions and System join the existing groups, and Terms moves beside the Academic Calendar.
- **Changed:** "Lessons" is now **Lesson Notes** everywhere: in the sidebar, on the page heading and on the Home cards.
- **Fixed:** Sidebar group headings are easier to read in light and dark mode, and the sidebar's hover effects stay still when your device asks for reduced motion.

**PR title:** `SMS-072 | Feature Enhancement: Sidebar Regroup by Task`. Check the next number with `gh pr list` first.

## 14. Rollout and the preview check

- **No deploys:** no `firebase deploy`, scripts, environment variables or feature flags.
- **Saved group state:** users with saved group states see the new groups open once (§8).
- **Owner check on the Vercel preview**, before merge:
  - as a teacher: the groups, TEACHING and ASSESSMENT, and Lesson Notes opening its group;
  - the collapsed desktop rail;
  - the phone drawer;
  - heading contrast in light and dark mode;
  - the focus ring when tabbing through the sidebar;
  - with "reduce motion" on in the OS, hovering items doesn't scale the icons;
  - optionally, as a student or parent: Lesson Notes, the page heading and the Home card.

## 15. Follow-ups (not in this build)

All done on 2026-12-05 in v2.82.1, except the `<dialog>` drawer, which the owner turned down.

- **Key items by `id` or `href`, not label:** the hide sets, `attentionFor` and React keys all use labels. The Institution Profile dot could use the `badge` field like Lesson Plans. _Done:_ every item has an `id` (five were added); the hides, keys and dots use it, and the Institution Profile dot uses `badge: "profileIncomplete"`.
- **Shared class strings in `Menu.tsx`:** the link class string is repeated by the Start Tour button, the two heading class strings are near-duplicates, and the amber dot class appears three times. _Done:_ shared constants and a `GroupHeading` component; the rendered classes are unchanged.
- **Move app-wide side effects out of `Menu`:** `useOutboxSender()` and `preloadRegisterPages()` belong in the dashboard layout. Each has a pin test to move with it. _Done,_ pins moved.
- **Drawer focus:**
  - move focus into the drawer when it opens; _done;_
  - return focus to the menu button after a backdrop tap or route change; _done;_ the page behind is also inert while the drawer is open;
  - consider a native `<dialog>` drawer to match `DialogShell`. _Not done:_ the owner chose focus handling and an inert page instead.
- **Landmarks:** the `<aside>` around the `<nav>` has no label. Label it or drop the extra landmark. _Done:_ it is a `<div>`, so the `<nav>` is the one landmark.
- **Tour id:** `tour-sidebar-nav-lessons` could become `tour-sidebar-nav-lesson-notes`. This is optional, with docs and e2e updated together. _Done._
- **User Guide wording:** _Done before the PR:_ the guide now says **Create Account**, the item's name, in all 4 places that said **Create User**.

## 16. Sources

- W3C APG, [Disclosure navigation menu example](https://www.w3.org/WAI/ARIA/apg/example-index/disclosure/disclosure-navigation.html) and [Disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure).
- W3C, [Understanding SC 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [What's new in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/) (including 2.4.11 Focus Not Obscured).
- WCAG 2.2 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast, 1.1.1 Non-text Content, 2.3.3 Animation from Interactions. Contrast figures use Tailwind's slate palette.
- Nielsen Norman Group, [Menus](https://www.nngroup.com/topic/menus/).
- School systems: [iSAMS academics](https://www.isams.com/platform/academics/), [iSAMS modules](https://www.isams.com/platform/mis/modules/), [IRIS Ed:gen](https://www.iris.co.uk/education/school-management-suite/iris-edgen/), [openSIS navigation](https://help.opensis.com/portal/en/kb/articles/understanding-opensis-navigation).
- Local wording: [MySchool Jamaica teacher guide](https://app.myschooljamaica.com/help/teacheronlineguide.pdf), [MoEY PEP bulletin](https://pep.moey.gov.jm/wp-content/uploads/2024/02/PRIORITY-BULLETIN-14-2024-PRIMARY-EXIT-PROFILE-–-GRADE-6-PEP-TIMETABLES-FOR-2024.pdf).
