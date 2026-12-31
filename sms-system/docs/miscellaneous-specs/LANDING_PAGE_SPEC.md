# Landing page

The public page at `/` that introduces the system to schools. It is built into this app but **off until launch**: with `VITE_LANDING_ENABLED` unset, nothing about `/` changes and no landing page code is built.

Working name on the page: Scholarch (one constant, `PRODUCT_NAME` in `src/landing/content/site.ts`).

> The dashboard and sign-in pages follow [`../DESIGN_PRINCIPLES.md`](../DESIGN_PRINCIPLES.md); the landing page's own design and accessibility rules stay in this spec.

> A redesign is proposed in [`LANDING_REDESIGN_SPEC.md`](LANDING_REDESIGN_SPEC.md) (draft, 2026-12-27); until it is built, this spec describes the page as it is.

## How it fits into the app

| Piece | File | What it does |
|---|---|---|
| Switch | `vite.config.ts` (`landingEnabled`) | Reads `VITE_LANDING_ENABLED === "true"` at build time. Off: only `index.html` is built. On: `landing.html` is built too. |
| Build step | `scripts/landingBuild.mjs` | Always writes the app a second time as `dist/app.html`. When on, renders the landing page to HTML on the build machine and writes it as `dist/index.html`. When on and `VERCEL_ENV` is `production`, it fails while any `UNSHIPPED` or `OWNER REVIEW` marker is left in `src/landing/` (the launch guard, `scripts/landingLaunchBlockers.mjs`; `LANDING_REDESIGN_SPEC.md`, 7.8). Local builds and Previews are not blocked. |
| Hosting | `vercel.json` | Vercel serves a real file before any rewrite, so `/` is always `dist/index.html`. Every other path is rewritten to `/app.html`. |
| Service worker | `src/sw.ts`, `src/lib/serviceWorker/precacheSelection.ts` | Every page load is fetched from the network first (SMS-173). `/` falls back to the stored `index.html`, and app pages to the stored `app.html`, offline or after 4 seconds on a connection that hangs. Only the landing page's stylesheet is kept, never its code. |
| Page shell | `landing.html` | The HTML around the page: meta tags, font preloads, the boot script, `<noscript>`, and the slot the build fills. |
| Boot script | `public/landing-boot.js` | Runs before paint: adds `js` to `<html>`, applies the saved theme, preloads the hero picture for that theme, redirects a signed-in visitor to `/login`. |
| Page | `src/landing/` | `LandingPage.tsx`, `components/` (with `mocks/`, the shared mini-mock pieces), `content.ts` (the one import point for all copy, which lives in `content/`, one file per section), `landing.css` (tokens, layout and colours), `landing-sections.css` (the drawn sections: the live register, the import mock and the workflow cards), `landing-motion.css` (every animation and transition, and the reduced-motion backstop), `landing-contrast.css` (the high-contrast rules, loaded last), `theme.ts`, `entry-server.tsx` (build), `main.tsx` (browser). |
| Images | `public/landing/shots/` | Demo-school screenshots (fictional data), light and dark, at 800, 1600 and 2560 px wide (WebP): full screens (16:10) for the hero and the feature story, and 4:3 crops for the three step cards (`step-*`), captured with the script in `internal/regarding-landing-redesign/lr-c2-steps/` (`LANDING_REDESIGN_SPEC.md`, LR38). |
| Fonts | `src/landing/assets/fonts/` | Fraunces and Plus Jakarta Sans (self-hosted; SIL OFL texts in `public/licenses/`). |

Shared with the rest of the app: `src/lib/publicLinks.ts` (demo and designer addresses, operator name; also used by `components/PublicFooter.tsx`), `components/OutsideLink.tsx` (every link to another site), `components/Genr8Logo.tsx`, `lib/appVersion.ts` (`BUILD_YEAR`).

### Rules that keep it that way

- **The landing page never loads Firebase, reCAPTCHA, the router, the query client or the app.** `src/landing/__tests__/landingBoundaries.test.ts` walks the import graph of both landing entries and fails otherwise; it also checks that the app never imports `src/landing/`. That is why `OutsideLink` now loads the "You're leaving" dialog on demand.
- **The page is complete without JavaScript.** Everything the build writes into `index.html` is the final page. Enhancements turn on under `html.js` only.
- **All copy lives in `content/`, imported through `content.ts`.** Claims stay within shipped features and the privacy notice (`docs/compliance/PRIVACY_NOTICE.md`, still a draft in legal review).
- **No real school data.** Screenshots come from the public demo school only.

