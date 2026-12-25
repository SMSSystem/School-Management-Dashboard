# Engineering principles

How the code is written, tested and kept maintainable. These rules bind new code and any code a change touches; there are no retrospective refactor sweeps. They are adapted to this app's stack — React 19, TypeScript, Vite, Tailwind 4, Firebase — not stated in the abstract.

**Last updated:** 2026-12-25

Companion documents: [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) (how the UI looks and behaves) and [`SECURITY_PRINCIPLES.md`](SECURITY_PRINCIPLES.md) (the security principles themselves). This document's **Security** section (§8) maps those principles to this app's real controls. Day-to-day rules for contributors are in [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md); the Fallow setup is in [`CODE_QUALITY.md`](CODE_QUALITY.md); versioning is in [`VERSIONING.md`](VERSIONING.md).

---

## 1. How we work

Before the rules, the stance behind them:

- **User-first.** End-user needs come first. Accessibility, performance and working functionality serve real teachers, learners and parents, often on a phone and a poor connection.
- **Quality.** Hold to professional standards, and keep asking how the work can be measured and improved.
- **Think long-term.** Write code to last. Avoid fire-and-forget fixes and fashions likely to age badly. The Firebase free tier is a real, lasting constraint, not a detail.
- **Code responsibly.** Be accountable to the people who read and use this: semantics, validation, documentation, collaboration, and leaving the code teachable.
- **Know your field.** Keep current with the standards and tools the app depends on; expertise is continuous learning.

These are values, not checklist items. The binding, reviewable rules follow.

## 2. Simplicity

- **KISS / YAGNI.** Build the simplest thing that meets today's need. No options, props or abstractions added "for later". A second caller is not a reason to generalise; a third might be (§6, Rule of Three).
- **Shallow nesting.** Guard clauses and early returns over deep nesting; extract a function rather than nest deeper than three levels. Fallow's default complexity limits (cyclomatic 20, cognitive 15) stay advisory through `npm run quality`; a later change adds ESLint `max-depth`/`max-nested-callbacks` as **warnings** (see [`BACKLOG.md`](BACKLOG.md)).

## 3. TypeScript and type safety

- **Strict mode is on** in every `tsconfig` (`strict: true`). Keep it on; a change that would need it relaxed is the wrong change.
- **Keep `any` out of new code.** Prefer precise types, `unknown` with narrowing, discriminated unions and generics. The `any` uses still in the tree are legacy, not a licence to add more.
- **Validate data at the boundary.** Parse anything that crosses into the type system from outside — form input, spreadsheet and Word imports, external responses, loosely-typed documents — with Zod (with react-hook-form on forms), so a value is trusted as typed only once it has been checked.
- **Imports use the `@/` alias** (`@/*` → `src/*`) rather than long `../../..` chains.
- **Avoid unsafe casts.** Prefer narrowing and validation to `as`; a double cast (`as unknown as`) defeats the type system and is a last resort, used with a comment saying why. The double-casts already in the tree are legacy, not a pattern to copy.

## 4. Separation of concerns (this stack, not the classic three files)

The classic web rule — structure in HTML, presentation in CSS, behaviour in JS, each in its own file — is **explicitly not our model**. React 19 with Tailwind 4 deliberately colocates structure, style and behaviour in each component (JSX plus utility classes). Separation of concerns here is by **responsibility**, not by file type:

- A **component** renders. It holds view state, nothing more.
- A **hook** owns state and data (queries, mutations, subscriptions).
- **`lib/`** holds pure logic and the Firestore access.
- **Components are functions with hooks.** The app writes no class components except React **error boundaries** (`src/components/PageErrorBoundary.tsx`, `CardErrorBoundary.tsx`, and the attendance `QuietBoundary`), which React still requires to be classes; a new boundary follows that same shape.

One reason to change per file; the 600-line cap backs this up. This is SRP and SoC expressed for React.

## 5. The SOLID ideas, for React

- **SRP / cohesion** — see §4. One responsibility per file.
- **OCP** — extend through props, `children`, slots and composition, not by adding a flag to a shared component for one caller.
- **LSP** — a wrapper around a native element (button, input, link) accepts and forwards that element's props and behaves like it: `ref`, `disabled`/`aria-disabled`, focus.
- **ISP** — narrow props. Pass what a component uses, not a whole document or context.
- **DIP** — components call hooks or `lib/` helpers, not the Firebase SDK directly, so tests can swap them.

## 6. DRY and the Rule of Three

