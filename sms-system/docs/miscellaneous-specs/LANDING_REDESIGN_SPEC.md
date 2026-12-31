# Landing Page Redesign: Spec

> **Status (2026-12-30): approved and merged in SMS-174 (2026-12-29). LR-A (clean-up) built in SMS-175; LR-B1 (typography) built in SMS-176; LR-B2 (colour and shape) built in SMS-177; LR-C1 (motion) built in SMS-178; LR-C2 (layout) built in SMS-179; LR-D1a (live register and launch guard) built in SMS-181; LR-D1b (workflow cards) built in SMS-182; LR-D2a (Import) built in SMS-183; LR-D2b (Everything included) built in SMS-184; LR-D3a (FAQ) built in SMS-185; LR-D3b (Who it's for) built for SMS-186; LR-E not started.** Written against app v2.135.1 (`246e54ee`). The owner set the brief on 2026-12-27 and answered every decision, LR1 to LR33 (section 2), the same day; LR22 to LR33 came from four reviews of this spec against the code, the principles documents and OWASP ASVS (section 18). LR34 came from the pre-PR review of LR-A, LR35 from planning LR-B, LR36 from planning LR-B2 and LR37 from planning LR-C (all 2026-12-29), LR38 from planning LR-C2, LR39 from planning LR-D1, LR40 from planning LR-D1b, LR41 from planning LR-D2, LR42 from planning LR-D2b and LR43 from planning LR-D3 (all 2026-12-30), and LR44 from planning and capturing LR-D3b (all 2026-12-30). Still open: the owner's approval of the rest of the new copy for LR-D (section 15).
>
> **Scope of this document:** the second version of the public landing page at `/`. It covers typography, colour, layout, motion and new sections; the code, test and doc changes; accessibility, browsers and devices; security and privacy; and the order of the pull requests. The page stays off in production throughout. How the page is built, served and gated is in [`LANDING_PAGE_SPEC.md`](LANDING_PAGE_SPEC.md) and does not change here.

## 1. Context

The landing page shipped in v2.64.0 (SMS-038), turned off in production. Before launch, the owner wants a stronger design. Two sites were studied on 2026-12-27 in Chrome, at desktop width (1280px), iPhone SE (375px) and iPad Mini (768px). Every section was scrolled slowly and every control hovered:

- **solutions.genr83d.com**: the operator's own site. It is used for **inspiration only**; the landing page must not look like it (LR3).
- **coderabbit.ai**: a product site whose feature-showcase patterns are worth adapting.

The current page was reviewed against [`../DESIGN_PRINCIPLES.md`](../DESIGN_PRINCIPLES.md), [`../ENGINEERING_PRINCIPLES.md`](../ENGINEERING_PRINCIPLES.md) and [`../SECURITY_PRINCIPLES.md`](../SECURITY_PRINCIPLES.md).

### 1.1 What the current page does well (kept)

| Strength | Where |
|---|---|
| Complete HTML before any JavaScript runs (prerendered); enhancements only under `html.js` | `scripts/landingBuild.mjs`, `public/landing-boot.js` |
| No Firebase, router, query client or app shell on the page, enforced by a test | `src/landing/__tests__/landingBoundaries.test.ts` |
| Motion in CSS, each effect behind `prefers-reduced-motion: no-preference`, plus a final backstop rule | `src/landing/landing-motion.css` (in `landing.css` until LR-B1) |
| Light and dark screenshots at three widths, only one twin ever downloaded | `components/Screenshot.tsx` |
| All copy in one place, apart from layout | `src/landing/content.ts` (split into `content/` in LR-D1, 12) |
| Proportional sizing to 4K and TV screens (rem plus a growing root size) | `landing.css` `html { font-size }` |
| WCAG 2.2 AA checked with axe in Chromium, Firefox and WebKit | `e2e/landing/structure.spec.ts` and `contrast.spec.ts` |

### 1.2 Problems found

| # | Problem | Where | Effect |
|---|---|---|---|
| P1 | Scroll-linked animations set no `animation-duration`. MDN, and the write-ups of the Firefox 159 release (27 Oct 2026, which turned scroll-driven animations on), say Firefox needs a non-zero one. Checked in LR-A (2026-12-29) with Playwright 1.66: Firefox 162.0.1, like Chromium 161 and WebKit 27.2, already played the hero shrink and the reveals without it (computed duration `auto`), so this was not a live bug. The `1ms` was kept as a guard for engines that need it (owner), changes nothing in the three engines (pixel diff), and an e2e test now checks the duration and that the hero shrinks. | `landing.css`: `.ld-hero-card`, `.ld-reveal`, `.ld-cta-zoom` | In Firefox 159 or later, the effects may not play, or the hero may sit shrunk. |
| P2 | The dark colour set is written out twice (for `.dark`, and for the device setting without JavaScript). | `landing.css` lines 115 to 168 | About 50 duplicated lines that must be kept identical by hand. Fix: a unit test that fails when the two blocks differ (LR14 rules out `light-dark()`). **Fixed in LR-A.** |
| P3 | Background gradients and glows are inline `style` attributes, and so are the headings' optical size (`fontVariationSettings`) and the step cards' sticky offsets (`top`). | `Hero.tsx`, `CtaBand.tsx`, `PrivacyBand.tsx`, `Headings.tsx`, `StepCards.tsx` | A strict Content-Security-Policy would need `style-src-attr 'unsafe-inline'`. **Fixed in LR-A.** |
| P4 | The same pill-button class strings are repeated. | `Hero.tsx`, `Header.tsx` (twice), `CtaBand.tsx`, `BottomBar.tsx` | Five copies to keep in step; Fallow duplication. **Fixed in LR-A.** |
| P5 | The light and dark image twins are written out twice. | `Screenshot.tsx`, `PhoneShot` in `DeviceFrame.tsx` | Duplication. **Fixed in LR-A.** |
| P6 | One 168-line file holds three layouts, and the list is always a tab stop, even on desktop where it does not scroll (BACKLOG, Accessibility). | `FeatureStory.tsx` | Hard to change; an empty tab stop on desktop. **Fixed in LR-A:** the list is a tab stop only in the swipe layout, which now needs JavaScript (LR34), so without it touch phones get the stacked blocks. |
| P7 | Four font families (about 167 KB) where two suffice. Plus Jakarta Sans has tabular figures (`tnum`, checked 2026-12-27), so Manrope's only job is covered. | `src/landing/assets/fonts/` | About 73 KB and two requests that are not needed; a looser type voice. |
| P8 | The step cards reuse screenshots the feature story already shows (dashboard, report cards, attendance). | `content.ts` `steps` | Repetition; the cards look like the features again. |
| P9 | The root size uses `vw`; the owner prefers `dvw` (BACKLOG, "Dialog and page sizes in dvw"). | `landing.css` `html { font-size }` | Inconsistent with the signed-out pages. **Fixed in LR-A.** |

### 1.3 Principles and standards (LR33)

The three principles documents bind the dashboard and the sign-in pages; `DESIGN_PRINCIPLES.md` leaves the landing page to its own spec. This section says where the redesign follows them anyway, where it differs on purpose, and which parts of OWASP ASVS 5.0 apply.

**Followed:**

| Document | What the redesign follows | Where |
|---|---|---|
| `DESIGN_PRINCIPLES.md` | WCAG 2.2 AA plus the chosen AAA items (44px touch targets, a 2px focus ring at 3:1, no motion under reduced motion); reflow at 320px and 400% zoom; text spacing (1.4.12); nothing under 12px, mock text included; alt text, semantic HTML, full keyboard patterns; screen-reader checks; dates like "3 Apr 2027"; "sign in" wording; the Core Web Vitals budget (LCP, INP, CLS); `prefers-contrast: more` | 5.2, 6.5, 7, 8, 11, 14 |
| `ENGINEERING_PRINCIPLES.md` | One responsibility per file and the 600-line cap (`content.ts` and `landing.css` splits); DRY (one token per colour, mark labels from the app, the feature index's drift test); errors never blank the page (7.9); `rem`, `dvw` and `px` only for hairlines and shadows; the no-JavaScript baseline; no new runtime dependency | 7.3, 7.7, 7.9, 12 |
| `SECURITY_PRINCIPLES.md` | Minimise the attack surface (no new origins, scripts or runtime packages); third-party trust (self-hosted fonts, no analytics); encode output (all copy rendered as React text: no `dangerouslySetInnerHTML`, no inline scripts); fictional data only; public docs state targets, not weaknesses | 10 |

**Different on purpose:**

- **Warm neutrals and gold, not slate and the school's brand colour.** The landing page carries the product's own identity, not a school's, so the "neutrals are slate" and "brand colour is the school's" rules do not fit it (6.1).
- **Two self-hosted web fonts,** where the dashboard uses the system stack: the page's voice depends on them, and they are about 95 KB, preloaded and under the performance budget (5.1, 11).
- **Longer motion** than the dashboard's ~150 ms: page-scale effects run 0.25 to 0.7 s, and every one is off under reduced motion (6.3).
- **`title` only on icon-only controls.** The page has few controls, and every one with text already shows its name; icon-only ones carry a `title` equal to their name: the theme toggle's options already do, and the swipe buttons gain one in LR-A, when they move into `SwipeControls.tsx`.

**OWASP ASVS 5.0, Level 2 (the project's target).** For a static page with no input, sign-in or API, the chapters that apply are:

- **V3 Web Frontend Security:**
  - 3.4 headers: `vercel.json` already sends `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Strict-Transport-Security` and a report-only CSP on every path. ASVS 3.4.3 moves a CSP from report-only to enforced; the landing page is made ready for that and tested under it (LR31, 10);
  - 3.6 external resource integrity: not needed, since every script, style, font and image is same-origin;
  - links to other sites keep `noopener noreferrer` (`OutsideLink`).
- **V1 Encoding and Sanitization:** React escapes all copy; nothing injects HTML.
- **V12 Secure Communication:** HTTPS with HSTS, from Vercel and `vercel.json`.
- **V13 Configuration:** no developer notes in the shipped page: `landingBuild.mjs` strips HTML comments, and the `OWNER REVIEW` and `UNSHIPPED` markers live only in source comments (7.8).
- **V14 Data Protection:** `landing-boot.js` reads only the *name* of the sign-in key; the page stores only the theme choice and collects no personal data.
- **V15 Secure Coding and Architecture:** no new runtime packages; the lockfile and the daily dependency workflow cover the Playwright update.

The other chapters (validation, APIs, files, authentication, sessions, authorization, tokens, OAuth, cryptography, logging, WebRTC) have nothing on this page to apply to.

## 2. Decisions

| # | Decision | Status |
|---|---|---|
| LR1 | **Gate unchanged.** On in local `.env` files and on any Vercel Preview where `VITE_LANDING_ENABLED=true`; unset in Production. No code in this spec touches the gate, `landing-boot.js`, `sw.ts`, `vercel.json` or the `noindex` meta. `landingBuild.mjs` changes only to add the launch gate (LR19, 7.8). | Owner, 2026-12-27 |
| LR2 | **Identity is open,** judged on merit: name, palette, fonts and type scale may change, with reasons given here. | Owner, 2026-12-27 |
| LR3 | **GENR8-3D's site is inspiration only.** No visible resemblance: not its fonts (Geist, Instrument Serif); not its sans headline with one italic serif word; not its mono eyebrows, giant footer wordmark, marquee or near-black palette. | Owner, 2026-12-27 |
| LR4 | Phone and tablet layouts of both reference sites were studied, and their weak points (section 3.3) are avoided. | Owner, 2026-12-27 |
| LR5 | **CSS-first motion; no motion library.** No GSAP, Lenis or similar. CSS scroll-driven animation is now in every major engine (Chrome 115, Safari 26, Firefox 159), and `ENGINEERING_PRINCIPLES.md` section 15 prefers the platform. | Owner, 2026-12-27 |
| LR6 | **Two font families:** Fraunces (display) and Plus Jakarta Sans (interface, body and numbers). Inter and Manrope are removed. | Owner, 2026-12-27 |
| LR7 | **A reworked palette:** stay close to today's navy, but warmer (section 6.1). | Owner, 2026-12-27 |
| LR8 | **Name stays "Scholarch"** as the working name (one constant, `PRODUCT_NAME`). The redesign does not depend on it. | Owner, 2026-12-27 |
| LR9 | Add the **"Who it's for" role switcher** (section 7.1). | Owner, 2026-12-27 |
| LR10 | Add a **FAQ** on native `<details>`, **without pricing** (section 7.2). | Owner, 2026-12-27 |
| LR11 | Add a **live register**: an animated HTML copy of register marking, in its own section, playing once with a Replay button, with a phone-sized version (section 7.3). | Owner, 2026-12-27 |
| LR12 | **Section highlighting** in the header menu while scrolling (section 7.4). | Owner, 2026-12-27 |
| LR13 | New screenshots (step crops, four roles, the live register's reference) are captured by Claude in the owner's Chrome on the demo school; the owner picks each role in the role picker. | Owner, 2026-12-27 |
| LR14 | **Dark theme kept on Safari 16.4–17.4.** So `light-dark()` is not used; the two dark blocks stay, guarded by a test (P2, section 9). | Owner, 2026-12-27 |
| LR15 | **Theme-switch cross-fade** with View Transitions where supported; instant elsewhere and under reduced motion. | Owner, 2026-12-27 |
| LR16 | **Palette A, "Navy and gold"**, with the subtle warm light surface and the deep navy dark surface; gold only on dark areas and as small marks; softer corners and tinted shadows (6.1, 6.4). | Owner, 2026-12-27 |
| LR17 | **Workflow cards**, an extra section after the feature story: 5 expanding cards, left to right, so the row reads as the flow **Plan → Assignments → Exams → Gradebook → Report cards**. Visitor-driven: no auto-rotation; a card opens on click, tap or keys, never on hover (section 7.5). | Owner, 2026-12-27 |
| LR18 | **The workflow cards show HTML mini-mocks, not screenshots**: simplified slices of each page in the landing palette with made-up data, a flow connector along the row, a "Feeds into → …" line in each open card, and a short animation played once (under 2 s) when a card opens. Real screenshots stay elsewhere on the page (7.5). | Owner, 2026-12-27 |
| LR19 | **Lesson Notes → Assignments is described as working before it ships** (make an assignment from a note, and attach notes to any assignment). The copy carries an `UNSHIPPED` marker that stops a production build (7.8). The app feature gets its own spec after the landing PRs. | Owner, 2026-12-27 |
| LR20 | **"Everything included"**: a compact list of every user-facing feature, grouped like the app's sidebar. Left out: Backfill Classes, Rebuild Summaries, Spectators and Password Requests (7.7). | Owner, 2026-12-27 |
| LR21 | **Import Data as a key selling point**: its own section, led by switching ("Bring your records with you"), spreadsheets or the current system first, paper second, ongoing uploads last; six target tiles and a template → check → save mini-mock; also in the hero trust strip and the FAQ. No promise of help with the move; no time or volume figures (7.6). | Owner, 2026-12-27 |
| LR22 | **Playwright updated in LR-A** from 1.63 to 1.66 (Firefox 162), so Firefox e2e checks that the scroll effects play and confirms P1 (13). | Owner, 2026-12-27 |
| LR23 | **Imports are described as "checked before saving"**, never "all or nothing": every row is checked first, and nothing is saved until every row passes. The app saves in batches of 450 after the check, and a failed batch does not undo earlier ones (`spreadsheetImport.ts`, `chunkedBatchWrite`), so "all or nothing" would not be true (7.2, 7.6). | Owner, 2026-12-27 |
| LR24 | **Everything included, refined:** also leave out Home, User Profile, Institution Info and Brand Settings; My Attendance and Child Attendance become one item, "Attendance at home", worded so students see their own record and parents see each child's; Institution Profile is listed as "School profile"; no role tags, but every line is true for the roles that have it (7.7). | Owner, 2026-12-27 |
| LR25 | **High contrast in LR-B:** a `prefers-contrast: more` block and `forced-colors: active` rules (6.5). | Owner, 2026-12-27 |
| LR26 | **Phone headline stays 2.75rem** (44px at 375px), as today; the hero scales to 4.75rem at 1440px (5.2). | Owner, 2026-12-27 |
| LR27 | **Section highlighting lights only the five linked sections.** On a section with no menu link, no link is current (7.4). | Owner, 2026-12-27 |
| LR28 | **BACKLOG items close in the PR that does the work:** "Feature list tab stop on desktop" and the landing part of "Dialog and page sizes in dvw" in LR-A, with the launch checklist's tab-stop line ticked there too (16, 17). | Owner, 2026-12-27 |
| LR29 | **Performance budget:** each code PR records Lighthouse mobile LCP and CLS, and INP from the new controls; the targets are those of `DESIGN_PRINCIPLES.md` §8: LCP 2.5 s or less, INP 200 ms or less, CLS 0.1 or less. If the headline rise or the lazy hero screenshot breaks LCP, the rise starts partly visible and the hero's twin for the current theme loads eagerly (11). | Owner, 2026-12-27 |
| LR30 | **Review history is kept in full** as an audit trail; an entry a later review changed is marked "superseded" (18). | Owner, 2026-12-27 |
| LR31 | **Ready for an enforced CSP, and tested:** the landing page runs under a strict policy with no `'unsafe-inline'` for scripts or styles, and an e2e test fails on any violation. Enforcing the policy stays a separate security change; `vercel.json` is untouched (LR1, 10). | Owner, 2026-12-27 |
| LR32 | **The live register imports the mark letters and names** from `src/lib/attendanceStates.ts` (a pure file with no imports), so there is one source (ENGINEERING_PRINCIPLES.md §6); the boundaries test lists it as allowed (7.3). | Owner, 2026-12-27 |
| LR33 | **A "Principles and standards" section** records where the page follows the design, engineering and security principles, where it differs and why, and which ASVS chapters apply (1.3). | Owner, 2026-12-27 |
| LR34 | **The swipe strip needs JavaScript.** Without it, touch phones get the stacked blocks, as every other enhancement turns on under `html.js` only (`LANDING_PAGE_SPEC.md`). The list's tab stop is set by JavaScript in the swipe layout, so a strip without JavaScript could not be scrolled by keyboard (WCAG 2.1.1). Found in the pre-PR review of LR-A. | Owner, 2026-12-29 |
| LR35 | **LR-B is split in two.** LR-B1 is typography: the motion rules move to `landing-motion.css`, two font families, the fluid type scale, `text-wrap` and eyebrows (5.1, 5.2). LR-B2 is colour and shape: palette A and its ramps, the token map, corners, shadows and high contrast (6.1, 6.4, 6.5); it starts with a swatch page of every new value and its contrast ratios for the owner's approval. Two smaller PRs are easier to review and to check by eye. | Owner, 2026-12-29 |
| LR36 | **LR-B2's details.** The high-contrast rules go in their own `landing-contrast.css`, loaded last. A unit test checks every token text and ring pair for contrast. Light areas get the two gold marks: a short rule under each section heading and gold step badges in place of the large faded numbers. The hero's shrink corner joins the scale (`--radius-lg`, 1.5rem, was 3rem). The approved swatch page and its build scripts are kept, with the 2026-12-27 palette pages, in `internal/regarding-landing-redesign/` (not committed). | Owner, 2026-12-29 |
| LR37 | **LR-C is split in two, and LR-C1's details.** LR-C1 is motion (6.3, without the step visuals) and the LCP fix; LR-C2 is the container queries and the three step pictures (6.2), which need new screenshots (LR13) and the owner's approval of the step copy. In LR-C1: `landing-boot.js` preloads the current theme's hero picture (section 11); the feature rail is visual only, and the feature titles are the links; the header lights the three links it has today (Features, How it works, Privacy), and LR-D's links join without more code. | Owner, 2026-12-29 |
| LR38 | **LR-C2's pictures and copy.** The step crops are captured by a script in a separate Playwright window on the public demo school (`internal/regarding-landing-redesign/lr-c2-steps/`, gitignored), not in the owner's Chrome: the owner picks Administrator in its role picker and presses F9 on each page; the script saves the window in both themes, and a second script cuts the 4:3 crops and writes the WebP files. The crops sit in a plain rounded frame, not a laptop. The step copy is approved: step 2 drops the sign-in email promise and says students can come from a spreadsheet; steps 1 and 3 are unchanged. | Owner, 2026-12-30 |
| LR39 | **LR-D1 is split in two, and the live register's details.** LR-D1a is the `content/` split, the launch guard (7.8), the shared mini-mock pieces and the live register with its error boundary; LR-D1b is the workflow cards, their mocks, the first `UNSHIPPED` marker and the Workflows link. Until D1b, the register sits right after the feature story. The register copies the LR-C2 capture of the demo school's register (`internal/regarding-landing-redesign/lr-c2-steps/raw/step-register-*.png`), with no new capture. It has **no totals line**: the app's register has none, so the mock shows the class's head-count instead, as the app does. Its mark colours are landing tokens that follow the app's hues (`--att-*`), each letter at 4.5:1 or more. The register copy is approved: eyebrow "Attendance", heading "Mark a register in a few taps", and "Fill a session with Present, change the few who are absent, late or sick, then save."; nothing about saving offline, which the owner switches on per school. | Owner, 2026-12-30 |
| LR40 | **LR-D1b's details.** The menu adds Workflows and keeps How it works for now (Features, Workflows, How it works, Privacy); How it works gives its place up when Import or FAQ needs it. The five mocks are copied from the app's code, with invented data and the live register's students, with no capture session. The Assignments card says "Fifteen types … plus Other" (the app has sixteen labels, one of them Other). The prerendered cards are all open, so they read without JavaScript; with it, CSS shows only the first from the first paint and the state takes over after hydration. The last card ends with "download each report card as a PDF" instead of a "Feeds into" line. The card copy is approved; its only marker is the `UNSHIPPED` line for lesson notes into assignments (LR19). | Owner, 2026-12-30 |
| LR41 | **LR-D2 is split in two, and the Import section's details.** LR-D2a is the Import section (7.6), LR-D2b Everything included (7.7). The menu swaps How it works for Import (Features, Workflows, Import, Privacy). The mock is a Gradebook import that reuses the workflow cards' Gradebook (Science, Grade 4B, Term 2, the Quiz column out of 10). It uses the app's real score check ("Row 4: score (17) exceeds max score (10) for column "Quiz"") instead of the spec's "Unknown class: 4C", which the app never shows. It keeps the app's wording but writes the plurals out ("1 row has errors", not "1 row(s) have errors"). Only administrators import students (`TARGET_ALLOWED_ROLES`), so the copy says "your office or your teachers" and never that teachers add students. The copy was approved with the plan. | Owner, 2026-12-30 |
| LR42 | **LR-D2b's details.** Everything included comes right after Import, before How it works, with no menu link. On desktop (64rem and wider) the groups sit open in three columns; below that each group is a native `<details>`, closed once JavaScript runs, and all open without it. The list holds the sidebar's pages only, so the drift test can check all of it. Each group's name and count sit in its summary, with a visually hidden `h3` before the group, because a heading inside a summary loses its meaning to screen readers. A first-paint rule shows the groups closed on phones until the script takes over, as the workflow cards do. The 34 lines and the section's heading were checked against the app and approved with the plan. LR-D2b also splits `landing.css`, which this section's rules would have taken past the 600-line cap (589 lines to 624, counted as ESLint counts): the drawn sections' styles move to `landing-sections.css`. From the pre-PR review: the columns are fixed wrappers, so closing a group on desktop moves no other; a group find-in-page opens counts as the visitor's; and a unit test holds every landing stylesheet to the cap, because ESLint does not read CSS. | Owner, 2026-12-30 |
| LR43 | **LR-D3 is split in two, and the FAQ's details.** LR-D3a is the FAQ (7.2) and its menu link, which ends the menu: Features, Workflows, Import, Privacy, FAQ. LR-D3b is the role switcher (7.1). The FAQ follows the privacy band, before the closing card: seven native `<details>`, all closed until the visitor opens one, with or without JavaScript, so it has no state and needs no error boundary; several can be open at once. The seven answers were approved with the plan; answer 7 ends with "See how importing works.", the words its link to the Import section covers. "How do we get started?" points to the demo until there is a contact route, and carries an `OWNER REVIEW` marker, so a production build with the page on now names three markers until then. For LR-D3b: the four role screenshots are captured with the LR-C2 Playwright script (the owner picks each role in the demo's role picker and presses F9) and shown in the step pictures' plain rounded frame, and the Teachers tab claims only what every teacher has, nothing only heads of department see. | Owner, 2026-12-30 |
| LR44 | **LR-D3b's details.** Who it's for sits right after the live register, before Import, with no menu link (the menu stays at five). Each tab shows that role's whole home page in the demo school, 16:10, in a plain rounded frame. The demo's header is its own (Switch role, a DEMO badge, Logout), not the app's, so the pictures keep only the 1280×800 below it, and nothing in them is edited. The demo's Teacher button picks a senior teacher by default, so the Teachers picture is the Regular teacher: what every teacher has. The capture script checks each role's header badge and refuses while the demo banner or a tour pop-up shows. The pictures were captured during the Christmas break, so every home page shows "School is on break"; they are recaptured on or after 11 January 2027, when the demo's term starts, before the PR is opened. The tabs are pill buttons, two by two on phones so none is cut off, and the chosen one is filled (in forced colours, a thick `Highlight` edge). Each panel is a tab stop, as the APG tabs pattern advises for a panel with nothing focusable. A first-paint rule shows the tab row and only the first role until the script takes over. The copy was approved with the plan; two Administrators points were then corrected to match the app (imports do not cover classes, terms or subjects; the audit log in Everything included's words), and the owner approved them, with the alt texts, at the Chrome check. | Owner, 2026-12-30 |

## 3. What the reference sites showed

### 3.1 solutions.genr83d.com (inspiration only)

Astro 5, GSAP 3.15 with ScrollTrigger, and Lenis 1.3.

| Effect | Verdict for the landing page |
|---|---|
| Lenis smooth scroll (on phones too) | **Reject.** It takes over native scrolling, adds a dependency, and can fight assistive technology and keyboard scrolling. |
| Headline revealed word by word through masks | **Adapt.** One masked rise of the whole heading. Splitting into word spans can make some screen readers read word by word. |
| Hero mockups that tilt with the pointer | **Adapt**, subtle (section 6.3). |
| Magnetic buttons, "View" cursor bubble | **Reject.** The target moves under the pointer, and the custom cursor hides the real one. |
| Scroll-velocity marquee | **Reject.** It moves for more than 5 s on its own, so it would need a pause control (WCAG 2.2.2), and it is purely decorative. |
| Pinned horizontal "Selected work" track | **Reject.** Pinned horizontal scrolling misleads keyboard and screen-reader users. |
| Process line that draws itself | Not needed: the step cards carry this section. |
| Spotlight glow following the pointer on cards | **Adapt** on the privacy cards (section 6.3). |
| Top scroll-progress bar | **Adapt** (section 6.3). |
| Motion opt-in on `html.motion` with a failsafe | Already done the same way (`html.js` plus a media query); keep. |
| Phone: "View details" disclosures, labelled "Swipe to see more" strip | Good. The swipe strip already exists; the FAQ (7.2) uses disclosures. |
| Strong phone headline (44px at 375px) | **Adopt**: the hero headline stays at 2.75rem (44px) at 375px, as today, and never drops below it (LR26, section 5.2). |

### 3.2 coderabbit.ai (patterns to adapt)

Next.js with CSS modules, CSS scroll timelines, 41 container queries and 68 reduced-motion rules.

| Effect | Verdict |
|---|---|
| Feature list beside a product picture; the active item marked; a thin progress rail under the picture | **Adopt** in the feature story (section 6.3). |
| "Explore CodeRabbit workflows" (studied 2026-12-27): a `role="group"` of five `aria-pressed` cards; the open one grows wide (`flex-grow` about 1 → 9, 0.42 s), the rest are narrow columns with a dimmed peek; rotates every 6 s with a progress line and pause, previous and next buttons; hovering opens a card; below 64rem a full-width swipe carousel with scroll-snap | **Adopt, adapted** as the workflow cards (LR17, section 7.5): no auto-rotation, no hover-open, disclosure buttons, a vertical stack on phones instead of a swipe carousel, HTML mini-mocks. Only the pattern is reused, never coderabbit's code, styles or artwork. |
| Visible pause buttons on everything that moves by itself; real ARIA tabs | **Adopt** as a rule (section 8); tabs for the role switcher (7.1). |
| Live HTML product mocks that animate | **Adopt, adapted:** the live register (7.3), the workflow cards' mini-mocks (7.5) and the import mock (7.6), each playing once instead of looping. |
| Numbered sections ("01 …") | Already in the feature story (`01 · Attendance`); keep, in Plus Jakarta Sans, not mono (LR3). |
| Hover mega menu that blurs the page | **Reject**: five links (section 4) do not need it. |
| Logo wall of customers | **Reject**: no school's name or crest without written consent (section 10). |
| Container queries on cards | **Adopt** for the privacy and step cards, so they suit the space they get (better at tablet width). |

### 3.3 Weak points to avoid

- coderabbit.ai's phone H1 is 18px, and its product pictures disappear on phones.
- At 768px, coderabbit.ai's sticky picture scrolls away and leaves an empty column beside a long list. The landing page's sticky picture already starts only at 64rem; keep that.
- Both sites put information behind hover only in places. The landing page must not: touch screens and TVs cannot hover.

## 4. Page structure

Order after the redesign (new items in bold):

1. Skip link, header (with **section highlighting**, LR12) and a **scroll-progress bar**
2. Hero (shrinks into a card; headline rise; laptop tilt). The trust strip gains **"Imports from your spreadsheets"**, linking to the Import section (LR21).
3. Feature story (sticky picture with a **progress rail**; items you can click)
4. **Workflow cards**, "From lesson plan to report card" (LR17, `OWNER REVIEW`)
5. **Live register** (LR11)
6. **Who it's for** (role switcher, LR9)
7. **Import**, "Bring your records with you" (LR21)
8. **Everything included** (LR20)
9. How it works (stacked step cards, **new visuals**)
10. Privacy (cards slide in; **spotlight**)
11. **FAQ** (LR10), including "Can we bring our existing records?"
12. Closing call to action (gentler zoom)
13. Footer; phone bottom bar

From LR-D1b the workflow cards come right after the feature story, then the live register; from LR-D2a the Import section follows the register (from LR-D3b Who it's for sits between them, with no menu link, LR44), and from LR-D2b Everything included follows Import, before How it works (LR42). From LR-D3a the FAQ follows the privacy band, and the menu ends with its link: Features, Workflows, Import, Privacy, FAQ (LR40, LR41, LR43).

Navigation links (`content.ts` `nav`): Features, Workflows, Import, Privacy, FAQ. The menu stays at five links so the desktop pill still fits (at 64rem, with a Windows scrollbar, about 20px is left over, so a longer label or a sixth link needs a check there; `layout.spec.ts` runs without a scrollbar); Who it's for and How it works are reached by scrolling. On narrower screens the links stay in the `<details>` menu.

The page is now long. Each new section must earn its place in review; if the owner finds it too long once built, the first candidates to fold are Everything included (already closed on phones and tablets, LR42) and How it works.

## 5. Typography

### 5.1 Families (LR6)

| Role | Family | Notes |
|---|---|---|
| Display (h1, h2, step and story titles) | **Fraunces** (variable: weight 100–900, optical size 9–144; checked 2026-12-27) | Optical size follows the heading's size (`Headings.tsx`, `OPSZ`). Roman only; no italic file is added (LR3). |
| Interface, body text, numbers | **Plus Jakarta Sans** (variable weight) | Tabular figures with `.tabular`. Body text at weight 400–500, interface at 600–700. |

Removed (done in LR-B1):
- `inter-latin-wght-normal.woff2` and `manrope-latin-wght-normal.woff2`, and their `@font-face` rules;
- the `--font-num` token (Manrope), with its uses moved to `font-ui` plus `.tabular`;
- `public/licenses/OFL-inter.txt` and `OFL-manrope.txt`, after checking that nothing else uses them.

The `--font-sans` token stays but points at Plus Jakarta Sans instead of Inter, so `font-sans` and `font-ui` utilities keep working during the change. `landing.html` preloads only Fraunces and Plus Jakarta Sans already (checked 2026-12-27), so it does not change.

### 5.2 Scale and rhythm

- **Fluid headings** with `clamp()` between 375px and 1440px wide; above 1440px the root size takes over, as today. The tokens sit in `@theme` under Tailwind's font-size namespace, so each one is also a utility (`text-hero`, `text-section`, `text-card`, `text-lead`). They are not named `--step-*`, which would clash with the existing `--step-dark` colour and with the "How it works" steps.

  | Token | 375px | 1440px | Use |
  |---|---|---|---|
  | `--text-hero` | 2.75rem | 4.75rem | h1 (LR26) |
  | `--text-section` | 2rem | 3rem | h2 |
  | `--text-card` | 1.625rem | 2.25rem | step titles, story titles |
  | `--text-lead` | 1.125rem | 1.25rem | hero and section lead text |

  Body text stays 1rem to 1.125rem; leads use `text-lead`. Sizes stay in rem, so the visitor's own font size still applies.
- **Zoom (WCAG 1.4.4):** each `clamp()` middle value has a rem part plus a small viewport part (for example `2.05rem + 3vw`), never viewport units alone (W3C failure F94). The largest size is at most 2.5 times the smallest (the hero is 1.7 times), which keeps 200% zoom reachable in current browsers. 200% zoom is checked by hand at 375px and 1280px (14). The tokens use `vw`, not `dvw`: a theme token cannot carry a `vw` fallback line for browsers without `dvw`, and for width the two are the same size (LR-B1).
- **Text spacing (WCAG 1.4.12):** nothing clips or overlaps when a reader sets line height to 1.5, paragraph spacing to 2 em, letter spacing to 0.12 em and word spacing to 0.16 em. The collapsed workflow cards (7.5 rem wide) and the role tab row are the places to watch.
- **Nothing under 12px (0.75rem),** including the text inside the mini-mocks; a mock is simplified rather than shrunk.
- `text-wrap: balance` on headings and `text-wrap: pretty` on paragraphs.
- Paragraph measure 65–75 characters, set with rem widths (`max-w-md`, `max-w-xl`, `max-w-2xl`). Not `max-w-[68ch]`: a `ch` is the width of a zero, which is 0.73em in Plus Jakarta Sans, so 68ch holds about 83 average characters (measured in LR-B1, where the longest line was 65). Line height about 1.5 for body text and about 1.05–1.15 for display headings.
- Eyebrows (section labels): Plus Jakarta Sans, 0.8125rem, weight 700, upper case, letter-spacing 0.12em. Not mono (LR3).
- Headline letter-spacing: Fraunces at large optical sizes needs none; keep `normal`.

## 6. Colour, layout and motion

### 6.1 Colour (LR7, LR16)

The owner chose **palette A, "Navy and gold"**, with the subtle warm light surface and the deep navy dark surface (LR16, 2026-12-27). The aim is to look professional and academic while also feeling warm and friendly:
- today's navy stays the main colour, so the page still reads as institutional;
- the warmth comes from warm neutrals in place of cool slate, and a gold accent;
- softer shapes and friendlier copy add to it (6.4, section 15).

Gold sits almost opposite navy on the colour wheel, and navy with gold is a long-standing university pairing. It also stays clear of both reference sites (LR3).

The other options considered are listed in the review history (section 18).

#### Tokens

The "band" is the always-dark area: hero, privacy section and closing card. Ratios are WCAG contrast, computed on 2026-12-27: AA needs 4.5 for text and 3 for the focus ring and other non-text marks.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--surface` | `#F9F8F5` (subtle warm paper) | `#0B1530` (deep navy) | Page background, the 60% |
| `--surface-2` | `#FFFFFF` | `#121E3D` | Raised cards |
| `--line` | `#E4E1DA` | `#253358` | Borders; decorative, never the only edge of a control |
| `--text` | `#141B2D` (navy-tinted ink) | `#ECE9E2` (warm off-white) | Body text |
| `--text-muted` | `#4C5363` | `#B5B3AD` | Secondary text |
| `--primary` | `#1E3A8A` (navy) | `#E8C872` (gold) | Main buttons, links, headings' accents (the focus ring has its own token, `--focus`) |
| `--on-primary` | `#FFFFFF` | `#0B1530` | Text on `--primary` |
| `--accent-text` | `#8A5A00` (deep amber) | `#E8C872` | Small warm text marks (eyebrows, step labels), where gold itself would be too light |
| `--mark` | `#E8C872` (gold) | `#E8C872` | Non-text marks only: heading rules, step badges, progress fill on dark areas |
| `--on-mark` | `#141B2D` | `#0B1530` | Text on a gold badge |
| `--focus` | `#1E3A8A` | `#E8C872` | Focus ring. Gold over the band in both themes, as the sky ring is over the hero today (`landing.css`), because a navy ring would vanish on navy (1.0 to 1.7:1). |
| Card tint (blue) | `#E7ECF7` | `#18264A` | Tinted cards; text on it is `--primary` (light) or `--text` (dark) |
| Band | `#0B1530` → `#1E3A8A` gradient | same | Always dark |
| Band accent / its button text | `#E8C872` / `#0B1530` | same | Eyebrows, the hero's main button |

| Pair | Light | Dark |
|---|---|---|
| Text on surface / on `--surface-2` | 16.1 / 17.2 | 14.9 / 13.5 |
| Muted on surface / on `--surface-2` | 7.3 / 7.7 | 8.6 / 7.8 |
| Button text on primary | 10.4 | 11.1 |
| Primary (links) on surface | 9.8 | 11.1 |
| Accent text on surface / on `--surface-2` | 5.6 / 5.9 | 11.1 |
| Text on card tint | 8.7 (navy) | 12.2 |
| Badge text on gold | 10.6 | 11.1 |
| Band: white text, dark end / light end | 18.0 / 10.4 | same |
| Band: gold, dark end / light end | 11.1 / 6.4 | same |
| Focus ring: on surface / on card tint / on the band | 9.8 / 8.7 / 6.4 or more | 11.1 / 9.1 / 6.4 or more |

Every pair passes AA, and every pair except the deep-amber text and gold at the band's light end reaches AAA (7:1).

The card tint keeps two cool siblings (today's lavender and mint roles), re-derived for the warm surface and checked the same way in LR-B2. The owner chose warm neutrals and gold for warmth, not warm card tints.

**Tokens not in the table.** `landing.css` has more tokens than the table names: `--surface-3`, `--heading`, `--primary-hover`, `--accent`, `--pastel-*` and `--on-pastel`, `--glass`, `--glass-solid`, `--glass-edge`, `--hero-from`, `--hero-to`, `--step-dark`, `--frame-screen` and `--privacy-bg`. LR-B2 maps each one to a palette A value or removes it, derives the hover shades (navy and gold) from the OKLCH ramps, and checks every text pair again. The final token list goes into `LANDING_PAGE_SPEC.md` in LR-E.

**As built in LR-B2** (the swatch page of 2026-12-29, LR36), light / dark:
- `--surface-3` `#F2F0EA` / `#1D2B4D`;
- `--heading` `#1E3A8A` / `#F7F3EB` (a warm white);
- `--primary-hover` one ramp step deeper: navy 800 `#152A68` / gold 300 `#DAB252`, also the gold button's hover;
- `--accent` `#1E3A8A` / `#E8C872`;
- the tints: blue `#E7ECF7` / `#18264A`, lavender `#ECEAF7` / `#2A2240`, mint `#E0F0EB` / `#112E27` (the cool siblings at the blue tint's lightness);
- `--on-pastel` `#1E3A8A` / `#ECE9E2`;
- `--glass` warm white at 80% / navy 900 at 72%;
- `--hero-from` and `--hero-to` `#0B1530` → `#1E3A8A` in both themes;
- `--step-dark` `#1E3A8A`;
- `--frame-screen` `#FFFFFF` / `#0B1530`;
- `--privacy-bg` `#0B1530` / `#060D22` (deeper than the dark page).

The new tokens are `--accent-text`, `--mark`, `--on-mark` and the `--raised` shadows; `sky` becomes `gold` in `@theme`, which also gains `--color-navy-400` `#769AD0`: the hero's glow (so gold stays rare) and the dark high-contrast line (6.5). The privacy glow is gold. All 64 token pairs and the high-contrast lines are checked by `landingContrast.test.ts`.

#### Colour rules

These come from the colour-theory research of 2026-12-27; the sources are listed in the review history.

1. **60-30-10.** Roughly 60% warm neutral surface, 30% navy and ink (text, the band, panels), 10% or less gold. Gold stays rare so it keeps its pull.
2. **Gold only on dark areas and as small marks** (owner, 2026-12-27):
   - on the band and in dark mode, gold is the main button and the eyebrow colour;
   - on light areas it appears only as decorative marks: the short rule under a heading, step badges (their numbers use `--on-mark`), underlines and decorative icons. Gold on the light surface is 1.5:1, under the 3:1 that WCAG 1.4.11 needs, so an icon or mark that carries meaning on a light area is navy or deep amber, never gold.

   Main buttons and links on light areas stay navy. Gold is never text on a light background (1.5:1); deep amber `#8A5A00` takes that role.
3. **Each theme is designed, not inverted.** Dark mode keeps a deep navy (not black) and swaps the main colour to gold. Light colours are softened against dark surfaces, and every pair is checked in both themes.
4. **Ramps in OKLCH, hue-shifted.** When LR-B2 builds the full steps (for example navy 50–900), they are made in OKLCH, with chroma reduced near white and black. Light navy tints lean slightly toward cyan and deep shades toward violet-blue, so they stay lively instead of grey. The final values are stored as hex in `landing.css`, and every text pair is re-checked.
5. **Neutrals carry a trace of the palette.** Light neutrals are warm (a little yellow-red); dark text and greys are warm off-whites, so dark mode does not feel icy.
6. **Colour is never the only signal** (WCAG 1.4.1). States also change shape, weight, an icon or text. Brand colour carries no meaning on its own (`DESIGN_PRINCIPLES.md`).
7. **Grayscale first.** Each new section must read in grayscale before colour is applied. In LR-B2, check the page with a grayscale filter.
8. **App screenshots keep the app's own colours.** The palette frames them; it does not tint them. The landing palette is for the landing page only, and the app is unchanged (owner, 2026-12-27).

**Build rules:**
- The gradients and glows become classes in `landing.css` (`.ld-hero-bg`, `.ld-cta-bg`, `.ld-glow-hero`, `.ld-glow-privacy`), and so do the headings' optical sizes (`.ld-opsz-*`), not inline styles (P3).
- The two dark blocks (for `.dark`, and for the device setting without JavaScript) stay, because LR14 keeps dark mode on Safari 16.4–17.4, which has no `light-dark()`. A unit test reads `landing.css` and fails when the two blocks differ (P2).
- Indicators that use "the accent colour" in 6.3 (progress rail, scroll bar, header underline) are navy on light areas and gold on dark areas and in dark mode.

### 6.2 Layout

- Content width stays 80rem (features, privacy) and 75rem (steps, call to action).
- Privacy and step cards use container queries: `@container` on their list, so the privacy cards switch between one, two and four columns (today's `sm:grid-cols-2 lg:grid-cols-4`), and a step card between stacked and side by side, by the space they have, not the window width.
- The step cards keep their stacking. Their right half shows a small, purpose-made picture per step instead of repeating a full screenshot (P8):
  - step 1: the school's colours and crest on a dashboard header;
  - step 2: a short list of new accounts in the Students list, each with its **Send sign-in email** button (the app has no "sent" badge; checked 2026-12-27). Sign-in emails work only where they are set up for the school, so the step's copy must not promise them to every school (15);
  - step 3: a register row being marked.

  Each is a cropped demo-school screenshot (fictional data) at the existing three widths, in light and dark (LR13 covers who captures them).

**Built in LR-C2 (SMS-179)**, with LR38. As built:
- the three crops are 4:3 (800x600 at the smallest width), from Sunrise Valley Primary School, the public demo; `Screenshot.tsx` takes the size, so the space is held before the lazy file loads;
- the demo has no **Send sign-in email** button (its emails are not set up), so step 2's picture shows the list with its view, edit and delete buttons, and its copy does not mention the email;
- step 3's register shows one week with the first mark focused by keyboard; nothing was clicked or saved during the capture;
- the step list (`ol`) and the privacy band's inner box are the size containers. A step card goes side by side at a 45rem list, and the privacy cards go to two and four columns at 37rem and 59rem: the room the old 48rem, 40rem and 64rem window switches gave them, so at the default root size the step cards switch at the same moment as before and the four privacy columns start a little earlier (about 62rem), where they already fit;
- stacked, a step picture is at most 20rem wide, so a card on a tablet in portrait (up to 767px wide) still fits under its sticky offset; the sticky thresholds in `landing.css` (35rem and 46rem of window height) did not change, and their comment has the new heights (27.6rem and 38.4rem).

### 6.3 Motion

Every effect below:
- is decorative;
- runs only under `prefers-reduced-motion: no-preference`;
- leaves the content fully visible where it is not supported;
- is caught by the final backstop rule in `landing-motion.css`.

Pointer effects also need `(hover: hover) and (pointer: fine)`. Nothing moves on its own for more than 5 seconds.

**Built in LR-C1 (SMS-178)**, every row but the step visuals (LR-C2, LR37). As built:
- the headline's span rises inside the `h1`, whose `clip-path` is open above and to the sides, so only its bottom edge clips and the heading is never hidden;
- the progress bar is gold while the hero or the privacy band is under the top edge (one IntersectionObserver in `ProgressBar.tsx`), and the accent elsewhere;
- the tilt and the spotlight share one hook, `usePointerVars.ts`: mouse only, listening only while the pointer is over the element, one write per frame, and nothing once reduced motion turns on;
- the rail is visual only, inside the picture's `aria-hidden` wrapper; each feature title links to its own item (`#feature-<id>`), and the page's scroll padding and smooth scrolling do the rest;
- section highlighting uses one IntersectionObserver over the linked sections (`useCurrentSection.ts`) rather than one `useInView` each, with the same middle-of-the-screen rule.

| Effect | Change | How |
|---|---|---|
| Hero shrinks into a rounded card | **Keep** | As today, plus `animation-duration: 1ms` (P1). |
| Header splits apart at the top, merges into one pill on scroll | **Keep** | As today. |
| Section headers rise into view | **Keep** | `.ld-reveal`, plus the P1 fix. |
| Sticky screenshot follows the feature list (64rem and wider) | **Keep, extend** | Add a **progress rail** under the picture: one segment per feature, the current one filled in the accent colour. Each list item becomes a button-like link that scrolls to it, so the rail is not the only way to move. State is shown by the rail and the item's left bar, never by fading alone. |
| Step cards stack | **Keep** | As today, with new visuals (6.2). |
| Privacy cards slide in one after another | **Keep** | As today. |
| Closing card zooms in | **Tweak** | From 0.92 instead of 0.8 (less travel), plus the P1 fix. The one-time fallback stays. |
| Hero headline | **Add** | One masked rise on load (0.7s, `--ease-out-soft`): the `h1` moves up 0.4em inside a `clip-path` window. Time-based, plays once, pure CSS. The final state is the normal one, so nothing is hidden if it never runs. |
| Scroll-progress bar | **Add** | A 0.1875rem bar on the top edge, `transform: scaleX()` on `animation-timeline: scroll(root)`, with `animation-duration: 1ms` like the other scroll-linked effects (P1). `aria-hidden`. Gold over the band, the accent colour (6.1 build rules) elsewhere. Not drawn where unsupported. |
| Hero laptop tilt | **Add** | The laptop leans up to 4° towards the pointer (`perspective` plus `rotateX`/`rotateY` from two CSS variables) and eases back on leave. About 15 lines in a `useTilt` hook; it listens only while the pointer is over the hero, and stops when reduced motion turns on. |
| Privacy card spotlight | **Add** | A soft, low-opacity gold radial gradient follows the pointer inside each card (`--x`/`--y` set on `pointermove`). Text contrast is checked with the glow at its brightest. |
| Theme switch (LR15) | **Add** | A 0.25s cross-fade through `document.startViewTransition()` where supported. Instant elsewhere and under reduced motion. Lives in `theme.ts` `setThemePref`; `landing-boot.js` is unchanged. |
| Header link highlighting (LR12, LR27) | **Add** | The link for the section on screen gets an underline bar and `aria-current="true"`, with `useInView`. Only the five linked sections light a link; elsewhere none is current (7.4). |

Rejected: smooth-scroll libraries, magnetic buttons, custom cursors, marquees, pinned horizontal scrolling, parallax backgrounds and word-split headings (section 3).

### 6.4 Shape (LR16)

The owner chose softer shapes as one source of warmth (2026-12-27).

- **Corners:** one radius scale used everywhere: `--radius-sm` 0.75rem (small controls and chips), `--radius-md` 1.25rem (cards, screenshot frames), `--radius-lg` 1.5rem (bands and large panels), and pills for buttons, as today. Today's mix of radii is replaced by these. They are set in `@theme`, so they replace Tailwind's own `--radius-sm`, `--radius-md` and `--radius-lg` on the landing page only (there `rounded-md` is 1.25rem; in the app it stays Tailwind's 0.375rem) (its stylesheet is separate from the app's); every existing `rounded-sm`, `rounded-md` and `rounded-lg` there changes with them, so LR-B compares screenshots of each section before and after.
- **Shadows:** in light mode, raised cards get a soft, two-layer shadow tinted with navy, not grey: `0 1px 2px` at about 8% and `0 14px 30px -14px` at about 30%. In dark mode, depth comes from the lighter `--surface-2`, and shadows are plain black at low opacity, because tinted shadows do not show on navy. As built (LR-B2): `--raised` holds the two layers per theme and is used as `shadow-raised` (the phone menu panel) and under the glass; `--raised-up` colours the step cards' upward stacking shadow.
- Shadows and radii are decoration. Every control keeps a visible border or fill, so it does not depend on its shadow to be seen (WCAG 1.4.11).

### 6.5 High contrast (LR25)

`DESIGN_PRINCIPLES.md` makes `prefers-contrast: more` a target. LR-B2 adds both of these in `landing-contrast.css`, loaded last (LR36):

- **`@media (prefers-contrast: more)`:** `--line` darkens to at least 3:1 against its surface; cards and mocks get a visible border instead of relying on tint and shadow; muted text moves to the body text colour; the focus ring grows to 0.1875rem; glows, the spotlight and the decorative gold rules are hidden.
- **`@media (forced-colors: active)`** (Windows High Contrast): the browser replaces colours with system colours, sets `box-shadow` to none, and drops `background-image` values that are not `url()`, such as gradients (MDN, checked 2026-12-27). So:
  - the band's gradient and the glows disappear by themselves; the band shows a plain `Canvas` background, and its text stays readable;
  - cards get a `0.0625rem solid CanvasText` border (1px at the base size) in this block, because their shadows and tints are gone. LR-B2 built this for the hero card, step cards, story pictures and frame, privacy cards, closing banner, step badges and glass; the mocks and workflow cards (LR-D1) add theirs when they land; the progress rail's segments are outlined in `CanvasText` (LR-C1), and the scroll-progress bar is drawn in `CanvasText`;
  - the register's and the mocks' marks keep their letters (P, A, L, S), so they still read when their colours are gone (LR-D1);
  - the current story's bar uses `Highlight` and the other stories' bars take the page colour (LR-B2); the current nav link's underline and the current rail segment use `Highlight` too (LR-C1), and the open workflow card (LR-D1) will; focus uses the system ring;
  - the connector arrows are SVG drawn in `currentColor`, so they follow the system text colour;
  - screenshots are `<img>` elements, which forced colours leave alone; nothing sets `forced-color-adjust: none`.

## 7. New sections and features (owner's call)

### 7.1 Who it's for (LR9)

- Four tabs: **Administrators, Teachers, Parents, Students**. Each shows:
  - one sentence;
  - three short points;
  - a screenshot of that role's home page in the demo school.
- With JavaScript: ARIA tabs (`role="tablist"`). Arrow keys move between tabs; Home and End go to the first and last. Selection follows focus (automatic activation), because every panel is already in the page. Only the chosen panel is shown. No auto-rotation. The tab row is in the prerendered HTML but shown only under `js:` (7.9).
- Without JavaScript: the four panels are stacked with their own `h3`, so all content is there.
- On touch screens below 48rem the tab row scrolls sideways if it does not fit. Each tab is at least 44px tall.
- **Needs:**
  - four new screenshots in light and dark at three widths, taken from the public demo school's role picker (fictional data only);
  - copy in `content.ts`, marked `OWNER REVIEW`, claiming only shipped features **that the role can see today**. The sidebar hides some pages for now (`sidebarNav.ts`): Report Cards, Progress Reports and Disciplinary Action from students (`STUDENT_TEMPORARILY_HIDDEN`), and the Teachers and Parents lists from teachers (`TEACHER_TEMPORARILY_HIDDEN`). While those hold, the Students tab does not mention report cards, progress reports or conduct records.
- **As built (LR-D3b, SMS-186; LR44):**
  - `components/RoleSwitcher.tsx` and `content/roles.ts`, between the live register and Import, in an error boundary whose fallback is the stacked version. No menu link lights over it.
  - Each panel: the role's name as an `h3` (hidden visually once the tabs name the panel), one sentence, three points with a check mark, and the role's home page in the step pictures' plain frame (`role-admin`, `role-teacher`, `role-parent`, `role-student`; 16:10, 800×500 at the smallest width).
  - With JavaScript: the APG tabs pattern with selection following focus. A click, the arrow keys (wrapping), Home and End choose a role; only the chosen tab is a tab stop (`tabIndex` −1 on the others), and the chosen panel is one too, since it holds nothing focusable. Only the chosen panel shows; the others carry `hidden`, so their pictures never load.
  - The prerendered HTML holds the tab row and every panel, with no ARIA roles and nothing hidden, so the first client render matches it (7.9). From the first paint, `html.js` CSS (`landing-sections.css`) shows the tab row, hides the `h3`s visually and shows only the first panel; after hydration the component adds the roles and `hidden`. `data-selected` marks the chosen tab in both states, so its look does not change at hydration.
  - Instead of a row that scrolls sideways, the tabs are pill buttons two by two below 40rem, so none is cut off; each is at least 44px tall. From 64rem the text and the picture sit side by side.
  - The chosen tab is filled with the primary colour; in forced colours, where fills are dropped, it keeps a 3px `Highlight` edge, and the picture frame a `CanvasText` border.
  - `content/roles.ts` names the source of each point: the sidebar's lists and hidden sets, `content/import.ts` (students and records, never classes, terms or subjects) and Everything included's audit-log line. `landingRoles.test.ts` fails on a Students point that offers report cards, progress reports, merits or conduct, a Teachers point that offers the Teachers or Parents lists or a head of department's registers, or an import point that names classes, terms or subjects.
  - The pictures come from `internal/regarding-landing-redesign/lr-d3b-roles/` (gitignored): `capture-roles.mjs` and `crop.py`. Recapture them when a role's home page changes.
  - The copy carries no `OWNER REVIEW` marker (it was approved with the plan and at the Chrome check, LR44), so the launch gate still lists three markers (7.8).
  - Known limit: find-in-page cannot reach the other roles' text while their panels are hidden. The workflow cards use `hidden="until-found"`, but here a match would also have to choose its tab (a `beforematch` handler); every role's words are one click away, so the section does without.

### 7.2 FAQ (LR10)

- Six to eight questions as native `<details>`/`<summary>`: they open without JavaScript, and screen readers announce them as expandable buttons.
- One `h2`. Each summary holds the question as text; no heading inside a summary.
- Proposed questions (answers drafted only from what `content.ts` and `docs/compliance/` already claim, marked `OWNER REVIEW`):
  1. Can we try it before deciding? (the demo school)
  2. Who can see a student's information? (roles, one school's data kept apart)
  3. Does it work when the internet drops? (offline registers where switched on)
  4. Which devices does it run on? (phones, tablets, laptops; a browser, no install)
  5. Is our data used for advertising? (no)
  6. How do we get started? (contact; the owner supplies the route)
  7. Can we bring our existing records? (Import Data, section 7.6: what imports, the templates, every row checked before anything is saved (LR23); no time or volume figures)
- No pricing question (LR10).
- No `FAQPage` structured data. Google limited FAQ rich results to government and health sites in August 2023, and reports from May 2026 say it stopped showing them for any site (not yet confirmed in Google's own documentation, 2026-12-27). The page is also `noindex` until launch. Revisit only if a search engine the owner cares about uses it.
- **As built (LR-D3a, SMS-185; LR43):**
  - `components/FaqSection.tsx` and `content/faq.ts`, after the privacy band and before the closing card; the menu's fifth link is FAQ, and it lights over the section.
  - Seven questions, the list above, with "Is our information used for advertising?" for question 5. Each is a native `<details>`, closed until the visitor opens one, both prerendered and in the browser, so the section has no state, no effect and no error boundary. Several can be open at once (no `name` attribute), and Chromium's find-in-page opens a closed question that holds a match.
  - The summary holds the question as plain text and an `aria-hidden` chevron; there is no heading in the section below its `h2`. The questions share Everything included's card, marker and chevron, and keep a border in forced colours.
  - Two answers link: "The demo school" (through `DemoLink`, in a new tab) and "how importing works" (to `#import`). Each link's words appear once in its answer, and a test checks that.
  - "How do we get started?" points to the demo for now, with an `OWNER REVIEW` marker until the contact route is added at launch (7.8).
  - `content/faq.ts` names the source of every answer: the privacy band, `OFFLINE_ATTENDANCE_SPEC.md` (offline use needs a tab already open and signed in, only the day's registers are fetched ahead, and a save made offline is sent later only where the school's outbox switch is on; so answer 3 says "already signed in" and "the day's registers"), the privacy notice and `content/import.ts` (LR21, LR23). `landingFaq.test.ts` fails on a figure, a price, "all or nothing" or a promise of help with the move.


### 7.3 Live register (LR11)

A section of its own, after the workflow cards. It contains:
- an `h2`;
- one sentence;
- an HTML-and-CSS copy of a class register being marked.

**What it shows** (under 5 seconds in all, so no pause control is needed, WCAG 2.2.2):
1. A register for one demo class and one session: eight students with made-up names, all unmarked. (The real register is a week of AM and PM sessions; the mock shows one session column.)
2. The session is filled with Present, the way the app does it: the column's **Fill** picker, then **Present**, then the confirm button **Fill 8**. Every row fills with **P** in quick succession.
3. Three marks change: one to **A** (absent), one to **L** (late), one to **S** (sick). The totals line updates.
4. A "Saved" confirmation appears. The animation stops on this final state.

**Playback:**
- It plays **once**, the first time the section comes on screen (`useInView` with `once`). Then a **Replay** button appears.
- Replay restarts it from step 1 and returns focus to the button when it ends.
- Under reduced motion it shows the final state and no Replay button.
- Without JavaScript, the prerendered HTML is the final state. With JavaScript, the unmarked starting state comes from `js:` CSS keyed on `html.js` (set by `landing-boot.js` before the first paint), so the marks never flash in and out before playing (7.9).

**Phones** (below 48rem): the same animation in a narrow layout inside the phone frame: names and marks only, the totals under the list. Tablets and wider get the laptop frame.

**How it is built:**
- One component, `LiveRegister.tsx`, prerendered like the rest of the page.
- The steps are CSS keyframes with staggered `animation-delay`, started by a `data-playing` attribute; Replay toggles the attribute.
- Only `transform`, `opacity` and `background-color` animate.
- No timers drive the animation, so it costs almost no JavaScript, and no dynamic `import()` is needed.

**Accessibility:**
- The mock is a picture of the app, not a working form. Its wrapper is `role="img"` with a description in `content.ts`, for example "A class register being marked: all present, then one absent, one late and one sick, then saved". Its parts are hidden from screen readers.
- Nothing inside it can be focused except the Replay button.
- Mark letters and names are imported from the app's own list (`ATTENDANCE_STATE_LABELS` in `src/lib/attendanceStates.ts`: P Present, A Absent, L Late, S Sick, E Excused, B Blank), so a renamed mark changes the mock too (LR32). That file has no imports, and the boundaries test lists it as allowed. The mock uses P, A, L and S. Mark colours match the app's register, and each mark also shows its letter, so colour is never the only signal.

**Keeping it true:**
- Before building, Claude captures a reference screenshot of the demo school's register in light and dark (LR13), and the mock copies its layout, labels and mark letters.
- A comment in the component, and a line in `LANDING_PAGE_SPEC.md`, say to re-check the mock whenever the register's look changes.
- Names are invented, never taken from the demo data or a real school.
- It is built from the shared mini-mock pieces (7.5).

**Built in LR-D1a (SMS-181)**, with LR39. As built:
- `components/LiveRegister.tsx` and the copy in `content/register.ts`; the mock is "General Attendance Register", "Grade 4B (8)", the week line (laptop only), and one column, Wed 3 Feb, AM, with its **Fill** button;
- about 4.5 s: Fill is pressed, "Fill as…" opens and **P — Present** is picked, the **Cancel** and **Fill 8** confirm shows, the rows fill 0.12 s apart, Dwayne, Felix and Nadia change to A, L and S, and "AM register for 3 Feb 2027 saved." rises in (the app's own wording, `savedMessage`);
- no totals line, which the app's register does not have (LR39);
- the state is `data-state` (`playing`, then `done` when the save message's animation ends); Replay remounts the mock to restart it, stays focused and is `aria-disabled` while it plays; its room is held from the first paint (`js:min-h-11`), so nothing below moves when it appears;
- a phone copy (names and marks) below 48rem and a laptop copy from there, both inside the one `role="img"`;
- the mark letters, and "Present" in the picker, come from `ATTENDANCE_STATE_LABELS`; the names are checked against the demo seed by `landingContent.test.ts`.

### 7.4 Section highlighting (LR12)

See section 6.3. It uses one `useInView` per linked section (Features, Workflows, Import, Privacy, FAQ), set with a `rootMargin` that picks the section crossing the middle of the screen. When that section has no menu link, no link is current (LR27), so the menu never claims a place the visitor is not in.

### 7.5 Workflow cards (LR17, LR18)

A section after the feature story that shows how work flows through the app into the Gradebook and the report cards. The pattern comes from coderabbit.ai's "Explore CodeRabbit workflows" (section 3.2), adapted. It is built from scratch: none of coderabbit's code, styles or artwork is reused.

**Cards**, left to right, so the row itself reads as the flow. The copy is drafted and marked `OWNER REVIEW`, and every claim is checked against the app (sources in brackets):

| # | Card | What it says | Feeds into |
|---|---|---|---|
| 1 | Plan | Lesson plans link your lesson notes, rubrics, assignments and exams, and set homework as an assignment (USER_GUIDE, lesson plans). "Turn a lesson note into an assignment, or attach notes to any assignment" carries `UNSHIPPED: lesson-notes-to-assignments` (LR19, 7.8). | Assignments |
| 2 | Assignments | Sixteen types, from essays and labs to peer assessment (`ASSIGNMENT_VALUE_TYPE_LABELS`). Attach a rubric, typed or uploaded, and score with it while grading. | Gradebook |
| 3 | Exams | Online exams grade themselves when auto-grade is on; paper exams take typed marks. Choose a Gradebook column on the exam form and the scores land there (USER_GUIDE, "Exams in the Gradebook"; the default is off, so the copy says "choose"). | Gradebook |
| 4 | Gradebook | Every mark for a subject and class in one place, from assignments, exams or typed in; column weights total 100%. | Report cards |
| 5 | Report cards | Grades worked out from the Gradebook, with merits, demerits, detentions and suspensions, activities and responsibilities (`generateReportCard.ts`). | — (the end of the flow) |

Before the copy is final (LR-D1), re-check each claim in the app and drop or reword anything that has changed.

**Markup and keys:**
- One `h2` ("From lesson plan to report card", `OWNER REVIEW`) and one short sentence.
- Each card has a heading-level `<button>` with `aria-expanded` and `aria-controls`. Its panel is `role="region"` labelled by the button. This is the disclosure (accordion) pattern: one card open at a time, card 1 open at first.
- All five buttons are in the tab order. Enter and Space open a card; Left, Right, Home and End move focus between the buttons without opening them. Up and Down do the same, so the keys still make sense in the vertical stack below 64rem.
- **No auto-rotation and no hover-open** (LR17). Nothing moves until the visitor acts, so there is no pause control and no timer.

**64rem and wider:**
- The cards sit in a flex row. The open card's `flex-grow` is tuned so the collapsed cards stay at least 7.5rem wide.
- A collapsed card shows its number, a short label, and a dimmed peek of its mini-mock. The peek is `inert` and `aria-hidden`.
- The `flex-grow` change is animated (0.42s, `--ease-out-soft`). This is the **one stated exception** to "no layout-affecting animation" (section 11). It is contained with `contain: layout` on the row, and it is instant under reduced motion.

**Below 64rem:** a vertical stack of the same disclosures, with the flow line running down the left edge. coderabbit's swipe carousel is not used, so no content is hidden off to the side.

**Without JavaScript:** every card is open and stacked (the `nojs` variant), and each mini-mock shows its final state. With JavaScript, cards 2 to 5 are collapsed by `js:` CSS from the first paint; `hidden="until-found"` is added only after hydration, because the prerendered HTML must leave every panel visible for the no-JavaScript case (7.9).

**Showing the flow:**
- **Connector:** a thin connector with arrowheads runs along the row's top edge (along the left edge in the vertical stack), joining the cards in order. It is decorative and `aria-hidden`.
- **"Feeds into" line:** each open card ends with a real text line, for example "Feeds into → Gradebook". The arrow is never the only signal.
- **Animation on open:** the card's mini-mock plays once, in under 2s. For example, the Exams card ticks auto-graded answers, then a score chip slides to the card's edge labelled "Gradebook". Under reduced motion, or without JavaScript, it shows the final state. The animation is CSS keyframes started by `data-open`; no timers.

**Mini-mocks** (LR18; no screenshots in these cards):
- Simplified slices of each page in the landing palette, with made-up data: a lesson plan with linked resources; an assignment with its type and a rubric grid; an exam with auto-graded answers; a Gradebook row of weighted columns; a report card's grade and conduct lines.
- They are built from shared pieces in `src/landing/components/mocks/` (rows, chips, score cells, a status pill). The live register (7.3) and the import mock (7.6) use the same pieces.
- Each mock is `role="img"` with a description in `content.ts`; its parts are hidden from screen readers.
- Each mock has a drift note: re-check it when the page it copies changes (as for the live register).
- Mock text follows the app's writing rules: dates like "3 Apr 2027", the app's own labels, and nothing under 12px (5.2).

**Built in LR-D1b (SMS-182)**, with LR40. As built:
- `components/WorkflowCards.tsx` and the copy in `content/workflows.ts`; the five mocks in `components/mocks/` (`PlanMock`, `AssignmentMock`, `ExamMock`, `GradebookMock`, `ReportCardMock`), with two new pieces, `MockChip` and `MockScore`;
- the mocks tell one story: Amara Duncan's lab is graded 18 / 20 with its rubric, her quiz is marked 9 / 10 by Auto-Grade, the Gradebook weights them 20, 30 and 50%, and her report card shows Science 88%; `landingContent.test.ts` checks the sums;
- the Gradebook mock has three columns, not four, so it fits a 320px phone;
- in the row the closed cards are 8rem wide (7.5rem was too narrow for "Assignments"), and the row holds 40rem, so switching cards moves nothing below it;
- each mock plays in under 2 s when its card opens (the last part starts at 1.3 s); the first card's waits until the section is well on screen;
- peeks are drawn only after hydration, when the section is within a screen of the window;
- closed panels get `hidden="until-found"` (plain `hidden` where not supported); revealing one, by find-in-page or by going to an element inside it, opens its card through `beforematch`;
- the error fallback is `<WorkflowCards still />`: every card open and stacked;
- the header's links lost a little padding below 80rem (`px-3`) and no longer wrap, so the four links fit from 1024px.

### 7.6 Import (LR21)

A section that sells switching. It is the app's answer to "what about everything we already have?".

- **Heading:** "Bring your records with you" (approved with the rest of the copy, LR41).
- **Lead:** schools coming from spreadsheets or another system export what they have into the import templates, and the app takes it from there.
- **Second line, stated plainly:** "Coming from paper? Fill in the same templates, or type straight into the registers and Gradebook."
- **Last line:** keep uploading spreadsheets any time, not just on day one.
- **Six tiles**, one line each: Students (creates their accounts), General attendance, Subject attendance, Gradebook marks, Results, Disciplinary records; as built they use the app's own names (LR41) ([`SPREADSHEET_IMPORT_SPEC.md`](../data/import/SPREADSHEET_IMPORT_SPEC.md); students via [`SPREADSHEET_IMPORT_STUDENTS_SPEC.md`](SPREADSHEET_IMPORT_STUDENTS_SPEC.md)). Each target, and what it creates, was re-checked in the import code for LR-D2a.
- **Mini-mock:**
  - template rows go in;
  - the check flags one row with its reason (as built, the app's real score check, not "Unknown class: 4C", which the app never shows; LR41);
  - after the fix, every row passes the check, then it is saved (as built, the app's summary, Commit import and done line).

  The copy says rows are checked before anything is saved, never "all or nothing" (LR23).

  It plays once when the section comes on screen (under 5s), then shows a Replay button, the same as the live register. Under reduced motion, or without JavaScript, the final state is static.
- **No promise of help with the move**, and **no time or volume figures** (student imports have a per-batch cap today).
- **Who imports:** administrators and teachers both see Import Data in the sidebar (checked 2026-12-27), so the copy may say "your office or your teachers" but must not say "only administrators".
- **Elsewhere on the page:** an item in the hero trust strip ("Imports from your spreadsheets", linking here) and the FAQ question "Can we bring our existing records?" (7.2). The header menu links here (section 4).

**Built in LR-D2a (SMS-183)**, with LR41. As built:
- `components/ImportSection.tsx` and the copy in `content/import.ts`; the mock in `components/mocks/ImportMock.tsx`;
- the play-once and Replay logic moved out of the live register into `hooks/usePlayOnce.ts` and `components/ReplayButton.tsx`, which both sections use; the register behaves as before;
- the mock plays in about 4.5 s: the file and rows come in, the score check flags Dwayne's 17 with the app's message, the 17 becomes 7, the summary shows and Commit import is pressed, then "3 of 3 documents written successfully."; the error, the summary and the done line share one grid cell, so the mock keeps its height;
- the mock's wording is checked against the app: `landingContent.test.ts` runs the app's own score check (`validateGradebookScores`) on Dwayne's row, and pins the wizard's other lines in `UploadStep.tsx`, `SummaryStep.tsx` and `DoneStep.tsx`, and the page name in `sidebarNav.ts`;
- the tiles use the app's target labels, with "MDDS (Disciplinary Actions)" shown as "Disciplinary Actions"; `landingContent.test.ts` compares them with `IMPLEMENTED_TARGETS`;
- the trust strip has five items, in five columns from 64rem; the import item is a link to `#import`.

### 7.7 Everything included (LR20)

A compact list of every user-facing feature, so the breadth shows even though the cards cover only one flow.

- **Structure:** 34 items, grouped like the app's sidebar: People, Attendance, Timetable, Teaching, Assessment, Outcomes, Conduct, Reports, Collectives, Admissions and Administration. System and Other fold into Administration, because what is left of them after the exclusions (Import Data, School profile) is administration work. Timetable and Admissions keep their own one-item groups, as in the sidebar. Each item is its name plus one line.
- **Where the list lives:** in `content/included.ts` (re-exported from `content.ts`), not imported from `sidebarNav.ts`, which brings icons and role lists the page does not need. (The boundaries test bans Firebase, the router, the query client and the app shell; pure modules such as `publicLinks.ts` are allowed.)
- **Counted from the sidebar (2026-12-27):** 43 labels. 8 are left out, and 2 fold into 1, so 34 items.
- **Left out:** Backfill Classes, Rebuild Summaries, Spectators and Password Requests (LR20); Home, User Profile, Institution Info and Brand Settings (LR24).
- **Folded:** My Attendance (students) and Child Attendance (parents) become one item, last in the Attendance group: **"Attendance at home"**, "Students see their own attendance record. Parents see the record of each of their children." (LR24; approved with the rest of the lines, LR42).
- **Renamed:** Institution Profile is listed as **"School profile"** under Administration.
- **No role tags.** Each line is worded so it is true for the roles that have the feature (for example "Parents see report cards", not "Everyone sees report cards"), and respects the pages hidden for now (7.1).
- **Import Data** is listed under Administration and links to its section (7.6).
- **Phones:** each group is a native `<details>`, closed by default.
- **Desktop:** the groups sit open in columns, sized by container queries (as built, three fixed columns from 64rem, filled in order by size, so closing a group moves no other; LR42).
- **Drift guard:** `landingFeatureIndex.test.ts` reads `src/lib/sidebarNav.ts` with `?raw` (one file, not a glob, so no `.fallowrc.json` change). Every sidebar label must be listed, folded (with the item it folds into) or excluded; the test fails otherwise, so a new app page cannot be forgotten. It also fails when an excluded or folded label no longer exists, so the lists do not go stale.

**Built in LR-D2b (SMS-184)**, with LR42. As built:
- `components/EverythingIncluded.tsx`, with the copy, and each item's sidebar labels (`from`), in `content/included.ts`; it sits in its own `SectionBoundary`, whose fallback shows every group open;
- the prerendered HTML has every group open. With JavaScript, below 64rem, `html.js .ld-included:not([data-ready])` hides each group's list from the first paint, and after hydration an effect closes the groups and sets `data-ready`. The effect follows the width across 64rem, but a group the visitor has opened or closed, or that find-in-page opened, keeps that state (any `toggle` the effect did not cause marks it);
- from 64rem the groups sit in three column wrappers, filled in order by `toThreeColumns()` (People to Teaching, Assessment to Reports, Collectives to Administration), rather than CSS columns, which rebalance and move other groups when one closes. Below 64rem the wrappers stack, so the list reads as one column, and reading and tab order are the list's order;
- known limit: if the page's script never loads after `landing-boot.js` has set `html.js`, the groups stay closed on phones and tablets, as the workflow cards' closed cards do (7.9);
- each summary reads "People 4" (with ", 4 pages" for screen readers) and a chevron marked `aria-hidden`; the only link is Import Data, to `#import`;
- in forced colours each group keeps a `CanvasText` border;
- `landingFeatureIndex.test.ts` also checks the 34 items, the sidebar's group order with System and Other folded into Administration, the app's names except the two LR24 changes, lines of 30 to 120 characters with no figures, the Import Data link, and that no line says students or teachers see a page `STUDENT_TEMPORARILY_HIDDEN` or `TEACHER_TEMPORARILY_HIDDEN` hides from them (read from the same file, so restoring a page needs no test change). That last check looks for words such as "students see" or "teachers open", so the launch checklist still has the lines re-read against the app;
- `landing.css` was 589 lines on `main`, counted as ESLint counts TypeScript (blank lines and comments skipped), and this section's 35 would have taken it to 624, past the 600-line cap. The live register, import mock and workflow card styles moved, unchanged, to `landing-sections.css`, loaded right after it, leaving 410 lines; the new section's rules bring it to 445. `landingTokens.test.ts` now holds every stylesheet in `src/landing/` to the cap, counted the same way, since ESLint does not read CSS. Tailwind processes only `landing.css`, where it had added a plain-colour fallback before each `color-mix()`; the moved file writes those fallbacks out, so the built rules are the same.

### 7.8 Launch guard (LR19)

The page may describe Lesson Notes → Assignments before it exists, but it must never go live while that is untrue.

- **Markers:** copy that is not yet true carries a comment `UNSHIPPED: <feature-id>`, and drafts carry `OWNER REVIEW`, in any comment form (`//`, `/* */` or `{/* */}` in JSX). They may sit in any file under `src/landing/` (mini-mocks hold copy too), so the gate scans that whole folder, except `__tests__/`. **Any** occurrence of either text there counts, wherever it sits in the comment: `content.ts`'s header says "… OWNER REVIEW: all copy and claims are drafts …" mid-sentence today, and the gate must count it until the owner signs the copy off. So landing source never mentions the markers except to mark something; the explanation lives in this spec and `LANDING_PAGE_SPEC.md`.
- **Pure function:** `findLaunchBlockers(files)` in `scripts/landingLaunchBlockers.mjs` takes `{ path, text }` pairs and returns every marker with its file and line. It is plain JavaScript so `landingBuild.mjs` can import it in Node with no TypeScript step, as the boundaries test already imports `scripts/bundleGraphLogic.mjs`. It lives in `scripts/`, outside the scanned folder, so its own source does not trip it.
- **Build gate:** `scripts/landingBuild.mjs` reads the files in `generateBundle` and fails the build when the landing flag is on and `process.env.VERCEL_ENV === "production"` while any marker remains. Local builds and Previews are not blocked. From LR-D3a the gate also prints its list with `console.error` before failing, because vite-plugin-pwa still runs and its own error (no `dist/.vite/manifest.json`) is the one Vite shows last. This is the stated, narrow exception to LR1; without it, nothing actually stops the page going live while untrue.
- **Tests:** a unit test covers the function (each comment form, a marker mid-sentence, a file under `__tests__/` that must not count) and checks that `landingBuild.mjs` calls it.
- **Launch checklist:** the list in `LANDING_PAGE_SPEC.md` gains "No `UNSHIPPED` or `OWNER REVIEW` markers remain", in LR-D1 with the gate itself.
- **Removing the marker:** the marker comes out in the pull request that ships the feature. That feature gets its own spec after the landing PRs (BACKLOG, section 17).

**Built in LR-D1a (SMS-181).** `scripts/landingLaunchBlockers.mjs` also holds `readLandingSources(root)`, which reads every code and style file under `src/landing/` (fonts skipped), so the test and the build read the same files; types are in `landingLaunchBlockers.d.mts`. Today the only marker is the one in `content.ts`'s header, so a production build with the page on fails, as intended, until the owner signs the copy off. A production build with the page off, as today, is not affected. The first `UNSHIPPED` marker comes with the workflow cards (LR-D1b). Since LR-D1b there are two markers: that header and the `UNSHIPPED` lesson-notes line in `content/workflows.ts`. LR-D3a adds a third, the `OWNER REVIEW` line on "How do we get started?" in `content/faq.ts`, until the contact route is in (LR43).

### 7.9 Prerendering and hydration

The page is prerendered and then hydrated by React (`landingBuild.mjs`, `main.tsx`), and React needs its first client render to match the prerendered HTML exactly. The new interactive sections (role switcher, workflow cards, live register, import mock, Everything included) follow one rule:

- **The prerendered HTML is the no-JavaScript page:** every role panel, workflow card and feature group present and readable, every mock in its final state.
- **The JavaScript look comes from CSS first:** `js:` rules (keyed on `html.js`, which `landing-boot.js` sets before the first paint) hide the other role panels, collapse cards 2 to 5 and put the mocks in their starting state. So there is no flash and no layout shift on load.
- **Attributes that change what the HTML means are added after hydration:** `role="tablist"` and its ARIA, `hidden="until-found"`, `data-playing`. The first client render matches the server's; an effect then adds them.
- An e2e test loads the page with JavaScript on and fails on any React hydration error or warning in the console.
- **Errors never blank the page** (`ENGINEERING_PRINCIPLES.md` §7). Without a boundary, an error thrown while hydrating one section would make React drop the whole prerendered page. Each new interactive section sits in a small error boundary whose fallback is that section's no-JavaScript markup, so the visitor still reads it. Promises the page starts, such as `startViewTransition()`'s, are handled, never left to reject unseen.
- **Known limit:** the `js:` rules assume the page's script loads. If it never does after `landing-boot.js` has set `html.js` (a dropped connection, say), what they hid stays hidden: workflow cards 2 to 5, and the Everything included groups on phones and tablets. The boundary cannot help, because nothing runs. Accepted for now; a fix would have `landing-boot.js` take `js` off again when the script fails to load.

**Built in LR-D1a (SMS-181)** for the live register: `components/SectionBoundary.tsx`, whose fallback is `<LiveRegister still />` (the final state, no effects). `structure.spec.ts` fails on any React hydration error or warning; the fallback was checked by making the register throw on screen (the page kept the final-state register).

## 8. Accessibility

Target unchanged: **WCAG 2.2 AA**, with the AAA items the page already meets (44px targets on touch screens, as `landing.css` sets for `pointer: coarse`; a 2px focus ring at 3:1; no motion under reduced motion).

New or confirmed rules:
- **2.2.2 Pause, Stop, Hide:** nothing moves on its own for more than 5 seconds. The live register and the import mock each play once, under 5 seconds (7.3, 7.6). The workflow cards never rotate on their own (7.5). Anything added later that runs longer gets a visible pause button.
- **2.3.3 Animation from Interactions:** every pointer and scroll effect is off under reduced motion.
- **2.4.11 Focus Not Obscured:** the progress bar is thin and sits above the header; `scroll-padding` stays.
- **1.4.11 Non-text Contrast:** rail segments and the active-link bar reach 3:1 against their background, in both themes.
- **4.1.2 Name, Role, Value:**
  - the role switcher uses ARIA tabs;
  - the FAQ and the Everything-included groups on phones use native disclosure;
  - the workflow cards use the disclosure (accordion) pattern: `aria-expanded` and `aria-controls` buttons, `role="region"` panels labelled by their button, Left/Right/Up/Down/Home/End to move focus;
  - mini-mocks are `role="img"` with a description; nothing inside them can be focused;
  - the current nav link has `aria-current`;
  - the feature list is a tab stop only in the swipe layout (fixes P6, BACKLOG).
- **No hover-only content:** every hover effect is decoration on top of content that is already visible. No card opens on hover (LR17).
- **1.4.1 Use of Color:** the workflow flow is told in text ("Feeds into → …"), not only by arrows or colour.
- **High contrast:** `prefers-contrast: more` and Windows High Contrast are handled (6.5).
- **1.4.10 Reflow:** every section works at 320px wide (1280px at 400% zoom) with no sideways scrolling of the page; only the swipe strip and the role tab row scroll sideways, as designed.
- **1.4.4 Resize text:** fluid headings stay zoomable to 200% (5.2).
- **1.4.12 Text spacing:** nothing clips under the reader's spacing overrides (5.2).
- **Screen readers:** each new control is checked aloud, not only by eye (14).
- **Find in page:** collapsed workflow panels use `hidden="until-found"` where the browser supports it, and its `beforematch` event opens that card, so a visitor's Ctrl+F still finds the text. Elsewhere they use plain `hidden`. Closed `<details>` already behave this way in current browsers.
- Headings stay one `h1`, an `h2` per section and `h3` for items. The new sections are labelled with `aria-labelledby`.

## 9. Browsers and devices

| Target | Rule |
|---|---|
| Chrome/Edge and Samsung Internet (Blink), Firefox (Gecko), Safari and iPadOS (WebKit) | Last two versions, and Safari 16.4 or later (Tailwind 4's floor), as in `LANDING_PAGE_SPEC.md` and `DESIGN_PRINCIPLES.md` §10. Firefox has released every two weeks since 155 (September 2026), so "last two versions" is only about a month there; Firefox ESR is also supported and gets the static path if it predates 159. |
| Scroll-driven effects | Inside `@supports (animation-timeline: …)`, with `animation-duration: 1ms` (P1). Static where unsupported (Safari before 26, Firefox before 159). |
| Colour tokens | Not used: `light-dark()` (Safari 17.5 and later). LR14 keeps dark mode on Safari 16.4–17.4, so the two plain dark blocks stay, guarded by a test. **Gotcha, for anyone revisiting this:** a later custom-property declaration always wins, even if the browser cannot use its `light-dark()` value, so a "fallback first" declaration does not work. A real fallback needs `@supports not (color: light-dark(#000, #fff))`, which would bring the duplication back as a third block. |
| `text-wrap: balance/pretty` | Progressive: ignored where unsupported. |
| Container queries | Safari 16, Chrome 105, Firefox 110. |
| `startViewTransition` | Feature-checked; an instant switch elsewhere. |
| `prefers-contrast`, `forced-colors` | Media queries; ignored where unsupported (6.5). |
| `hidden="until-found"` | Feature-checked; plain `hidden` elsewhere (8). |
| Phones (320–430px) | Hero headline 2.75rem from 320px to 375px (LR26, the `clamp()` floor); no sideways page scroll at 320px (8); swipe strip; bottom bar; tabs scroll sideways; workflow cards stacked vertically; Everything-included groups folded. |
| Tablets (768–1024px) | Stacked features until 64rem, so no sticky-column gaps (3.3). Cards by container queries. |
| Laptops and short windows | Sticky step cards only where a whole card fits (the existing height guards). |
| TVs and 4K (2560–3840px+) | The root grows with the screen. No hover. Focus rings large enough to see from a distance, as they scale with the root. Every control can be reached with a D-pad in DOM order. |

## 10. Security and privacy

- **No new outside origins, scripts or runtime packages.** Fonts stay self-hosted; no analytics, tag managers or motion libraries (`SECURITY_PRINCIPLES.md`, "Minimise the attack surface" and "Third-party trust").
- **No school names, crests or client logos** without the school's written consent. The page is about a system that holds children's information.
- **Screenshots only from the fictional demo school.** Check every new crop for real names before committing.
- **Ready for an enforced CSP (LR31, ASVS 3.4.3).** `vercel.json` already sends a report-only Content-Security-Policy on every path, which still allows `'unsafe-inline'` styles. The landing page is made to run without it:
  - no `style` attribute in the prerendered HTML: the gradients, optical size and sticky offsets become classes (P3), and the privacy cards' `--i` becomes `:nth-child` rules, all in LR-A;
  - the pointer effects set `--x`, `--y` and the tilt through `element.style.setProperty` from script. A CSP does not block style changes made through the CSSOM, only `style` attributes in markup and `setAttribute("style")` (MDN). So the hooks never render a `style` prop on the first render, which would put a `style` attribute in the prerendered HTML;
  - no inline `<script>`: `landing-boot.js` is a file, and the page adds no JSON-LD (7.2);
  - an e2e test serves the page with a strict policy (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`) through Playwright's request routing, and fails on any `securitypolicyviolation` event.

  Enforcing the policy for real is a separate security change, not part of this redesign.
- `public/landing-boot.js` keeps checking only the *name* of the sign-in key, never its value.
- All links to other sites keep going through `OutsideLink` (`noopener noreferrer`, "(opens in a new tab)").
- **Mini-mocks use invented names and figures only**, never demo-school or real data.
- **Every claim true at launch:** the build gate in 7.8 stops a production build while any `UNSHIPPED` or `OWNER REVIEW` marker remains.
- Nothing on the page collects personal data. A contact form is out of scope; it would need bot defence and a privacy notice of its own.

## 11. Performance

- Fonts drop from four files (about 167 KB) to two (about 95 KB). Only Fraunces and Plus Jakarta Sans are preloaded, as today.
- Screenshots stay lazy, at three widths, one theme twin downloaded.
- **The page's JavaScript is mostly React** (hydrating the whole page). Measure the landing bundle before and after with `npm run build`, and record its size in `LANDING_PAGE_SPEC.md`. No code splitting unless a new piece turns out heavy. The live register, the workflow mini-mocks and the import mock are HTML and CSS, and need no dynamic `import()` (7.3, 7.5, 7.6). The page is longer now; measure the prerendered HTML size too.
- Animated properties are only `transform`, `opacity` and `clip-path`, plus `background-color` on the mocks' marks. No layout-affecting animation, with **one stated exception**: the workflow cards' `flex-grow` change (7.5), contained with `contain: layout` and instant under reduced motion.
- Pointer listeners are attached only while the pointer is over the hero or a card, and use `requestAnimationFrame`.
- **Budget (LR29, `DESIGN_PRINCIPLES.md` §8):** every code PR records, before and after, in its description: Lighthouse mobile LCP and CLS for the landing page, and INP for the new controls (opening a workflow card, switching a role tab, Replay), measured with Lighthouse's timespan mode or the DevTools Performance panel, since a page-load run cannot measure INP. Targets: LCP 2.5 s or less, INP 200 ms or less, CLS 0.1 or less. Two known LCP risks:
  - the hero screenshot is `loading="lazy"` (with `fetchpriority="high"`), which is how only one theme twin downloads, but lazy loading can delay the LCP image. If LCP misses, the hero's twin for the current theme (known from `html.dark`, set by `landing-boot.js` before the first paint) loads eagerly and the other stays lazy;
  - the headline rise (6.3) hides the `h1` for up to 0.7 s, and a hidden element cannot be the LCP. If LCP misses, the rise starts with the heading partly visible.
- **Built in LR-C1:** `public/landing-boot.js` adds one `<link rel="preload" as="image" fetchpriority="high">` per hero picture for the theme it has just applied: the phone shot behind `media="(max-width: 47.99rem)"`, the laptop shot (with the hero's `imagesrcset` and `imagesizes`) behind `media="(min-width: 48rem)"`. Only the matching one fetches, the `<img>` tags stay lazy, and the other theme's twin still never downloads; `landingBoot.test.ts` checks the names, widths and sizes against the hero. On phones the hero picture stays the LCP element, so the rise needs no head start. The LCP load delay is gone, but LCP is still over 2.5 s: the rest is render delay while the fonts and scripts share the simulated slow link (LR-C1's pull request has the numbers).

## 12. Code changes

| File | Change | PR |
|---|---|---|
| `src/landing/landing.css` | Changes: <ul><li>the new palette's tokens in both dark blocks (B2);</li><li>gradient classes (P3);</li><li>`@utility ld-btn-accent`, `ld-btn-primary`, `ld-btn-outline` (P4; named by role, so the palette change in LR-B2 needs no renaming);</li><li>`animation-duration: 1ms` (P1);</li><li>`dvw` (P9);</li><li>type tokens (`--text-*`, 5.2; B1), radius tokens and the `--raised` shadows (6.4; B2).</li></ul> It was 588 lines after LR-A; LR-B1 moved the motion rules into `landing-motion.css`, leaving it at 450 lines; LR-B2's palette and shapes take it to 482. Counted as ESLint counts TypeScript (blank lines and comments skipped), it was 589 after LR-D2a, and Everything included would have taken it to 624, so LR-D2b moved the drawn sections' styles into `landing-sections.css`, leaving 410; the section's rules bring it to 445 (LR42). | A, B1, B2, D2b |
| `src/landing/landing-sections.css` (new) | The live register, import mock and workflow card styles, moved out of `landing.css` unchanged and loaded right after it (`main.tsx`), so the cascade order is the same. Its `color-mix()` colours carry the plain fallback that Tailwind used to add (LR42). LR-D3a adds the FAQ's few rules; LR-D3b the role tabs and their first-paint rule. | D2b, D3a, D3b |
| `src/landing/landing-motion.css` (new) | Every animation and transition, and the reduced-motion backstop last, moved out of `landing.css` unchanged and loaded right after it (`main.tsx`), so the cascade order is the same. The new effects (6.3) go here. LR-B2 points the hero's shrink corner at `--radius-lg`. LR-C1 adds the headline rise, the progress bar, the pointer effects and the theme cross-fade, and the gentler zoom. | B1, B2, C1 |
| `src/landing/landing-contrast.css` (new) | The `prefers-contrast: more` and `forced-colors: active` rules (6.5), loaded last (`main.tsx`), so they win over both other files. Plain CSS, about 80 lines; LR-C1 adds the spotlight, the progress bar, the rail and the current nav link; LR-C2 the step picture frames; LR-D2b the Everything included groups; LR-D3a the FAQ questions; LR-D3b the role picture frame and the chosen tab's edge. | B2, C1, C2, D2b, D3a, D3b |
| `src/landing/components/ThemedImage.tsx` (new) | The light and dark `<img>` pair, used by `Screenshot.tsx` and `PhoneShot` (P5). | A |
| `src/landing/components/FeatureStory.tsx` | Split into `StoryList.tsx`, `StorySticky.tsx` and `SwipeControls.tsx`. Tab stop only in the swipe layout (P6); the swipe buttons gain a `title` (1.3). Progress rail and title links (C1). | A, C1 |
| `Hero.tsx`, `CtaBand.tsx`, `PrivacyBand.tsx` | Classes instead of inline gradients (A); fluid type tokens and eyebrows, also in `StoryList.tsx` (B1); headline rise, tilt and spotlight (C1); the privacy cards' container queries (C2). | A, B1, C1, C2 |
| `Header.tsx`, `BottomBar.tsx` | Button utilities (A); section highlighting (C1). | A, C1 |
| `src/landing/components/ProgressBar.tsx` (new) | The scroll-progress bar (6.3). | C1 |
| `Headings.tsx`, `StepCards.tsx` | Optical size by class per heading size, and sticky offsets by class, instead of inline styles (P3, A). Fluid type tokens; `text-wrap`; eyebrows (B1). The step pictures in a plain frame, and the list as a size container (C2). | A, B1, C2 |
| `src/landing/components/Screenshot.tsx` | Optional `width` and `height`, for the 4:3 step crops (C2). | C2 |
| `package.json`, `package-lock.json` | `@playwright/test` 1.63 → 1.66 (LR22). The app's e2e uses it too, and that suite runs against production Firebase, so LR-A runs the landing suite in full and one app spec, not the whole app suite. | A |
| `src/landing/hooks/usePointerVars.ts`, `useCurrentSection.ts` (new) | The pointer effects (the tilt and the spotlight share one hook) and section highlighting. | C1 |
| `public/landing-boot.js` | Preloads the current theme's hero picture (section 11). Tested by `landingBoot.test.ts`. | C1 |
| `src/landing/components/FaqSection.tsx` (new), then `RoleSwitcher.tsx` (new) | The FAQ (7.2; D3a), then the role switcher (7.1; D3b). | D3a, D3b |
| `src/landing/components/LiveRegister.tsx`, `WorkflowCards.tsx`, `mocks/` (new) | The live register and the shared mini-mock pieces (`MockWindow`, `MockRow`, `MockMark`, `MockButton`, `MockStatus`; D1a), then the workflow cards, their five mocks and two more pieces (`MockChip`, `MockScore`; D1b), then the Import section, its mock and the shared play-once logic (`ImportSection.tsx`, `ImportMock.tsx`, `ReplayButton.tsx`, `hooks/usePlayOnce.ts`; D2a) (7.3, 7.5, 7.6). | D1a, D1b, D2a |
| `src/landing/components/SectionBoundary.tsx` (new) | The error boundary for interactive sections (7.9). | D1a |
| `src/landing/components/ImportSection.tsx`, `EverythingIncluded.tsx` (new) | The Import and Everything included sections (7.6, 7.7). | D2a, D2b |
| `scripts/landingLaunchBlockers.mjs` and `.d.mts` (new), `scripts/landingBuild.mjs` | `findLaunchBlockers()` and `readLandingSources()`, and the production build gate that uses them (7.8), the one change to `landingBuild.mjs` until LR-D3a made the gate print its list of markers before failing. | D1a, D3a |
| `src/landing/theme.ts` | Cross-fade on theme change (LR15); tested by `landingTheme.test.ts` (new). | C1 |
| `src/landing/LandingPage.tsx` | Renders the new sections in the order of section 4. | D1a to D3 |
| `src/landing/content.ts` | Copy for new sections, nav links, step visuals, the live register's names and description, the workflow cards, the import tiles, the feature index with its exclusion and fold lists, the trust-strip item; `OWNER REVIEW` and `UNSHIPPED` markers. It is 199 lines today and the new copy adds several hundred, so LR-D1a split it into `src/landing/content/` (one file per section, re-exported from `content.ts`, which keeps only its header and the `export *` lines) before it reaches the 600-line limit. | C, D |
| `src/landing/__tests__/landingTokens.test.ts` (new) | Fails when the two dark token blocks in `landing.css` differ (P2). From LR-B1 it also checks the motion file (imported right after `landing.css`, the backstop last, no motion left in `landing.css`) and the two font families (only Fraunces and Plus Jakarta Sans, matching the preloads in `landing.html`). From LR-B2 it checks the import order of all three stylesheets, that `landing-contrast.css` holds both high-contrast blocks, and that nothing sets `forced-color-adjust`. From LR-D2b it reads `landing-sections.css` too, imported second, and holds every stylesheet in `src/landing/` to the 600-line cap. | A, B1, B2, D2b |
| `src/landing/__tests__/landingContrast.test.ts` (new) | Every token text and ring pair in both themes (32 each: text, muted, headings and links on each surface, button text and its hover, accent text, the three tints, the badge, white and gold on the bands, focus rings) and the high-contrast lines keep their WCAG minimum (6.1, 6.5). From LR-C1, the privacy card text also passes with the spotlight at its brightest. | B2, C1 |
| `src/landing/__tests__/landingLaunchBlockers.test.ts` (new) | `findLaunchBlockers()` and its wiring into `landingBuild.mjs` (7.8). From LR-D3a it expects three markers (LR43). | D1a, D3a |
| `src/landing/__tests__/landingBoundaries.test.ts` | One line adds `src/lib/attendanceStates.ts` to the shared files the page may reach (LR32). | D1a |
| `src/landing/__tests__/landingFeatureIndex.test.ts` (new) | Every sidebar label is listed, folded or excluded, and no exclusion is stale; the 34 items keep the sidebar's groups, order and names, and no line says a role sees a page hidden from it for now (7.7). | D2b |
| `src/landing/__tests__/landingRoles.test.ts` (new) | Who it's for: four roles in order, each with a sentence and three points of 30 to 120 characters and no figures; no point offers a role a page its menu hides (read from `sidebarNav.ts`'s hidden sets), nor teachers a head of department's registers; the import point names no classes, terms or subjects (7.1, LR44). | D3b |
| `src/landing/__tests__/landingFaq.test.ts` (new) | The FAQ's copy: six to eight questions, no figures, prices, "all or nothing" or promise of help with the move, the import answer in the Import section's words, the two links, the one `OWNER REVIEW` marker, and FAQ as the last menu link (7.2). | D3a |
| `src/landing/assets/fonts/`, `public/licenses/` | Delete Inter and Manrope. | B1 |
| `public/landing/shots/` | Step crops (`step-setup`, `step-people`, `step-register`, 18 files, C2), role screenshots (`role-admin`, `role-teacher`, `role-parent`, `role-student`, 24 files, D3b). `landingContent.test.ts` fails on a missing file and, from LR-C2, on a file the page does not use. | C2, D |
| `e2e/landing/*.spec.ts` | Tests in section 13. LR-B2 split the single `landing.spec.ts` (560 of the 600 lines the lint counts after LR-B1) by topic: `structure`, `motion`, `layout`, `type`, `safety` and the new `contrast`, with the shared helpers in `helpers.ts`. A new test goes in the file for its topic; a file nearing 600 lines splits again. LR-C1 adds `loading` (the hero preload), `pointer` (tilt and spotlight) and `sections` (highlighting, the rail and the title links); LR-C2 adds the container and step-picture tests to `layout` and `loading`; LR-D1a adds `register` (the live register) and the hydration check in `structure`; LR-D1b adds `workflows`; LR-D2a adds `import`; LR-D2b adds `included`; LR-D3a adds `faq`, and the five-link menu check in `layout`. | A to D |

Unchanged (LR1): `vite.config.ts`, `scripts/landingBuild.mjs` (except the launch gate, 7.8), `public/landing-boot.js` (except the hero preload, LR-C1), `landing.html` (it has no Inter or Manrope references), `src/sw.ts`, `vercel.json`.

Code quality: every PR runs `npm run quality`. New hooks and components follow the existing comment style: why, not what.

## 13. Testing

- **Unit (`npm test`):** `landingContent.test.ts` gains checks that:
  - every role and FAQ item has copy;
  - the nav links match section ids;
  - every workflow card, import tile and feature-index item has copy.

  The launch markers are enforced by the build gate and `landingLaunchBlockers.test.ts` (7.8), not by failing `npm test` before launch.
- **Boundaries:** `landingBoundaries.test.ts` gains `attendanceStates.ts` as an allowed shared file (LR32); it still catches any new import that reaches Firebase, the router, the query client or the app shell.
- **Lint:** the new components pass the accessibility lint (`eslint-plugin-jsx-a11y-x`), which already covers the landing page.
- **End to end (`npm run test:e2e:landing`, Chromium, Firefox, WebKit, axe WCAG 2.2 AA, light and dark, 320/375/768/1280/2560px):**
  - reduced motion: no element has a running animation or transition;
  - no JavaScript: role panels stacked, FAQ opens, no hidden content;
  - role switcher keyboard: arrows, Home and End; `aria-selected`; only one panel visible (as built, `roles.spec.ts`: Administrators chosen first and a click chooses another; the tab, panel and label ids agree; arrows wrap, Home and End move the choice with the focus, and only the chosen tab is a tab stop; Tab goes from the chosen tab to its panel and out; the picture does not move when switching at 1280px; only the chosen role's picture loads, near the section and in the current theme; the tabs two by two and at least 44px tall at 320 and 375px; before the script runs, the tab row and only the first role; without JavaScript, four stacked roles with visible `h3`s and no tab row; the frame and the chosen tab's edge in forced colours in `contrast.spec.ts`);
  - FAQ: opens and closes with Enter and Space (as built, `faq.spec.ts`: seven questions, closed at load and after hydration; a click, Enter and Space each open one, and several stay open; no heading inside a summary; the summaries, and the links in open answers, are the tab stops; the demo link opens a new tab and the import link scrolls to Import; no sideways scroll at 320px with every question open; without JavaScript the questions open with a click; and in `layout.spec.ts`, the five menu links fit on one line at 64rem);
  - feature list: a tab stop only at 375px with touch emulation;
  - progress rail: the current segment follows scroll, and a feature title's link makes its item current (from LR-C1, `sections.spec.ts`);
  - the hero preload: only the current theme's hero picture loads, at phone and laptop widths, and from the preload that matches (from LR-C1, `loading.spec.ts`);
  - the tilt and the spotlight follow the mouse and go back when it leaves; nothing tilts on a touch screen or with reduced motion (from LR-C1, `pointer.spec.ts`);
  - the headline ends in place and is never clipped away; the progress bar fills with the scroll, is gold over the privacy band, and is gone with reduced motion (from LR-C1);
  - the step and privacy cards follow their container, not the window: narrowing only the containers on a 1280px window stacks them; each step picture is 4:3 with its space held, loads only near the steps and only in the current theme, and keeps a `CanvasText` frame in forced colours (from LR-C2, `layout`, `loading` and `contrast`);
  - live register: plays once when scrolled to, ends in the final state, Replay restarts it and keeps focus; final state and no Replay under reduced motion and without JavaScript; phone layout at 375px (from LR-D1a, `register.spec.ts`, which also checks the empty start, the one focusable control, the description and that nothing below moves when Replay appears);
  - theme cross-fade: the theme still changes where View Transitions are missing or motion is reduced;
  - workflow cards: one card open at a time; `aria-expanded` follows; Enter/Space open, Left/Right/Up/Down/Home/End move focus; hovering does not open a card; all open without JavaScript; no transition under reduced motion; a vertical stack at 375px; the open card's mock ends in its final state;
  - import mock: plays once when scrolled to, Replay restarts it and keeps focus; final state under reduced motion and without JavaScript;
  - Everything included: groups fold and open at 375px; all open at 1280px (as built, `included.spec.ts`: 11 groups and 34 items; at 375px every group closed after hydration and, before the script runs, from CSS alone; a tap, Enter or Space opens one; at 1280px three columns, no group split, and closing a group moves no other; crossing 64rem opens and closes them but keeps a group the visitor chose; all open without JavaScript; the Import Data link; the summaries and that link are the only tab stops; no sideways scroll at 320px with every group open);
  - the trust-strip item and the Import nav link scroll to the Import section;
  - the P1 rule: computed `animation-duration` is not `0s` on the scroll-linked elements, and in every engine that supports scroll-driven animations, Firefox 162 with Playwright 1.66 included (LR22), the hero shrinks as the page scrolls;
  - high contrast (Playwright's `contrast: "more"` and `forcedColors: "active"`): axe passes, cards keep a visible border, and register marks keep their letters (6.5). From LR-B2 (`contrast.spec.ts`): muted text at full strength, the gold rules and glows hidden, every card outlined under forced colours and only the current story marked. Under forced colours axe runs without its colour-contrast rule, which reads the page's own colours against the system background; the Windows check (section 14) covers colour there;
  - eyebrows are deep amber on light and gold on dark, and the step numbers sit on gold badges (6.1, from LR-B2);
  - a collapsed workflow card opens when its text is found with find-in-page, where `hidden="until-found"` is supported (from LR-D1b, `workflows.spec.ts`, in Chromium, by going to an element inside the closed panel, which runs the same reveal);
  - no React hydration error or warning in the console on load (7.9, from LR-D1a in `structure.spec.ts`), and no layout shift from the new sections on load;
  - at 320px the page has no sideways scroll (1.4.10);
  - with the text-spacing overrides of 1.4.12 injected, no text is clipped (5.2);
  - under the strict CSP of section 10, no `securitypolicyviolation` event fires (LR31, from LR-A);
  - a section whose script throws still shows its no-JavaScript content (7.9; for the live register, checked by hand in LR-D1a, section 18);
  - `aria-current` moves with scroll, and only the linked sections set it (three in LR-C1, five after LR-D); over the hero and the closing banner, and on the live register, Who it's for, How it works and Everything included, no link is current (LR27);
  - only the two font files load (LR6, from LR-B1);
  - the headings follow the type scale at 375, 900 and 1440px and past 1440px, and the eyebrows stay 13px, bold and upper case (5.2, from LR-B1).
- **Other new unit tests:** `landingTokens.test.ts` (P2; from LR-B1 also the motion file and the font families), `landingLaunchBlockers.test.ts` (7.8), `landingFeatureIndex.test.ts` (7.7), `landingFaq.test.ts` (7.2), `landingRoles.test.ts` (7.1).
- **Firefox:** with Playwright 1.66 (LR22), Firefox e2e covers the scroll-driven path. A manual Firefox check stays in section 14 for a real browser.
- **Gotcha (known):** WebKit on Windows stalls transitions part-way; the existing `finish()` workaround stays. Waiting for `networkidle` also stalls in WebKit under parallel runs, though every request has finished (LR-D2a): wait for a section's `data-ready` mark instead (from the LR-D3b review, `loading.spec.ts` and `roles.spec.ts` do).

## 14. Manual checks (each PR)

- Chrome with the DevTools device toolbar: iPhone SE, Pixel 9 or iPhone 16, iPad Mini, and Responsive at 320px (1.4.10); then the device toolbar off at 1280px and at 3840px for TV scale.
- Lighthouse (mobile) on the landing page: LCP and CLS recorded in the PR description (LR29).
- **Firefox 159 or later** (desktop): hero shrink, reveals, closing zoom and progress bar all play (confirms P1).
- Safari or iPadOS if available: the same, plus the theme on Safari 16.4–17.4 if testable (LR14).
- Each with reduced motion on (operating system setting), and once with JavaScript off.
- Browser zoom at 200% at 375px and 1280px: every heading grows and nothing is cut off (5.2).
- Windows High Contrast (Settings, Accessibility, Contrast themes) once per PR from LR-B2: every section readable, controls and cards outlined, focus visible.
- Keyboard only: skip link, header, every control (including the workflow cards and Replay buttons), focus never hidden.
- Screen readers (`DESIGN_PRINCIPLES.md` §6): NVDA with Firefox or Chrome on Windows, VoiceOver with Safari on iOS, and TalkBack with Chrome on Android. The role tabs, the workflow disclosures, the FAQ and each `role="img"` mock should make sense read aloud.
- INP for the new controls, with the DevTools Performance panel (LR29).

## 15. Still open

| # | Question | Recommendation | Needed by |
|---|---|---|---|
| Copy | Approve the new copy: role switcher, FAQ answers, live register sentence, step text, the workflow cards, the Import section, the feature index lines, and the friendlier tone for headings and buttons (owner, 2026-12-27: plain, warm, never cute). Drafts are marked `OWNER REVIEW` in `content.ts`. Two existing claims need a second look: step 2's "Each person gets a sign-in email" (true only where sign-in emails are set up for the school, 6.2), and anything about imports (LR23). | Drafted from claims already on the page and in `docs/compliance/`. | LR-D2 and D3, then launch (the step text was approved for LR-C2, LR38; the live register's for LR-D1a, LR39; the workflow cards' for LR-D1b, LR40; the Import section's for LR-D2a, LR41; the feature index's for LR-D2b, LR42; the FAQ's for LR-D3a, LR43, except the getting-started answer, which waits for the contact route; the role switcher's for LR-D3b, LR44, with two Administrators points corrected and approved at the Chrome check) |

## 16. Pull requests

The page stays off in production for all of them. LR-A to LR-D3 change shipped code (`src/landing`), so each of them gets a version bump, decided with the owner when it is opened (`../VERSIONING.md`). The suggestions are below.

| PR | Contents | Suggested bump |
|---|---|---|
| LR-A: Clean-up | P1 to P6 and P9: the token test, classes instead of inline styles, button utilities, `ThemedImage`, the FeatureStory split and tab stop; Playwright 1.66 and the Firefox scroll check (LR22); `--i` as `:nth-child` rules and the strict-CSP e2e test (LR31); the swipe strip only with JavaScript (LR34). **No visible change**, except that the feature list is no tab stop on desktop, the swipe buttons show their name on hover, and without JavaScript touch phones get the stacked list. | Patch |
| LR-B1: Typography (LR35) | LR6 and section 5: the motion rules moved to `landing-motion.css`, two font families, the fluid type scale, `text-wrap` and eyebrows. | Minor |
| LR-B2: Colour and shape (LR35) | LR16 and sections 6.1, 6.4 and 6.5: palette A with its OKLCH ramps, the token map, softer corners and tinted shadows, and high contrast (LR25). Starts with a swatch page for the owner's approval. Built in SMS-177. | Minor |
| LR-C1: Motion (LR37) | Section 6.3 without the step visuals: progress bar, headline rise, tilt, spotlight, progress rail and title links, gentler zoom, section highlighting, theme cross-fade; the hero preload (section 11). Built in SMS-178. | Minor |
| LR-C2: Layout (LR37) | Section 6.2: container queries and the three step pictures, with the new screenshots (LR13, LR38) and the approved step copy. Built in SMS-179. | Minor |
| LR-D1a: Live register and launch guard (LR39) | 7.3, 7.8, 7.9: the `content/` split, the launch gate, the shared mini-mock pieces, the live register with the mark labels imported from the app (LR32) and its error boundary, and the hydration check. Built in SMS-181. | Minor |
| LR-D1b: Workflow cards (LR39, LR40) | 7.5: the workflow cards and their mocks, the first `UNSHIPPED` marker, their error boundary, and the Workflows nav link. Built in SMS-182. | Minor |
| LR-D2a: Import (LR41) | 7.6: the Import section and mock, the shared play-once logic, the trust-strip item, and the Import nav link in place of How it works. Built in SMS-183. | Minor |
| LR-D2b: Everything included (LR41, LR42) | 7.7: the feature index (34 items, LR24) and its drift test, and the `landing.css` split into `landing-sections.css`. Built in SMS-184. | Minor |
| LR-D3a: FAQ (LR43) | 7.2: the FAQ (with the import question) and the FAQ nav link; a third launch marker on the getting-started answer. Built in SMS-185. | Minor |
| LR-D3b: Who it's for (LR43) | 7.1: the role switcher, with the four role screenshots from a capture script based on LR-C2's (LR44). Built for SMS-186. | Minor |
| LR-E: Docs | Update `LANDING_PAGE_SPEC.md` (fonts, design, accessibility, token list, bundle size). Docs only. The BACKLOG items and the gate's checklist line are handled in the PRs that do the work (LR28, 7.8). | None |

LR-A comes first because the others build on its classes. LR-B1 comes before LR-B2. LR-B2 and LR-C can swap places. LR-D1 to D3 need the owner's copy; D1 also needs the register reference screenshot, and D3 the role screenshots (LR13). D1 comes first, because D2 reuses its mini-mock pieces.

## 17. Docs to create or update

- **This spec:** status line updated as each PR merges.
- **`LANDING_PAGE_SPEC.md`:**
  - the "Fonts" row and the "Design" section (palette, fonts);
  - the motion list;
  - a note to re-check the live register and every mini-mock when the page it copies changes (LR-D1, with the mocks);
  - the launch checklist line "No `UNSHIPPED` or `OWNER REVIEW` markers remain" (LR-D1, 7.8);
  - the accessibility notes for the new controls, and the high-contrast rules (6.5);
  - the final token list (6.1);
  - the bundle size, and the LCP and CLS figures (LR29).

  The link to this spec was already added in SMS-174.
- **`../BACKLOG.md`:** close "Feature list tab stop on desktop" and tick the matching launch checklist line in `LANDING_PAGE_SPEC.md` (LR-A, LR28); note the landing part of "Dialog and page sizes in dvw" as done (LR-A); "Lesson notes into assignments" (make an assignment from a lesson note, and attach notes to any assignment) was **added in SMS-174**, with its own spec to be written after the landing PRs; shipping it removes the `UNSHIPPED: lesson-notes-to-assignments` marker, which LR-D1 adds with the build gate (LR19).
- **`../guides/USER_GUIDE.md`:** describe Lesson Notes → Assignments when that feature ships (not before).
- **`CHANGELOG.md`:** bullets under `## Unreleased` in each PR.
- **In code:** a short comment at the top of each new hook and component, and in `landing-motion.css` for each new effect (why, and its fallback).

## 18. Review history

- 2026-12-27: first draft, after the study of both sites and the code review. LR1 to LR4 answered by the owner; LR5 to LR15 proposed.
- 2026-12-27: the owner answered LR5 to LR15. Changes from the draft:
  - a new palette (three options in 6.1; LR16 open);
  - the live register added (7.3: register marking, its own section, plays once with Replay, phone version);
  - dark mode kept on Safari 16.4–17.4, so `light-dark()` was dropped in favour of a token test (P2).
- 2026-12-27: palette chosen (LR16). The owner asked for something close to today's navy but warmer, rather than the three new palettes. A second swatch page showed three navy-based directions: A navy and gold; B navy, green and gold; C today's navy and sky reworked. Each was shown with two light surfaces (subtle warm, cream) and two dark surfaces (deep navy, warm charcoal). The owner chose A with subtle warm and deep navy, and asked for softer corners, tinted shadows and a friendlier copy tone. Rejected in the first round: Evergreen (forest and cream), Plum and apricot, Navy and teal.
  - Colour-theory sources:
    - 60-30-10: UX Planet "The 60-30-10 rule", freeCodeCamp;
    - colour and trust: Adobe "Best color combinations that build trust";
    - university colour use: the BYU, Rochester and George Mason brand guides;
    - OKLCH ramps: Evil Martians "OKLCH in CSS", LogRocket;
    - hue shifting: Tone Ladder, UX Collective tonal palettes;
    - dark themes: Material Design 2 "Dark theme", Apple Human Interface Guidelines "Dark Mode";
    - warm neutrals: UX Magic, and the APCA discussion on pure white.
- 2026-12-27: the coderabbit.ai "Explore CodeRabbit workflows" element was studied in the owner's Chrome (markup, timings, hover, reduced-motion rules, the phone carousel; section 3.2). The owner added LR17 to LR21:
  - the workflow cards: Plan → Assignments → Exams → Gradebook → Report cards; visitor-driven; HTML mini-mocks with a flow line and a once-only animation on open;
  - Lesson Notes → Assignments described before it ships, behind a launch gate (7.8);
  - Everything included;
  - Import Data as a selling point.

  Every claim in the new copy was checked against the code and user guide, except Lesson Notes → Assignments, which does not exist yet. LR-D was split into D1 to D3. The header menu became Features, Workflows, Import, Privacy, FAQ.
- 2026-12-27: opened as the docs-only draft PR SMS-174, with the BACKLOG entry for Lesson notes into assignments.
- 2026-12-27: reviewed against the code and the web. The owner answered LR22 to LR25. Corrections:
  - P1: Firefox 159 shipped on 27 Oct 2026, and Playwright 1.66 (10 Dec 2026) bundles Firefox 162, so the "Firefox e2e cannot test it" gotcha was out of date (LR22);
  - imports were called "all or nothing", but rows are saved in batches after the check (LR23);
  - Everything included: 43 sidebar labels counted, and the leave-out, fold and rename choices made (LR24); the reason the list lives in `content.ts` corrected;
  - high contrast added (6.5, LR25);
  - the live register copies the app's real **Fill** picker and its mark list, not a "Mark all present" button;
  - step 2's picture showed a "Sign-in email sent" badge the app does not have;
  - the role switcher respects the pages hidden from students and teachers for now;
  - section 5.1 both removed and kept `--font-sans`; P3 missed two inline styles; the focus ring had no token for the band; gold icons on light areas would fail 1.4.11;
  - the launch gate now scans all of `src/landing/` with a strict comment pattern, in a plain `.mjs` module (the strict pattern was superseded by the second review: any occurrence counts);
  - `content.ts` and `landing.css` splits planned; the five-link header menu and the LR1 exception stated where they were still out of date.
- 2026-12-27: second review against the code and the web. The owner answered LR26 to LR28. Corrections:
  - the hero's phone size was 2.5rem in the type scale, smaller than today's 2.75rem, against the "strong phone headline" principle (LR26);
  - section highlighting did not say what happens on the seven sections with no menu link (LR27);
  - sections 16 and 17 disagreed on which PR closes the two BACKLOG items (LR28);
  - the launch gate's "comment forms only" pattern would have missed the `OWNER REVIEW` already in `content.ts`, which sits mid-sentence; any occurrence now counts;
  - `hidden="until-found"` conflicted with the no-JavaScript "every card open" rule, so a prerendering and hydration rule was added (7.9);
  - type tokens renamed from `--step-*` to `--text-*`; zoom (1.4.4) and reflow at 320px (1.4.10) added; the progress bar gets the P1 duration; `--primary` no longer claims the focus ring; Up and Down keys in the vertical workflow stack; 44px targets are for touch screens; teachers can import too; no `FAQPage` markup.
- 2026-12-27: third review against the code and the web. The owner answered LR29 and LR30. Corrections:
  - a performance budget added (LCP and CLS, LR29), with the two known LCP risks: the lazy hero screenshot and the headline rise;
  - forced colours described correctly: gradients and shadows are dropped, `url()` images are kept, and `forced-color-adjust` was never the way to hide anything;
  - the privacy cards go up to four columns, not two; radius tokens override Tailwind's defaults on the landing page; leads use `text-lead`, not `text-lg`;
  - the live register has eight students, to match **Fill 8**; the role tabs use automatic activation; Up and Down keys added to section 8 and the e2e list;
  - the import spec citations now link to their real paths; `LandingPage.tsx` added to the code table; the `landing.css` split moved to whichever PR first passes 600 lines;
  - "Each PR gets a version bump" excluded the docs-only LR-E; copy approval is needed from LR-C (step text); D1 needs the register reference screenshot;
  - the "link to this spec" doc task was already done in SMS-174; the "does not back up" wording was ambiguous; the boundaries test's reach stated exactly; a superseded first-review entry marked (LR30).
- 2026-12-27: fourth review, against `DESIGN_PRINCIPLES.md`, `ENGINEERING_PRINCIPLES.md`, `SECURITY_PRINCIPLES.md` and OWASP ASVS 5.0. The owner answered LR31 to LR33. Changes:
  - a new section 1.3 maps the redesign to the three documents and to ASVS, and says where it differs on purpose (LR33);
  - "for when a CSP is written" was out of date: `vercel.json` already sends a report-only CSP. The page is now made ready for an enforced strict policy and tested under it (LR31). The old claim that `element.style.setProperty` falls under `style-src-attr` was wrong: a CSP does not block CSSOM changes;
  - the mark labels are imported from the app, not copied (LR32);
  - added from the principles: INP in the budget, text spacing (1.4.12), the 12px floor for mock text, the app's date style in mocks, screen-reader checks, error boundaries that fall back to the no-JavaScript markup, and Samsung Internet in the browser list (it was in `LANDING_PAGE_SPEC.md` but missing here).
- 2026-12-29: LR-A built (SMS-175). P1 turned out not to be a live Firefox bug (section 1.2); the `1ms` guard stays. A pixel diff against the SMS-174 build showed no change in Chromium or Firefox at 320 to 2560px in both themes; WebKit on Windows differed from itself between runs, so it was not used for exact comparison. `landing.css` is 588 lines, so LR-B, which adds tokens and high-contrast rules, moves the motion rules into `landing-motion.css` first (section 12).
- 2026-12-29: pre-PR review of LR-A. It found that without JavaScript, touch phones still drew the swipe strip, which the list's JavaScript-only tab stop left unscrollable by keyboard; the strip now needs JavaScript (LR34), with an e2e test. The outline button's hover tint became a variable, so the hero's hover matches the SMS-174 build exactly; the header's differs only in two anti-aliased pixels on its left edge, in Chromium dark mode (at most 4 of 255), with the same computed colours. The pixel diff (Chromium and Firefox, 320 to 2560px, both themes) was otherwise identical. Stale lines here were corrected (glow class names, `landing.css` length, the P1 test, the LR-A summary), and the P table marks what LR-A fixed.
- 2026-12-29: LR-B1 built (SMS-176), after LR-B was split in two (LR35). The motion rules moved to `landing-motion.css` unchanged; the built stylesheet holds the same rules, and a pixel diff against the SMS-175 build (Chromium and Firefox, 320 to 2560px, both themes, motion on and off) was identical. Inter and Manrope are gone; numbers use Plus Jakarta Sans, which has tabular figures. The four `--text-*` tokens carry their own line heights (1.05, 1.1, 1.15 and 1.55). Measured in the browser: the hero is 44px at 375px and 76px at 1440px, the section headings 32px and 48px, and the smallest text is the 13px eyebrow. `max-w-[68ch]` turned out not to limit the measure in this font (5.2), so the privacy paragraph uses `max-w-2xl`. The text-spacing test (1.4.12) and the 200% zoom check are left for a later PR. Lighthouse mobile (local, median of three runs, LR29): LCP 3.6 s before and 3.1 s after, CLS 0 both, fonts 169 KB in four files before and 95 KB in two after. LCP is still over the 2.5 s target: its element is the hero's phone screenshot, and almost all of the time is render delay from main-thread work, not loading, so it belongs to the budget work in LR-C (section 11).
- 2026-12-29: pre-PR review of LR-B1. No correctness bugs; Firebase is untouched and the page still loads nothing from other sites. Browser probes on a local build: with the 1.4.12 text-spacing overrides nothing visible clips or scrolls sideways at 320 to 1280px; at 200% browser zoom everything doubles in a 375px window, while in a 1280px window the headings grow 1.46 times (2.47 times at 400%) and body text doubles, which meets 1.4.4 by the 2.5 times rule (5.2). The owner skipped the manual zoom check (14) for LR-B1. Fixed: the e2e test now checks the 13px eyebrow at each width and says "upper case" rather than "small capitals"; a repeated `font-ui` class came off the feature numbers; the spec's test lists (12, 13) and the code-comment rule (17) now name `landing-motion.css` and the new checks, and `landing.spec.ts` has a split rule (560 of 600 counted lines). Left for LR-B2: card and story titles now share `--text-card` but keep different optical sizes (60 and 48).
- 2026-12-29: LR-B2 built (SMS-177), after the owner approved the swatch page (LR36). The 560-line `landing.spec.ts` was split by topic first, with no test changed (84 tests, the same results). Palette A, the corner scale and the tinted shadows replace palette B's values; the gold marks and the high-contrast file are new. Checks: `landingContrast.test.ts` passes all 64 token pairs and the high-contrast lines, and fails when a muted text or line value is lightened; the forced-colours e2e test fails when the step cards lose their border. Under forced colours axe's colour-contrast rule reads the page's own gold eyebrows against the system background (1.6:1), which a real contrast theme never shows, so that one run skips the rule and the owner's Windows check covers colour there.
- 2026-12-29: pre-PR review of LR-B2. No correctness bugs; Firebase, the app and `vercel.json` are untouched, and the page still loads nothing from other sites. Fixes: navy 400 became `--color-navy-400` (the hero glow and both dark high-contrast lines), the token test also checks `landing-motion.css` for `forced-color-adjust`, and 6.4, 6.5 and this section were brought up to date. Browser probes on a local build: under forced colours the gradients and glows drop out and the badges take system colours; with more contrast the step cards get 2px borders and the gold rules hide (Chromium and Firefox); no sideways scroll at 320px or at 200% zoom; the badges do not clip with the 1.4.12 text-spacing overrides; 15 tab stops before and after. Lighthouse mobile, median of three local runs: LCP 3.10 s on main and 3.12 s on LR-B2, CLS 0 on both (no change; LCP is still over the 2.5 s target, a known LR-C item). The landing CSS grows by 291 bytes gzipped.
- 2026-12-29: LR-C1 built (SMS-178), after LR-C was split in two (LR37). The motion in 6.3 is in, except the step visuals (LR-C2), with the high-contrast rules for the rail, the current nav link and the progress bar (6.5). The hero preload (section 11) removed the LCP load delay: Lighthouse mobile, local, median of three, LCP 3.07 s before and 2.95 s after, CLS 0 both; LCP is still over 2.5 s, from render delay while the fonts and scripts share the simulated slow link. The theme switch's slowest interaction was 136 ms with the CPU slowed four times (INP target 200 ms). The landing scripts and styles grow by 1.9 KB gzipped and the prerendered HTML by 0.4 KB. Checks: `npm test`, lint, `tsc` and the landing e2e in Chromium, Firefox and WebKit pass; the new tests fail when the preload loses its `media`, when the tilt ignores reduced motion, or when the spotlight is made bright enough to hurt the card text. Tab stops go from 15 to 20 (the five feature-title links), and nothing scrolls sideways at 320px.
- 2026-12-30: LR-C2 built (SMS-179), with LR38. The three step crops come from the public demo school, captured in a separate Playwright window where the owner picked Administrator; the first run saved light twice, because the demo labels its theme button "Switch to dark mode", so the script now finds the button by its label and stops if the theme does not change. Every crop was checked for real data before use (fictional names, `.test` addresses). The new pictures add about 75 KB per visit at 800px and 170 KB at 1600px (lazy, below the fold; the old step pictures were mostly copies already loaded higher up). Lighthouse mobile, local, median of three: LCP 2.96 s on `main` and 2.88 s on LR-C2 (noise), CLS 0 both. Probes: no sideways scroll at 320px or at 200% zoom, no console warnings, and the same tab stops as `main` (no new controls). A one-column step card at 767px measured 853px tall with a full-width picture, too tall to stick, so stacked pictures are capped at 20rem (614px card, fits from 736px of height). The new tests fail when a step file is missing or unused, when the containers are replaced by window breakpoints, and when the frame loses its forced-colours border.
- 2026-12-30: LR-D1a built (SMS-181), with LR39. `content.ts` is now one import point over seven files in `content/`. The launch guard fails a production build with the page on, listing `src/landing/content.ts:2  OWNER REVIEW`; Preview builds and a production build with the page off pass. The live register follows the LR-C2 capture, without the totals line the spec first described, which the app does not have. Lighthouse mobile, local, median of three: LCP 2.96 s on `main` and 2.96 s on LR-D1a, CLS 0 both. The landing scripts and styles grow by 3.3 KB gzipped (86,732 to 90,078 bytes) and the prerendered HTML by 1.3 KB gzipped (two copies of the mock, phone and laptop). Probes: no sideways scroll at 320px or at 200% zoom, no console warnings, the smallest text in the mock 12px, and one more tab stop (Replay) only after it has played. The first screenshots showed Replay pushing the page down when it appeared, so its room is now held from the first paint. Mutation checks: removing the gate call, using a demo-seed name, renaming a mark in `ATTENDANCE_STATE_LABELS`, dropping the empty start state and moving it out of the motion guard each fail a test; making the register throw on screen left the final-state fallback in place, with no hydration error.
- 2026-12-30: LR-D1b built (SMS-182), with LR40. The launch guard now lists two markers, `content.ts`'s header and the `UNSHIPPED` lesson-notes line in `content/workflows.ts`; Preview builds and a production build with the page off pass. Lighthouse mobile, local, median of three: LCP 2.90 s on `main` and 3.08 s on LR-D1b, CLS 0 both, TBT under 65 ms. A build without the section measured 2.93 s, so the 0.18 s is the section's hydration; drawing the peeks later and a `Suspense` boundary did not change it, and loading the section's code on its own would need a streaming prerender (`renderToString` cannot wait for it). The landing scripts and styles grow by 4.1 KB gzipped (90,253 to 94,400 bytes) and the prerendered HTML by 2.7 KB gzipped (five mocks). Probes: no sideways scroll at 320px, at 200% zoom or at 375px, whichever card is open; the smallest mock text 12px; no console warnings; six more tab stops (the five card buttons and the Workflows link). The first screenshots showed "How it works" wrapping in the header at 1024px, so the links lost a little padding. The first tests found the `:first-child` rules missing the first card (the flow line came first in the row); it now comes last. Mutation checks: dropping the `UNSHIPPED` marker, a wrong "Feeds into", opening on hover, opening on arrow keys (which first survived, because the key sequence ended on Home; the test now checks after every key) and dropping the first-paint rule each fail a test; making the section throw after hydration left every card open and stacked, with no hydration warning.
- 2026-12-30: LR-D2a built (SMS-183), with LR41. The play-once and Replay logic moved out of the live register into `usePlayOnce` and `ReplayButton`, with the register's tests unchanged. The launch guard still lists the same two markers. Lighthouse mobile, local, median of three: LCP 3.10 s on `main` and 3.07 s on LR-D2a, CLS 0 both, TBT 24 ms and 56 ms. The landing scripts and styles grow by 2.2 KB gzipped (94,465 to 96,709 bytes) and the prerendered HTML by 1.7 KB gzipped. Probes: no sideways scroll at 320px, at 375px or at 200% zoom; the smallest mock text 12px; no console warnings; two more tab stops (the trust-strip link, and Replay once the mock has played; Import replaces How it works in the menu). The trust strip fits five columns at 1024 and 1280px and stacks at 375px. In WebKit, under parallel runs, `layout.spec.ts`'s wait for "networkidle" stalled once the section was added, though no request was open (it passed every time on `main` and on a build without the section), so that test now waits for hydration instead. Both Replay tests read the start state while the animation was already running, which also failed on `main` in WebKit; they now check that Replay rebuilds the mock, and the first test still checks the start state. Mutation checks: a wrong typed score, dropping the start-state rule and Replay losing focus (caught in WebKit, where a click does not focus a button) each fail a test; making the section throw while playing left the final state, with no hydration warning.
- 2026-12-30: pre-PR review of LR-D2a. No correctness bugs; Firebase is untouched, and the page still loads nothing from other sites. Fixes: the mock's done line now reads "3 of 3 documents written successfully.", as the app's does (it had dropped "of 3"); the mock's wording is now tested against the import wizard rather than copied once (7.6); the three e2e checks that wait for the error box poll every 50 ms, because the box shows for only about 1.4 s and the default back-off could miss it on a slow run; the animation's length is 4.5 s, not 4.4 s; the first-draft lines in 7.6 point to LR41; and the LR-D1a gate paragraph names both markers.
- 2026-12-30: LR-D2b built (SMS-184), with LR42. This section's rules would have taken `landing.css` past the 600-line cap (589 lines to 624, counted as ESLint counts), so this PR splits it first: the drawn sections' styles moved to `landing-sections.css`, and every built rule is the same, in the same order, except the workflow line's colour, whose `color-mix()` fallback is now written out (Tailwind processes only `landing.css`). The launch guard still lists the same two markers. Lighthouse mobile, local, median of three: LCP 3.07 s on `main` and 3.20 s on LR-D2b, CLS 0 both, TBT 34 ms and 53 ms; the prerendered HTML grows by 1.9 KB gzipped (the 34 lines) and the landing scripts and styles by 2.1 KB. Probes: no sideways scroll at 320px, at 375px or at 640px (1280px at 200%), with every group open; the section's smallest text is 14px, after the 13px eyebrow; 11 more tab stops on phones (the summaries) and 12 on desktop (with the Import Data link). In Firefox the import and register layout-shift checks failed by 0.0002px once the new section sat between them and How it works, a rounding of `top + scrollY` after scrolling; they now compare within half a pixel, which still fails on any real shift. Mutation checks: an extra sidebar label, a renamed excluded label, a dropped item and a line saying students download report cards each fail `landingFeatureIndex.test.ts`; dropping the first-paint rule fails the phone first-paint test; making the section throw shows the fallback with every group open and no hydration warning.
- 2026-12-30: pre-PR review of LR-D2b. No correctness bugs; Firebase is untouched, and the page still loads nothing from other sites. Fixes: the first draft of this entry, LR42, 7.7 and section 12 said `landing.css` had passed the cap in LR-D1b (627 and 652 lines); that count took comment lines that do not start with `*` as code. Counted as ESLint counts, it was 566 after LR-D1b and 589 after LR-D2a, so the split belongs to this PR after all, and `landingTokens.test.ts` now holds every landing stylesheet to the cap, counted the same way. On desktop the groups now sit in three fixed column wrappers instead of CSS columns, so closing a group no longer moves others between columns. A group find-in-page opens now counts as the visitor's, as a click does, so crossing 64rem leaves it open. Six comments and the file table in `LANDING_PAGE_SPEC.md` named the wrong stylesheet after the split. The hidden-page check is described as the word check it is, and it now skips a hidden page that is left out of the list instead of failing on it. The changelog no longer lists the stylesheet split, which visitors cannot see. 7.9 records the known limit when the page's script never loads. INP stand-in, Chromium with the CPU slowed 4x, the slowest of each event's duration, clicked once the scroll has settled: opening a group 72 to 112 ms at 375px and 56 to 64 ms at 1280px, against 160 to 176 ms for opening a workflow card on the same run; under the 200 ms target (section 11).
- 2026-12-30: LR-D3a built (SMS-185), with LR43. The FAQ is static markup: seven native `<details>`, closed until opened, with no state, effect or error boundary, so it adds nothing to hydration. The menu's fifth link is FAQ, and a new layout test checks that all five fit on one line at 64rem. The launch guard now lists three markers; the third is the getting-started answer, until the contact route is in. Two existing tests changed with the menu: the keyboard-order test now tabs ten times to reach Try the demo, and the highlighting test checks the underline on the FAQ link, the last one it scrolls to. Bytes: the landing scripts and styles grow by 0.9 KB gzipped (98,475 to 99,328 bytes), and the prerendered HTML by 0.8 KB (19,964 to 20,772). Lighthouse mobile, local, median of three: LCP 3.20 s on `main` and 3.19 s on LR-D3a, CLS 0 both, total blocking time 37 ms and 39 ms. Probes: no sideways scroll at 320px, 375px or 200% zoom, every summary at least 48px tall, the smallest text the 13px eyebrow, and no console warnings. Mutations: a figure or "all or nothing" in an answer, a missing FAQ link, and a heading inside a summary each fail a test. Removing `.ld-faq-card` from the forced-colours border list fails nothing, because the card's own border already shows in forced colours; the rule is kept to match the other cards. Found in passing: when the gate fails a production build, the service-worker plugin's own error (no `dist/.vite/manifest.json`) is printed instead of the gate's list of markers; the build still exits 1. `findLaunchBlockers()` was run directly to list the markers.
- 2026-12-30: pre-PR review of LR-D3a. No correctness bugs; Firebase is untouched, and the page still loads nothing from other sites. The demo's role picker was checked live: it offers Administrator, Teacher, Parent and Student, as answer 1 says. Fixes: answer 3 said staff "can open a register and keep marking with no connection", but offline use needs a tab already open and signed in, and only the day's registers are fetched ahead (`OFFLINE_ATTENDANCE_SPEC.md`, Limits); it now says "Staff who are already signed in can keep marking the day's registers when the connection drops", approved by the owner, and `landingFaq.test.ts` holds that wording. The launch gate now prints its list of markers before failing, so it is no longer hidden behind vite-plugin-pwa's error (found while building LR-D3a, in the entry above); a production build with the page on now shows all three. The heading comment in `LandingPage.tsx` and the Structure line in `LANDING_PAGE_SPEC.md` now say the FAQ has no `h3`; the `landing-sections.css` header no longer says the FAQ rules moved there; section 4 records that the menu has about 20px to spare at 64rem with a Windows scrollbar, which the layout test (run without one) would miss; and `faq.spec.ts` says why it waits on Everything included's ready mark.
- 2026-12-30: LR-D3b built (SMS-186), with LR44. The first capture went wrong and was set aside (`raw-try1/`): the demo's picker has a senior and a regular teacher under one Teacher button, so the four-role order slipped (the Teachers picture was a head of department's, and no Student was captured), and the demo banner and tour pop-ups were still showing. The capture script now reads each role's header badge and refuses a wrong role, an open banner or a pop-up, and saves only the 1280×800 below the demo's own header, which has Switch role, a DEMO badge and Logout, none of them in the app. Every picture shows the demo's Christmas break card, so they are recaptured from 11 January 2027 before the PR. Checking the approved copy against the app found that imports cover students and records but not classes, terms or subjects, so the second Administrators point now says "Set up classes, terms and subjects, and import students and past records from spreadsheets", and the third ends "see who changed what in the audit log", in Everything included's words; the owner approved both at the Chrome check. The tabs are pill buttons two by two on phones rather than a sideways-scrolling row (7.1 said it would scroll), and each panel is a tab stop, as the APG advises. The launch guard still lists the same three markers. Bytes: the landing scripts and styles grow by 1.3 KB gzipped (99,343 to 100,619 bytes), and the prerendered HTML by 1.2 KB (20,801 to 22,023 bytes); the role pictures are 1.4 MB in all, about 21 KB each at 800px, and load only for the shown role. Lighthouse mobile, local, median of three: LCP 3.20 s on `main` and 3.19 s on LR-D3b, CLS 0 both, TBT 58 ms and 56 ms. Mutations: a Students point offering report cards fails `landingRoles.test.ts`; removing the first-paint rule fails the no-flash test; giving every tab a tab stop fails the keyboard test.
- 2026-12-30: pre-PR review of LR-D3b. No correctness or security bugs; Firebase is untouched, the page still loads nothing from other sites, and the service worker does not precache the role pictures (it takes only js, css, html, png and ico). The copy was checked against the app again: the parent home has announcements, the administrator home pending registrations, and the student menu no report cards, progress reports or disciplinary records. Fixes: the LR-D3b dates said 2026-12-31 (it was 2026-12-30), and LR44, section 15 and the build entry still said the two corrected Administrators points awaited approval, which the owner gave at the Chrome check. `roles.spec.ts` waited for `networkidle`, which already stalled in WebKit (LR-D2a); it now waits for the section's ready mark, and so does `loading.spec.ts`, whose step-picture test had failed 2 runs in 30 in WebKit on `main` too (section 13's Gotcha line now says so). The import check in `landingRoles.test.ts` now fails on classes, terms or subjects anywhere after "import" (it passed "import students, classes…" before). An unused class was dropped, and 7.1 and the component now record that the copy has no marker and that find-in-page cannot reach the hidden roles. Checks the plan listed and the build had skipped: with the section made to throw, its boundary shows the four roles stacked, with visible `h3`s and no tab row, and no hydration warning; no sideways scroll inside the section at 320, 375, 640 (200% of 1280) or 188px (200% of 375), though at 188px the page itself scrolls 22px, from the hero's outline button, as on `main`; the smallest text is the shared 13px eyebrow; two tab stops with JavaScript (the chosen tab and its panel) and none without; no console warnings. Left for the recapture from 11 January 2027: the student picture shows the demo's own "About this demo" button at the foot of its short menu, to keep or frame out then.