## Running it

- **Switching it on locally:** put `VITE_LANDING_ENABLED="true"` in `.env.local` (or `.env.development` for `npm run dev` only, `.env.production` for builds only). `vite.config.ts` reads it with Vite's `loadEnv`, so the `.env` files work; a real environment variable (Vercel's, or one set in the shell) takes precedence. Restart `npm run dev` after changing it.
- **Development:** with the flag on, `npm run dev` shows the landing page at `/` (scripts/landingBuild.mjs, `landingDevRoot`); `/login`, `/dashboard` and every other path are the app as usual. The page renders in the browser (no prerendering in dev). With the flag off, `/` is the app, and the landing page can still be opened at `/landing.html`.
- **Production build with the page on:** with the flag on, `npm run build` then `npm run preview`; `/` is the prerendered landing page. Note: `vite preview` answers unknown paths with `dist/index.html`, so `/login` there shows the landing page; on Vercel the rewrite sends it to `app.html`.
- **Checks:** `npm run test:e2e:landing` builds with the page on, serves `dist/` on port 4180, and runs the specs in `e2e/landing/` (by topic: structure, motion, layout, type, safety, contrast, loading, pointer, sections, register, workflows, import, included, faq and roles, with shared helpers in `helpers.ts`) in Chromium, Firefox and WebKit. It reads nothing from Firebase.

## Deploying and launching

1. Leave `VITE_LANDING_ENABLED` unset in production. To review it, set it to `true` on a Vercel preview and redeploy (it is read at build time).
2. Devices with the current service worker keep showing the app at `/` until the worker updates (the app switches workers at a safe moment, `components/UpdateController.tsx`).
3. Launch with the checklist below.

## Launch checklist

The landing page goes live in its own pull request (the "launch PR"). **Copy this whole checklist into the launch PR's description and tick every item before it is merged.** An item that is deliberately skipped stays unticked with a one-line reason. Reviewers check the list, not memory.

```markdown
### Landing page launch checklist (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md)

**Content**
- [ ] All copy in `src/landing/content/` reviewed and signed off by the owner (headline, features, steps, live register, privacy points, calls to action)
- [ ] No `UNSHIPPED` or `OWNER REVIEW` markers remain in `src/landing/` (the production build fails until they are gone)
- [ ] Every claim is true of the shipped app today; the privacy points match the published privacy notice
- [ ] Product name final (trademark and domain checks done); `PRODUCT_NAME` and the page `<title>` updated
- [ ] Screenshots still match the current app, light and dark; recaptured from the demo school if not (fictional data only; the step crops with `internal/regarding-landing-redesign/lr-c2-steps/`)
- [ ] Alt text in `content/` still describes each screenshot
- [ ] The live register mock still matches the app's register (layout, labels, mark letters and colours); see `components/LiveRegister.tsx`
- [ ] The workflow cards' five mocks still match the app's lesson plan, assignment rubric grading, online exam, Gradebook and report card; see the source named in each file in `components/mocks/`
- [ ] The Import section still matches the app's Import Data page: the six targets and who may use them (`src/lib/importConfig.ts`), each tile's line against its template, and the mock's steps and wording; see `content/import.ts`
- [ ] Every Everything included line in `content/included.ts` is still true of the app for each role that has the page, and none says a role sees a page hidden from it for now (`landingFeatureIndex.test.ts` checks that every sidebar page is listed or left out, not what each line says)
- [ ] The `UNSHIPPED: lesson-notes-to-assignments` line in `content/workflows.ts` is true (the app can make an assignment from a lesson note and attach notes to an assignment), and its marker removed
- [ ] Every point in Who it's for (`content/roles.ts`) is still true of the app for its role, and the four role pictures are recaptured with `internal/regarding-landing-redesign/lr-d3b-roles/` if a role's home page has changed since (`landingRoles.test.ts` checks the hidden pages, not what each point says)
- [ ] The FAQ's "How do we get started?" answer in `content/faq.ts` gives the contact route, with its `OWNER REVIEW` marker removed, and the other answers are still true (offline saving, devices, imports)

**Legal**
- [ ] Privacy notice published as a page; link it in `components/LandingFooter.tsx` (replace "coming soon")
- [ ] Terms of service published as a page; link it the same way
- [ ] Nothing on the page needs consent (no analytics, no trackers, no forms); if that changed, the notice covers it

**Search and sharing**
- [ ] `<meta name="robots" content="noindex, nofollow">` removed from `landing.html`
- [ ] `public/robots.txt` added (allow `/`, keep app paths out of search)
- [ ] `public/sitemap.xml` added and listed in `robots.txt`
- [ ] Canonical link, description and Open Graph / Twitter card tags (title, description, share image, URL) in `landing.html`
- [ ] Share image added (1200x630) and checked in a link preview

**Switch and deploy**
- [ ] `VITE_LANDING_ENABLED=true` set in Vercel for Production (and Preview if wanted); redeployed
- [ ] On the deployed site: `/` shows the landing page; `/login` and `/dashboard` still open the app; a signed-in tab at `/` goes to `/login`
- [ ] Service worker: a device that had the old worker shows the landing page at `/` after it updates

**Checks**
- [ ] `npm run test:e2e:landing` passes (Chromium, Firefox, WebKit)
- [x] The feature list is a tab stop only where it scrolls sideways (touch phones), not on desktop (done in SMS-175, LR-A of `LANDING_REDESIGN_SPEC.md`)
- [ ] Checked by hand on a real phone (iOS Safari and Android Chrome), with a screen reader (VoiceOver or TalkBack) and with reduced motion on
- [ ] Lighthouse (or similar) on the deployed page: no accessibility or SEO errors
```