- **DRY applies to knowledge, not to look-alike lines.** Each rule, limit, piece of wording, colour, role list and Firestore path has one source: one `PAGE_SIZE`, one token, one path helper.
- **Rule of Three.** Code that looks alike may repeat once; extract it on the third copy, when the shared shape is clear. Clones reviewed and deliberately kept stay in `ignoredClones` (see [`CODE_QUALITY.md`](CODE_QUALITY.md)); do not merge those.

## 7. Naming, comments and errors

- **Meaningful names** that reveal intent. No new abbreviations beyond the domain's own (ID, PDF, URL). Booleans read as `is`/`has`/`can`; handlers as `onX`/`handleX`.
- **Comments explain why**, never restate the code: the reason, the constraint, the link to a spec or WCAG criterion, or the pin test a line protects.
- **Error handling.** Every `catch` does one of: show a plain message, call `reportError`, rethrow, or carry a comment saying why ignoring is safe. No silent swallow. (A later change reviews the existing empty and comment-only catches; see [`BACKLOG.md`](BACKLOG.md).)
- **Error boundaries are the second line.** Where a thrown render would otherwise blank the screen, an error boundary contains it: a whole page in `PageErrorBoundary`, a self-contained card in `CardErrorBoundary`. Lazy routes recover a failed chunk load through the `onLoadError` path in `src/routes/lazyPages.ts`.
- **Dates and times.** Hold and compare dates as `"YYYY-MM-DD"` strings through `src/lib/isoDate.ts`; do not hand-assemble a `Date` from its UTC fields (one such clean-up is in [`BACKLOG.md`](BACKLOG.md)).

## 8. Security (implementation)

The principles themselves — CIA, least privilege, defence in depth, zero trust, fail securely, minimise attack surface, separation of duties, open design, and the operational-security and reverse-engineering notes — are in [`SECURITY_PRINCIPLES.md`](SECURITY_PRINCIPLES.md). This section maps them to what the code actually does, so nothing is stated twice.

- **The trust boundary is `firestore.rules`.** The client is untrusted; the rules decide what each user may read and write. A browser check is for the person's benefit, never a control. Roles live in each user's `users/{uid}` document (not custom claims today).
- **Fail closed.** Rules deny by default and grant explicitly. A new collection is closed until its rules are written.
- **App Check** (reCAPTCHA v3, `src/lib/firebase.ts`) attests the app; it has a local/CI escape hatch for tests.
- **No long-lived secrets in the client.** The Firebase web config (`VITE_FIREBASE_*`) is public by design and is not a secret.
- **Standard target:** OWASP ASVS 5.0 Level 2 for the chapters the front end and the rules can meet now (web frontend, encoding, validation, auth, session, authorization, data protection, logging and errors). Backend chapters are marked for the future backend. The gap review is in [`BACKLOG.md`](BACKLOG.md).
- **Log hygiene.** `reportError`, `console.*` and any analytics carry **no PII**: pass codes and plain nouns ("classes"), never names, emails or the IDs of people. No PII in URLs or query strings.
- **Crypto in practice.** Use the platform's crypto: `crypto.getRandomValues`/`crypto.randomUUID` for anything security-sensitive, **never `Math.random`** (which is fine for non-security IDs and shuffles). Never roll your own. Key management belongs to the future backend.
- **Supply chain / build integrity (binding now):** the lockfile plus `npm ci`; least-privilege workflow permissions and trusted GitHub Actions; the daily dependency-security workflow; no secrets in the client or in CI logs. Heavier measures (provenance/SLSA, artifact signing, reproducible builds, pinning action SHAs, a KMS) are in [`BACKLOG.md`](BACKLOG.md) for when releases or the backend warrant them.
- **Privacy.** Data minimisation and retention are stated as principles in [`SECURITY_PRINCIPLES.md`](SECURITY_PRINCIPLES.md); the detail lives in [`compliance/`](compliance/) and [`backend/PII_SPLIT_DESIGN.md`](backend/PII_SPLIT_DESIGN.md).

## 9. Testing and quality

