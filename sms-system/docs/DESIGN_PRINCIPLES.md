# Design principles

How the dashboard and the sign-in pages should look and behave. These rules are binding for new and changed UI; they are not a promise that the whole app already meets them. Where the live app falls short, the gap is in [`BACKLOG.md`](BACKLOG.md), not fixed by this document.

**Last updated:** 2026-12-25

Companion documents: [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md) (how the code is built) and [`SECURITY_PRINCIPLES.md`](SECURITY_PRINCIPLES.md) (how it is kept safe). The landing page keeps its own rules in [`miscellaneous-specs/LANDING_PAGE_SPEC.md`](miscellaneous-specs/LANDING_PAGE_SPEC.md); the dialog rules are in [`miscellaneous-specs/DIALOGS_SPEC.md`](miscellaneous-specs/DIALOGS_SPEC.md). The full colour system and token ramps will live in a `DESIGN_SYSTEM.md` written after the clean-ups.

---

## 1. Purpose, scope and status

- **Scope:** the signed-in dashboard and the sign-in pages (login, register, forgot password). The landing page has its own spec; this document links to it rather than repeating it.
- **Target:** [WCAG 2.2](https://www.w3.org/TR/WCAG22/) Level AA, plus a few Level AAA items we have chosen to meet: 44px touch targets (2.5.5), a focus ring of at least 2px at 3:1 contrast (2.4.13), and no motion when the device asks for reduced motion (2.3.3).
- **Status:** binding for new code and for any UI a change touches. There are no retrospective sweeps; existing screens move onto these rules as they are next worked on, in the order the owner schedules (see [`BACKLOG.md`](BACKLOG.md)).
- **Why it exists:** the rules used to be scattered across the dialog spec, the landing page spec, comments in `src/index.css`, `lib/brandContrast.ts` and the backlog, so every feature picked its own colours, sizes and patterns. This gathers them in one place.

## 2. Users and context

- **Seven roles:** super admin, institution admin, senior teacher, regular teacher, student, parent and spectator. Each sees a tailored dashboard.
- **Devices:** staff mostly on laptops; learners and parents mostly on phones. Design for both, phone first (see §10).
- **Language:** Jamaican English. Plain words, no system terms (see §7).
- **Constraint:** the Firebase free tier. The reads a page makes are a design cost, not only an engineering one (see §8).

## 3. Core principles

Each principle gives the rule and what to check in a pull request. The compact mapping to Nielsen's heuristics, the Laws of UX and the WCAG criteria is in §9.

- **Clarity and visual hierarchy.** Each page has exactly one `<h1>`, a title that names the page (§5), and a single clear primary action. Arrange by importance: size, weight, colour and position show what to look at first.
- **Consistency** (Jakob's law; WCAG 3.2.3, 3.2.4). The same thing looks and behaves the same way everywhere: one button style per action type, one delete colour, one empty-state pattern, one word per action.
- **Accessibility** (POUR — perceivable, operable, understandable, robust). Every rule here serves a real person using a keyboard, a screen reader, a small phone or a blocked connection.
- **Feedback and system status** (Nielsen 1; the Doherty threshold of 400ms; WCAG 4.1.3). Every action says what happened: a success toast, a visible loading state, an error tied to its cause. Nothing finishes silently.
- **Error prevention and recovery** (Nielsen 5, 9; WCAG 3.3.1, 3.3.3, 3.3.4, 3.3.7). Confirm destructive actions; warn before discarding typed changes; write errors that say what happened and how to fix it.
- **Simplicity and progressive disclosure** (Hick's law; Miller's law and chunking; Tesler's law). Show what the task needs; put the rest behind a step, a section or a dialog. One primary action per view.
- **Recognition over recall, plus help** (Nielsen 6, 10; WCAG 3.2.6). Show choices rather than ask people to remember them. Help is reachable from where it is needed (the tours, field hints).
- **User control** (Nielsen 3). Escape and Cancel always work; a way back is always visible; undo where it is possible. When a session will sign out for inactivity, warn with enough time to act (WCAG 2.2.1).
- **Performance as design** (§8). A slow page is a broken page, however good it looks.

## 4. Visual design

- **The classic principles**, applied through the spacing scale and the card layout: balance, contrast, proportion, rhythm, repetition, alignment, unity and deliberate white space. White space groups related items and separates sections; it is a tool, not leftover room.
- **Gestalt:** proximity (a label sits next to its field), similarity (one style per action type), common region (cards group related content), continuity and closure (tables, steppers). Related items go close together; unrelated items get space.
- **Grayscale first.** Build the hierarchy in neutrals, then add colour. If the layout reads with colour removed, colour is enhancing it rather than carrying it. This matters here because each school sets its own brand hue: the UI must stay legible and ordered in **neutrals alone**, with brand colour as the roughly 10% signal layered on top — never the thing that carries meaning or hierarchy (see §5, colour).
- **Scanning patterns.** Lay pages out for how the eye moves:
  - **F-pattern** for text- and list-heavy pages (dashboards, tables): the title and the primary action across the top, filters below, then the list.
  - **Z-pattern** for sparse, landing-style pages (the sign-in pages, empty states): the eye sweeps top-left to top-right, then diagonally to the main action at the bottom.

## 5. Decided rules (targets)

**Colour.**
- Neutrals are **slate**, drawn from named tokens with a role, not raw `gray-*` classes: text, muted text (at least 4.5:1 on its surface), surface, and border (at least 3:1 where the border is what marks a control).
- A **60-30-10 balance**: slate surfaces (60), slate text and borders (30), the school's brand accent (10).
- The **primary action** uses the school's brand colour (`--brand-button-bg`), one primary action per view. **Destructive** actions are red-600. **Secondary** actions take a neutral outline.
- **Status colours** (green, amber, red, blue) are never the only cue: always pair them with an icon or a word.
- **Non-text contrast:** icons, chart marks and the visible boundary of a control meet 3:1 against what is behind them (WCAG 1.4.11).
- Rationale, in brief: the neutral is slate with a touch of brand hue so the greys are not dead; steps in a colour are derived by sweeping lightness at a constant hue (`color-mix`/oklch), never invented as new hex. The theory behind this — the wheel, hue/value/chroma, harmony, simultaneous contrast, temperature, symbolism — belongs in the future `DESIGN_SYSTEM.md`, worked through with the real palette. The full **50–900 token ramps** (brand derived per school, neutral, each status colour) are a `DESIGN_SYSTEM.md` deliverable; see [`BACKLOG.md`](BACKLOG.md).

**Type.**
- Nothing under 12px. 14px for body text and tables; 16px for long-form reading.
- The system font stack. No new web fonts in the dashboard.
- Line height about 1.5 for body text. Line length 45–90 characters, with about 75 the ideal for long text.
- Text survives the reader overriding spacing (line height to 1.5×, and paragraph, letter and word spacing) with no clipping or overlap (WCAG 1.4.12).

**Spacing and shape.**
- A 4px spacing grid.
- Corner radius: `rounded-md` for controls, `rounded-lg`/`rounded-xl` for cards.

**Icons.**
- New UI uses lucide icons only; no new PNG icons. The legacy PNG icons in `public/` and the starter template's `lama*` colour names are still in the tree and come out as screens are reworked.
- An icon-only control always carries an accessible name, and where it also has a visible label the two match.

**Focus.**
- One focus ring, at least 2px at 3:1 contrast, visible in both themes.
- Never remove the ring without an equal replacement. Bare `outline-none` is not allowed.
- A focused control is never hidden behind a sticky header, footer or bar; it is scrolled into view (WCAG 2.4.11, AA).

**Targets.**
- At least 24px, or smaller with enough spacing around it (WCAG 2.5.8, AA); 44px on touch (2.5.5, AAA).

**Motion.**
- About 150ms for movement, about 500ms for colour fades.
- No motion when the device asks for reduced motion (`src/index.css` already honours this). Smooth scrolling only when reduced motion is off.

**Themes.**
- Every colour is chosen and checked in **both** light and dark as it is built, not after.
- Dark mode is a parallel set of tokens, not an inversion: very dark slate rather than pure black, off-white rather than pure white, brand and status colours desaturated about 10–15% so they do not glare.
- The device theme (`prefers-color-scheme`) is the default.
- `@media (prefers-contrast: more)` is a target: stronger borders and focus. The high-contrast pass is in [`BACKLOG.md`](BACKLOG.md) and needs the token ramps first.

## 6. Components and patterns

**Reach for the shared piece** rather than build a new one: `DialogShell`/`ConfirmDialog` (see the dialog spec), `InputField`/`PickerField`, the `Table`, `Pagination`, the toasts, `TourButton`, `PublicCard`, `PasswordField`, `OutsideLink`.

**Page anatomy.** Title and primary action at the top, filters, then the content. Every list page defines its empty, loading and error states — they are not an afterthought.

**States.** Every interactive element has distinct default, hover, active, selected, focus and disabled states, told apart by more than colour. Every data view has distinct default, loading, error and success states.

**Notifications.** A toast is announced to assistive tech through a polite `aria-live`/`role="status"` region, stays long enough to read or is dismissible, and is never the only way important information is given (WCAG 4.1.3).

**Semantic HTML** (accessibility lint covers the landing pages today; widening jsx-a11y across `src` is in [`BACKLOG.md`](BACKLOG.md)):
- One `<main>` per page, plus `<header>`, `<nav>` (labelled when there is more than one) and `<footer>`. A `<section>` only when it has a heading.
- Lists are `<ul>`/`<ol>`. Tabular data is a `<table>` with a caption and `<th scope>`.
- A `<button>` acts; an `<a href>` goes somewhere; never a clickable `<div>`.
- Related fields are grouped in `<fieldset>`/`<legend>`. Native elements come before ARIA.

**ARIA and tooltips.**
- Native elements first; ARIA only for a custom widget, together with its keyboard behaviour.
- Every interactive element carries a native `title` equal to its accessible name, for a hover hint. `title` is never the only name — a visible label or `aria-label` always carries it.
- Icon-only buttons also use the shared themed `Tooltip` (on hover, on keyboard focus and on long-press, dismissible with Escape; WCAG 1.4.13).
- A disabled control uses `aria-disabled` (it stays focusable, so the title and focus hint work; clicks do nothing) rather than `disabled`.

**Assistive technology.** Check new and changed UI with a screen reader, not only by eye: NVDA with Firefox or Chrome on Windows, VoiceOver with Safari on macOS and iOS, and TalkBack with Chrome on Android. Names, roles, states and focus order should make sense read aloud.

**Forms.** Label above the field; required and optional marked; errors tied to the field with `aria-invalid` and `aria-describedby`; focus moves to the first error on submit. A dialog warns before discarding typed changes.

**Signing in.** The sign-in pages ask for no cognitive test — no puzzle, no code to memorise beyond the password; password managers and paste work in every credential field (WCAG 3.3.8).

**Tables.** A caption and `<th scope>`. A wide table sits in a labelled, keyboard-focusable region that scrolls sideways (WCAG 2.1.1, 1.4.10), with a sticky header and first column where that helps. People lists (students, teachers, parents) become stacked cards under 768px rather than a cut-off table.

**Pagination.** Tables keep numbered pages with a count ("Showing 21–40 of 312"). The component is a labelled `<nav>` with `aria-current="page"`, 44px touch targets, the page held in the URL, and focus and scroll moved to the top of the list when the page changes. Feeds (announcements, activity) use a "Load more" button. No infinite scroll. One page-size constant per kind of list.

**Charts.** Every chart has a text or table alternative; legends pass contrast; colour is never the only cue (direct labels or patterns). The categorical palette is colour-blind-safe and checked in both themes (it lands with `DESIGN_SYSTEM.md`).

**Images.** Every meaningful image — a photo, an uploaded exam or rubric page, a logo that carries information — has alt text saying what it shows; a purely decorative image is hidden from assistive tech (`alt=""`). An avatar with no photo shows a text alternative, not a broken image (WCAG 1.1.1).

**Keyboard.** A custom widget implements its full keyboard pattern — arrow keys, Home/End, Enter/Space, Escape — as its ARIA role expects, the way the menus, filters and pickers already do. The app adds few global shortcuts; any it adds must not clash with the browser or a screen reader and must be discoverable (WCAG 2.1.1, 2.1.4).

**Tours.** `nextstepjs`, role-aware; a tour never starts by itself.

## 7. Writing

- Plain words. No system terms such as "Firestore" in the UI.
- The page where people sign in is "the login page". The verbs are **sign in** and **sign out** everywhere; buttons read **Sign In** and **Sign Out**. Never "Logout", "Log in" or "Log out" (a test enforces this).
- One term per action across the app ("Back to sign in", not three different phrasings).
- Error messages say what happened and how to fix it.
- Dates and numbers in a consistent, unambiguous form: spell or abbreviate the month ("3 Apr 2027") rather than an all-numeric date that reads differently by locale.

## 8. Performance budgets

- **Core Web Vitals** at the 75th percentile: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1.
- Routes are lazy (`src/routes/lazyPages.ts`); skeletons reserve the final layout for loads over about 300ms so nothing jumps (CLS); no new web fonts; images are sized.
- The **Firebase reads** a page makes count as a cost: reuse cached queries, share one listener per query. Field measurement of Core Web Vitals is a later task (see [`BACKLOG.md`](BACKLOG.md)); lab checks come first.

## 9. Laws and heuristics reference

| Area | What it means here |
| --- | --- |
| Nielsen 1 — visibility of system status | Toasts, loading and saved states; WCAG 4.1.3 for status messages |
| Nielsen 2 — match the real world | Plain words, no system terms (§7) |
| Nielsen 3 — user control and freedom | Escape, Cancel, a visible way back, undo where possible |
| Nielsen 4 — consistency and standards | One style per action; Jakob's law; WCAG 3.2.3, 3.2.4 |
| Nielsen 5 — error prevention | Confirm destructive actions; warn before discarding changes |
| Nielsen 6 — recognition over recall | Show choices; field hints; pickers over free recall |
| Nielsen 7 — flexibility | Keyboard support; sensible defaults |
| Nielsen 8 — minimalist design | Progressive disclosure; one primary action (Hick, Miller, Tesler) |
| Nielsen 9 — help users recover | Errors say what happened and how to fix it; WCAG 3.3.1, 3.3.3 |
| Nielsen 10 — help and documentation | The tours; WCAG 3.2.6 |
| Fitts's law | 24px / 44px-on-touch targets |
| Doherty threshold | Respond within 400ms, or show progress |
| WCAG 2.2 AA | Contrast, names, keyboard, focus, status messages, target size |
| Non-text content | Alt text on meaningful images; decorative images hidden (1.1.1) |
| Timing adjustable | Warn before an inactivity sign-out, with time to act (2.2.1) |
| Reflow and resize | Usable at 320px and 400% zoom with no loss (1.4.10, 1.4.4) |
| Character key shortcuts | Few, non-clashing, discoverable (2.1.4) |
| Target size (minimum) | 24px targets, or smaller with spacing (2.5.8, AA) |
| Focus not obscured | Focus not hidden behind sticky headers/bars (2.4.11, AA) |
| Accessible authentication | No cognitive test; password managers and paste work (3.3.8, AA) |
| Non-text contrast | Icons, chart marks, control boundaries 3:1 (1.4.11) |
| Text spacing | Survives reader spacing overrides (1.4.12) |

## 10. Mobile-first and input

- **Mobile-first CSS:** base styles are for the phone; widen with `sm:`/`md:` up.
- **Breakpoints:** Tailwind's defaults — `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px. The people-list card switch at 768px is the `md` boundary. Design at the edges of each range, not only the middle.
- **Reflow and resize.** The page works at a 320px-wide viewport and at 400% browser zoom with no loss of content or function and no two-dimensional scrolling, except where a wide table legitimately keeps a sideways-scroll region (WCAG 1.4.10, 1.4.4).
- **Scaling:** sizes grow with the visitor's own size up to 1440px and keep growing with no ceiling beyond it, through the `--public-unit`/`--dialog-unit` curve. Use `rem`/`em` so browser zoom works; never render smaller than the visitor's size on a phone. See the unit rules in [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md).
- **Gestures:** every swipe has a button alternative, offered through `pointer: coarse`/`hover: none` media queries (WCAG 2.5.1, 2.5.7).
- **Browsers and devices:** the last two versions of Chrome, Edge, Firefox and Samsung Internet, plus Safari 16.4+; phone (375px), tablet (768px), laptop, desktop, ultra-wide and TV-size screens to 3840px; built-in smart-TV browsers best effort.

## 11. Pull-request checklist

Tick each one for UI work (or say why it does not apply):

- [ ] Works and checked in **both** themes.
- [ ] Full **keyboard** use: order, no traps, every action reachable; custom widgets follow their ARIA key pattern; any shortcut is non-clashing and discoverable.
- [ ] **Focus** visible everywhere; no bare `outline-none`; focus is never hidden behind a sticky header or bar.
- [ ] Every control has an accessible **name**; icon-only buttons have a `title` and `Tooltip`; visible label matches the name.
- [ ] **Contrast** meets AA (text 4.5:1; large text, icons and control borders 3:1), in both themes.
- [ ] **Target sizes**: 24px, 44px on touch.
- [ ] **States** present: default/hover/active/selected/focus/disabled, and loading/error/success — not by colour alone.
- [ ] **Wording** follows §7 (sign in / sign out; plain words; one term per action).
- [ ] **Sign-in** needs no puzzle; password managers and paste work in credential fields.
- [ ] The page sets its own **title** and has one `<h1>`.
- [ ] **Reads**: the page's Firebase read cost is reasonable and reuses cached queries.
- [ ] Responsive from a narrow phone up; wide tables scroll or stack; people lists stack under 768px.
- [ ] **Images** have alt text (decorative hidden); the page is usable at **320px and 400% zoom**.
- [ ] No real school data, emails or private paths in anything committed.

## 12. Known gaps

The live app does not yet meet all of the above. The gaps — slate tokens, one button style, the 12px floor, the focus ring, page titles and a skip link, table semantics, target sizes, chart contrast and the rest — are tracked in [`BACKLOG.md`](BACKLOG.md) under **Accessibility** and **Design system**, each with what it is, why it waits and what would start it. (The device-theme default, once listed here, now ships: `src/lib/theme.ts` follows `prefers-color-scheme`.) Known bugs are in [`ISSUES_AND_GAPS.md`](ISSUES_AND_GAPS.md).