## Accessibility and device support

Target: **WCAG 2.2 AA**. Checked by `e2e/landing/structure.spec.ts` (axe, light and dark, 375/768/1280/2560 px) and `contrast.spec.ts` (more contrast and forced colours), by `src/landing/__tests__/landingContrast.test.ts` (every token text and ring pair, both themes) and by lint (`eslint-plugin-jsx-a11y-x` on `src/landing/**`, `eslint.config.ts`).

- **Structure:** a skip link to `<main tabindex="-1">`, then header, main and footer landmarks (the footer sits outside `<main>`). One `h1`, an `h2` per section, `h3` for items, except the FAQ, whose questions are `<details>` summaries with no heading. Every screenshot has its own description in `content/`. The live register mock is one picture (`role="img"` with a description); nothing inside it can be focused except its Replay button, and its marks keep their letters, so they read without colour and in forced colours. The workflow cards are disclosures: each card's `h3` holds a button with `aria-expanded` and `aria-controls`, its panel is a `region` named by the button, and each mock inside is one picture with a description; the arrow keys, Home and End move between the five buttons without opening one. The import mock is one picture with a description too, and only its Replay button can take focus; each import target is an `h3`. Everything included's groups are native `<details>`: each summary names its group and how many pages it holds, and a visually hidden `h3` before each group keeps heading navigation (a heading inside a summary loses its meaning to screen readers); the summaries and the Import Data link are its only tab stops. Who it's for is a set of ARIA tabs (selection follows focus; only the chosen tab and its panel are tab stops; each panel is named by its tab) once the script runs, and four stacked roles under their own `h3`s without it; the `h3`s stay for heading navigation, hidden visually while the tabs show. The FAQ's questions are native `<details>` too, with the question as plain text in each summary and no heading inside it.
- **Keyboard:** a visible focus ring on every surface, without changing the shape of rounded buttons. It is navy on light areas and gold inside the always-dark areas (`.on-dark`), with `.on-glass` for light pills inside them. `scroll-padding` keeps focused items clear of the fixed header and, on phones, the bottom bar (2.4.11).
  - The theme switch is a radio group: arrow keys move and choose.
  - The phone menu is a native `<details>` that closes with Escape.
  - The feature swipe strip is focusable and scrolls with the arrow keys, or with the Previous/Next buttons.
- **Screen readers:**
  - Each screenshot has a light and a dark copy, and only one is displayed. The other is `display: none`, so it is out of the accessibility tree.
  - The desktop sticky screenshot panel is a visual duplicate, so it is `aria-hidden`.
  - Links to other sites say "(opens in a new tab)" (`OutsideLink`).
  - The phone bottom bar is `inert` while hidden.