- **Unit tests** with Vitest; many tests pin source text — compare through `flat()` from `src/lib/__tests__/sourceText.ts`, and never weaken a guard to make it pass.
- **Rules tests** in the emulator (`npm run test:rules`).
- **End-to-end** with Playwright. The live suite (`playwright.config.ts`, which the owner runs against the production read quota) is Chromium only; the self-contained dialogs, people and landing suites also run Firefox and WebKit.
- **ESLint.** `react-hooks/rules-of-hooks` (error) and `exhaustive-deps` (warn) bind all hook code; `max-lines` holds the 600-line cap; accessibility lint (`eslint-plugin-jsx-a11y-x`) covers the landing pages today, with widening across `src` in [`BACKLOG.md`](BACKLOG.md).
- **Fallow** (`npm run quality`) reports new dead code, duplication and complexity, and is advisory. See [`CODE_QUALITY.md`](CODE_QUALITY.md).
- **Formatting** is Prettier: format only the files you changed (`npm run format:files -- <paths>`), not a repo-wide `npm run format`, which is deferred until the owner plans one. See [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md).
- **Proposed tools**, each its own change with the owner's go-ahead (see [`BACKLOG.md`](BACKLOG.md)): the Fallow VS Code extension; StrykerJS mutation testing on pure helpers; fast-check property tests for the parsers and formatters (spreadsheet/Word imports, phones, dates, rubric files); a lint rule that fails on an empty or unexplained `catch`; a bundle-size budget and Lighthouse on the sign-in pages.

## 10. Performance engineering

- Budgets are in [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) §8 (Core Web Vitals; the read cost of a page).
- Lazy routes, cached and shared TanStack Query listeners, and no new web fonts.
- Lab checks (bundle budget, Lighthouse) come first; field measurement waits for the backend.

## 11. Units and layout (where code meets design)

- **`rem`** for type, spacing and sizes, or the scaling unit (`--dialog-unit`/`--public-unit`).
- **`em`** for things that follow their text (padding in a chip, an icon inside text).
- **`dvw`** for widths; **`svh`** for full-height shells and panels, with `dvh` only where a panel must follow the toolbar (the full-screen exam). Never plain `vh`/`h-screen`/`vw` in new code.
- **`px`** only for 1–2px borders, outlines, shadows, hairline offsets and icon sizes (lucide's `size`). Icons in `px` do not follow the scaling curve above 1440px; size an icon beside scaled text with `1em`/`size-[1em]` where it must grow with it.
- Media queries in `rem`.
- The sweep to move the remaining `px`, `vw` and `h-screen` onto relative units is in [`BACKLOG.md`](BACKLOG.md).

## 12. No-JavaScript baseline

- The dashboard keeps its themed `<noscript>` notice.
- The landing page is complete without JavaScript (enhancements turn on under `html.js`).
- The sign-in pages (login, register, forgot password) should likewise render and explain themselves without JavaScript, pre-rendered like the landing page. This is a sizeable item in [`BACKLOG.md`](BACKLOG.md).

## 13. Offline and the service worker

The app is a PWA and is expected to keep working on a poor or dropped connection.

- **Graceful offline.** Reads fall back to the persisted TanStack Query cache (`src/lib/queryPersistence.ts`, via `react-query-persist-client`); the UI shows connection state (`useOffline`) rather than failing silently.
- **The outbox pattern.** A write that cannot reach Firestore is held and retried through the attendance outbox (`useOutboxSender`, `HeaderOutbox`) instead of being lost, and the person is told what is still pending.
- **Service worker and cache versions.** The service worker (`src/sw.ts`, built with `vite-plugin-pwa`/workbox) precaches the app shell. Treat its cache as versioned: a deploy must not leave an open tab pointing at chunks the new build no longer ships, and recovering a failed chunk load is the `onLoadError` path in §7.
- The wider offline work — full cold start, trusted-device mode, reviewable late sync, and the outbox's own limits — is tracked under **Offline and local data** in [`BACKLOG.md`](BACKLOG.md).

## 14. Configuration and feature flags

- **Config comes from `VITE_` environment variables**, read through `import.meta.env`. They ship in the client and are public by design (see §8); none is a secret.
- **Behaviour that must be switchable is a flag, not a hardcoded constant.** Features such as the single-session lock, e-mail sending and sequential downloads are gated by their own `VITE_*` flags, so a build turns them on or off with no code change.
- **Mock-data mode.** `VITE_USE_MOCK_DATA` runs the app against `src/lib/mockData` instead of Firebase, so the UI and tests work with no project and no reads. Keep it working: new data paths go through `src/lib/data.ts` rather than calling the Firestore SDK directly (the DIP seam in §5).
- The full list of variables and their defaults lives in the README and the deployment notes, not here.

## 15. Dependencies

- **Prefer the platform and what is already in `package.json`** to a new package; reach for a dependency only when it clearly beats writing and maintaining the code ourselves.
- **Justify a new one** by need, a sound licence, active maintenance and its bundle cost; a heavy runtime dependency is weighed against the performance budgets (§10).
- The lockfile, `npm ci` and the daily dependency-security workflow keep what we depend on known and current (see §8). The app runs on **Node ≥ 22.13.0** (`engines` in `package.json`).