- **No JavaScript:** the full page, all links, a working menu (`<details>`), and colours that follow the device's light or dark setting. A `<noscript>` note says so. The theme switch, swipe buttons and bottom bar are hidden.
- **Reduced motion:** every animation and transition runs only under `prefers-reduced-motion: no-preference`: the effects in `landing-motion.css` sit inside that media query, and the hover colour fades in the components use Tailwind's `motion-safe:`. A final rule in `landing-motion.css` stops anything added later without a guard (durations, delays and smooth scrolling). The swipe buttons scroll without animation too.
- **High contrast:** with `prefers-contrast: more`, lines reach 3:1, muted text takes the body colour, cards get a visible border, the focus ring is thicker and the glows and gold rules are hidden. In forced colours (Windows contrast themes), cards, bands, badges and the Everything included groups keep a `CanvasText` border and the current story's bar uses `Highlight`; nothing opts out of forced colours (`landing-contrast.css`).
- **Touch** (`pointer: coarse`):
  - Below 64rem, with JavaScript, the features become a horizontal swipe strip (`scroll-snap-type: x mandatory`); without it they stay stacked.
  - Targets are at least 44px.
  - Hover styles apply only to devices that can hover.
- **Sizes:** everything is in rem. The root size is `max(100%, calc(50% + 0.556vw))`: the visitor's own size up to 1440px wide, then growing with the screen (about 1.4x at 2560px, 1.8x at 3840px), with no ceiling. Screenshots come in three widths through `srcset`.
  - Trade-off: on very wide screens browser zoom has a smaller effect, because part of the size follows the screen width.
  - Sticky step cards only stack where a whole card fits: from 35rem (560px) of window height in the two-column layout, 46rem (736px) on phones.
  - The step and privacy cards use container queries: they change layout by the room they are given, not the window. A step card goes side by side when its list is 45rem wide; the privacy cards go to two columns at 37rem and four at 59rem. Stacked, a step picture is at most 20rem wide.
- **Browsers:** the last two versions of Chrome, Edge, Firefox and Samsung Internet, and Safari 16.4 or later (Tailwind 4's floor, the same as the app's). The scroll-driven effects are inside `@supports` and the page is static without them. The glass has a `-webkit-` prefix and a solid fallback.

## Design

- **Palette A, navy and gold:** navy `#1E3A8A`, gold `#E8C872`, night `#0B1530`, warm off-white `#F9F8F5` and pastel cards. Gold is for the always-dark areas (eyebrows, icons, the button and focus ring there) and for decorative marks on light areas: a short rule under each section heading and the step-number badges. It is never text on a light background; light-area eyebrows use a deep amber `#8A5A00` instead. Dark mode is a separate token set, not inverted colours, with gold as its link and button colour. The token values are in `LANDING_REDESIGN_SPEC.md`, 6.1.
- **Shapes:** one corner scale, `--radius-sm` 0.75rem (small controls), `--radius-md` 1.25rem (cards, screenshot frames) and `--radius-lg` 1.5rem (bands, large panels, the hero's shrink); buttons are pills. Raised panels use a soft navy-tinted shadow (`--shadow-raised`), plain black in dark mode.
- **Fonts:**
  - Fraunces (weight and optical size) for headings, with `text-wrap: balance` where supported (Safari from 17.5); paragraphs use `text-wrap: pretty`, which Firefox skips
  - Plus Jakarta Sans for everything else: body text, the interface, eyebrows (section labels) and numbers (tabular figures)
- **Type sizes:** the hero, section and card headings and the lead paragraphs use fluid sizes (`--text-hero`, `--text-section`, `--text-card` and `--text-lead` in `landing.css`). Each grows from its 375px size to its 1440px size, as a rem part plus a little `vw`, so zoom and the visitor's text size still apply; past 1440px it follows the growing root size. Nothing on the page is under 12px.
- **Scroll effects:**
  - The hero shrinks into a rounded card (CSS scroll-driven, `transform` and `clip-path`).
  - The header merges from separate pieces into one glass pill.
  - On desktop, a sticky screenshot follows the feature list, with a rail under it: one segment per feature, the current one filled. The rail is decoration; each feature title links to its own item.
  - A thin progress bar along the top edge fills as the page scrolls: the accent colour, and gold over the dark bands. It is drawn only where scroll-driven animations work.
  - The menu links to Features, Workflows, Import, Privacy and FAQ (Who it's for, How it works and Everything included are reached by scrolling). The header underlines the menu link for the section crossing the middle of the screen, with `aria-current="true"`; over the hero and the closing card none is lit.
  - Step cards stack. Each shows a small 4:3 crop of the demo school made for its step (the dashboard's crest and menu, the Students list, a register), in a plain rounded frame.
  - Sections reveal as they come into view.
  - The live register, after the feature story, plays once when it comes well on screen (about 4.5 s): the Fill picker, Present, the "Fill 8" confirm, every row filled with P, three marks changed and the save message. Then a Replay button appears in room held for it from the first paint. Without JavaScript, and with reduced motion, it is simply marked and saved, with no Replay. Re-check the mock whenever the app's register changes; its mark letters and names come from `src/lib/attendanceStates.ts`.
  - The workflow cards, after the feature story: Plan, Assignments, Exams, Gradebook, Report cards. One is open at a time, the first at the start, and only the visitor opens one (click, tap, Enter or Space; never on hover). From 64rem they sit in a row where the open card grows (0.42 s, the one layout-moving animation) and the closed ones show a dimmed peek of their mock; below, they stack. Each mock plays once, in under 2 s, when its card opens. Without JavaScript every card is open and stacked, and with reduced motion every mock shows its final state. A closed card opens when find-in-page finds its text, where `hidden="until-found"` is supported. Re-check the mocks whenever the pages they copy change; each mock's file names its page.
  - The Import section, after the live register: the six things the app imports (Students, General Attendance, Subject Attendance, Gradebook, Results, Disciplinary Actions) and a mock of a Gradebook import that plays once when it comes well on screen (about 4.5 s): one score over the column's maximum is flagged before anything is saved, fixed, and saved. Then a Replay button appears in room held for it, as in the live register (`hooks/usePlayOnce.ts`). Without JavaScript, and with reduced motion, the mock shows the saved import, with no Replay. The trust strip under the hero links to it ("Imports from your spreadsheets"). Re-check the copy and the mock whenever the Import Data page changes.
  - Everything included, after Import: every page in the app's sidebar (34, with 8 left out and the two attendance pages for students and parents as one), in the sidebar's 11 groups with one line each. From 64rem the groups sit open in three columns, and closing one moves no other; below that each is a closed `<details>` the visitor opens. Without JavaScript every group is open. `src/landing/__tests__/landingFeatureIndex.test.ts` fails when a sidebar page is added, renamed or removed and the list is not updated; re-check the lines whenever a page changes what it does or who sees it.
  - Who it's for, after the live register: a tab for each role (Administrators, Teachers, Parents, Students), each with a sentence, three points and that role's home page in the demo school, framed below the demo's own header. The first role is chosen at the start, and only the visitor changes it (click, tap, the arrow keys, Home or End). On phones the tabs sit two by two. Without JavaScript the four roles are stacked. The Teachers tab shows what every teacher has, never a head of department's extras, and no tab offers a role a page its menu hides for now (`content/roles.ts` names each source).
  - The FAQ, after the privacy band: seven questions, each a native `<details>`, closed until the visitor opens one, with or without JavaScript; several can be open at once. The answers repeat what the page already claims (`content/faq.ts` names each source). "How do we get started?" points to the demo until the contact route is added at launch.
  - The privacy cards slide in one after another (0.15 s apart, 0.6 s each), once, when the list first reaches the screen: up from below on phones and tablets, in from the right where they sit in a row (64rem and wider). They are hidden only with JavaScript on and motion allowed.
  - The closing "See it with your own eyes." card zooms from 92% to full size as it comes on screen, full size once all of it is visible, and shrinks again when scrolled back. Browsers without scroll-linked animation (Firefox before 159, older Safari) zoom it once, over 0.6 s, when it is first seen.
- **On load:** the hero heading rises 0.4em into place inside its own box (0.7 s, once), so it is never hidden.
- **Pointer effects** (mouse or trackpad only): the hero laptop leans up to 4° towards the pointer, and a soft gold light follows the pointer inside each privacy card. Both go back to rest when the pointer leaves, listen only while it is over them, and stop at once with reduced motion (`hooks/usePointerVars.ts`).
- **Theme switch:** a 0.25 s cross-fade where the browser has View Transitions and motion is allowed; instant elsewhere (`theme.ts`).
- **Hero picture:** `landing-boot.js` preloads the current theme's hero picture (the phone shot below 48rem, the laptop shot from there up), so the page's largest picture starts loading before layout; the other theme's copy still never loads.
