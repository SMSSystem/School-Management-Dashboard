# Login — Architecture & Reference

> **Status:** Current / as-built. This document describes the login system as it
> exists in the code today, and is written to stand on its own.
>
> **Date documented:** 2026-09-07

## Table of Contents

1. [User-Facing Flow](#1-user-facing-flow)
2. [Component Architecture](#2-component-architecture)
3. [The Institution-Match Mechanism](#3-the-institution-match-mechanism)
4. [AuthContext — Auth State Resolution](#4-authcontext--auth-state-resolution)
5. [Institution Data Sources](#5-institution-data-sources)
6. [Institution Creation & Directory Seeding](#6-institution-creation--directory-seeding)
7. [Firebase — Collections & Document Shapes](#7-firebase--collections--document-shapes)
8. [Firebase — Security Rules](#8-firebase--security-rules)
9. [Firebase — Indexes](#9-firebase--indexes)
10. [Routing](#10-routing)
11. [File Reference](#11-file-reference)
12. [Testing](#12-testing)
13. [Known Limitations / Risks](#13-known-limitations--risks)
14. [Manual QA Checklist](#14-manual-qa-checklist)
15. [Implementation History](#15-implementation-history)
16. [Session Persistence & the One-Session Lock](#16-session-persistence--the-one-session-lock)

---

## 1. User-Facing Flow

1. Visiting `/login` shows a **choice screen** (`ChoiceView`): two lines,
   "Already have an account? Sign in." above **Sign In** and "New student?
   Register with your school." above **Register**. One "?" help tip
   (`HelpTip`) in the card's top-right corner explains both choices
   without saying whether any account exists; it comes right after the
   heading in the reading and Tab order. Register goes to the separate, unrelated `/register` flow
   (a public institution picker + student self-registration form) — see
   [§10](#10-routing) for how the two routes coexist.
2. Choosing "Sign In" shows the **login form** (`LoginFormView`). Only one
   field is visible at first: **Institution** — a required `<select>`.
   It has no default selection; the placeholder option
   (`"Select your institution"`) has an empty value and can't be submitted
   (`required` on the `<select>`). Under it, a help line says "Not sure
   which to pick? Ask your school." (the same line is on the
   forgot-password page).
3. The Institution list has one fixed entry, **"Platform Administration"**
   (for `super_admin` accounts, which have no single institution), followed
   by every real institution in the platform's public directory, sorted by
   name.
4. Once an institution is selected, **Email** and **Password** fields
   appear beneath it, along with the submit button. The card's logo swaps
   to the selected institution's logo (falls back to the default
   `/logo.png` for Platform Administration, since it has no logo).
   **From a 64rem (1024px) window** the card opens into two columns as
   the fields appear: Back, the logo, the heading and Institution on a
   tinted left panel, the fields on the right. It is 75% of the window,
   never wider than 64 units (768px at 1024, 1,024px at 1440). Once open it
   stays open until "← Back" (choosing Sign In again starts narrow):
   picking the placeholder again shows "Choose your institution to
   continue" on the right. A sign-in link or a
   `/login/<institution id>` address opens it straight away. Narrower
   windows keep one column.
5. On submit: the app signs in with Firebase Auth, then — once the
   signed-in account's actual institution is resolved from Firestore —
   confirms it matches what was selected in step 3.
   - **Match:** the user lands on `/dashboard` as normal.
   - **Mismatch:** the user is immediately signed back out and returned to
     `/login` with an error: _"This account doesn't belong to the selected
     institution. Select the correct institution and try again."_ Email is
     retained in the form; password is cleared.
6. After 3 failed sign-in attempts (wrong password/email, tracked across
   "← Back" → "Sign In" round-trips within the same visit), a "Forgot
   password? Contact your administrator." hint appears below the form.
7. **Forgot password** (from v2.77.0; ISSUES_AND_GAPS #90). When the
   selected institution's directory entry has `forgotPasswordOpen: true`,
   a **Forgot password?** link appears:
   - in the Password row, or under the email in first-login mode;
   - in place of the 3-failure hint, which then reads "Forgot your
     password? Ask for a change".

   The link opens `/password/forgot/<institution id>`, carrying the typed
   email in router state, never in the address. Platform Administration
   shows "Platform administrators: contact the platform owner." instead.
   When the switch is off (the default), no link shows and the hint keeps
   saying "Contact your administrator".

   - **`/password/forgot`** asks for the institution, the email and an
     optional note. It then shows a "Before you continue" panel with an
     "I understand" tick, and ends on the same neutral "Request received"
     message whatever happened, so it never says whether an account
     exists. The request is written to
     `institutions/{id}/password_requests/{email}` (see
     `docs/firebase/firebase-rules.md`).
   - **`/password/change`** is the page Firebase's change-link email opens
     (the console's action URL). It removes the one-time code from the
     address bar, asks "Change the password for <email>?" and takes the
     new password. It marks the school's request `changed` when the link
     carries the school's id (approvals made where `VITE_APP_URL` is
     set, as in production), then links back to `/login/<institution
     id>`. Nobody is signed in by it.
   - **The administrator's side** (from v2.78.0):
     the Password requests page (`/dashboard/admin/password-requests`)
     lists requests by tab. Approving asks Firebase to email the one-time
     link (`sendPasswordResetEmail`, continue URL `/login/<institution
     id>` on `VITE_APP_URL`, and none where that is unset, such as
     previews); rejecting emails nothing. The switch is on that page and on
     Institution Profile, and the rules keep it closed until the school's
     email settings hold the change template (`changeTemplateId`). From
     v2.79.0 that template carries the school's own EmailJS heads-up at
     approval and a "was this you?" notice after the change; neither
     holds the link or a password.
   - **From v2.80.0:** the People lists show "Password change requested"
     or "Change link sent" under a person's name while the switch is
     open, and the first sign-in after a change through the link writes
     "Changed password" to My activity (D18; two reads per sign-in per
     tab, see `docs/firebase/MISCELLANEOUS_INFO.md`).
   - **From 2026-12-09** Firebase's email (sender "School Portal",
     subject "Change your School Portal password") opens
     `/password/change`: Firebase Support set the template and the
     action URL after the console locked template edits for this
     project. Requests now reach `changed`. Further wording changes go
     through Support. See ISSUES_AND_GAPS #90.

---

## 2. Component Architecture

The login UI lives in
[`src/scenes/(auth)/login/`](<../../src/scenes/(auth)/login/>), one
component per file, and draws on shared signed-out components in
`src/components/`:

```text
LoginPage (index.tsx, default export)      — view switcher: "choice" | "login"
├── ChoiceView (ChoiceView.tsx)            — Sign In / Register buttons with their lines, one HelpTip in the card's corner
└── LoginFormView (LoginFormView.tsx)      — the actual form (§1 steps 2-6)
    ├── InstitutionSelect                  — the Institution picker (shared with /password/forgot)
    └── LoginCredentialFields              — Email Address and Password boxes, Forgot password? links
        └── PasswordField                  — password box with show/hide (shared with the password pages)
```

Both views render inside `PublicCard` (the card, picture tile and heading
every signed-out page shares, the three register screens included), which
sits in `PublicPageShell` (the page frame and footer). `ButtonSpinner` is the
"Signing in…" spinner.

- **Help tips (`HelpTip`, rules in `src/lib/helpTip.ts`):** a real button
  with `aria-expanded` that shows its bubble on mouse hover, keyboard focus
  and tap, stays open while the pointer is over it, and closes on Escape or
  a press outside (WCAG 1.4.13). It does not use the Popover API. The
  first screen has one, in the card's top-right corner through
  `PublicCard`'s `corner` slot (the card box is `relative`, and the
  corner comes right after the heading in the page's order). Its bubble
  holds two short blocks with bold lead-ins, **Sign In** and **Register**,
  and fades in growing slightly out of the corner (instant under reduced
  motion). The button has no `title`: the bubble is its tooltip, and the
  browser's own would show on top of it. Its name, "Help with signing in
  and registering", never contains "Sign In", because the e2e `login()`
  helper finds the Sign In button by a loose name match.
- **Scaling:** `PublicPageShell`'s `public-scale` class (`src/index.css`)
  sets `--public-unit` on the dialogs' curve (16px up to a 1440px-wide
  screen, then growing with no ceiling) and re-sets Tailwind's spacing,
  text, radius and container variables from it, so every signed-out page
  keeps its proportions on very wide screens. The unit is written in `dvw`.
- **The wide card (`PublicCard layout="split"`):** used by the login form
  and the forgot-password page's first step. From a 64rem window and while
  `wide` is on, the card's body is one `<form>` (`formProps`) holding two
  columns: the heading block and `aside` (the Institution box) on the left,
  `children` (the fields) on the right. While not wide, or below 64rem, the
  fields follow the Institution box in one column, so the reading order is
  the same at every width. The card widens and the columns open over 0.4s,
  then the fields fade in over 0.2s, only when it widens after the page
  opened; under reduced motion it is instant. Sizes and motion are in
  `src/index.css` ("the wide card"). A link or hint under the fields (the
  three-failures hint, "Back to sign in") goes in `footer`, after the field
  list: inside the list it would also get the list's 20px gap after an
  inline-block button, doubling the space.
- **Light and dark theme:** every signed-out page follows the app's theme:
  the one saved with the dashboard's switch, else the one chosen on the
  landing page, else the device's setting (`resolveTheme` in
  `src/lib/theme.ts`). While nothing is saved it follows the device live.
  The pages have no theme switch of their own. Their colours are named
  tokens in `src/public-theme.css` (`bg-card`, `text-ink-muted`,
  `border-field-line`, `text-danger` and the rest), each with a light value
  and a dark one under `:root.dark`, so the markup has no `dark:` classes
  and no raw colours. The logo tile stays light in both themes, so school
  logos drawn for a white page stay readable. The dark theme is slate, with
  a light primary button. The one exception is the registration form's
  photo picker (`PhotoUploadField`), which is shared with the dashboard's
  staff forms: it follows the theme through its own `dark:` classes.

- **`LoginPage`** owns two pieces of state: which
  sub-view is showing, and `failedAttempts`. `failedAttempts` is lifted out
  of `LoginFormView` deliberately — `LoginFormView` unmounts when the user
  clicks "← Back," which would otherwise silently reset the "too many
  attempts" hint.
- **`LoginFormView`** owns everything else: email, password, field
  errors, the institution list and selection, first-login mode, and the
  submit handler (`onSubmit`). `LoginCredentialFields` only renders the
  boxes; validation and state stay in `LoginFormView`.
- **`PostLoginInstitutionGate`**
  ([`src/components/PostLoginInstitutionGate.tsx`](../../src/components/PostLoginInstitutionGate.tsx))
  is a separate component that sits **above** `LoginPage` in the tree — it's
  what the `/login` route actually renders (see [§10](#10-routing)), and it
  renders `<LoginPage />` itself while there's nothing to decide yet. It
  owns all post-auth navigation decisions; `LoginFormView` does not
  navigate on a successful sign-in at all (see [§3](#3-the-institution-match-mechanism)).
- **`Protected`** ([`src/components/Protected.tsx`](../../src/components/Protected.tsx))
  is the unrelated guard wrapping the _dashboard_ route tree. It only
  checks `loading`/`user` — it has no awareness of institution selection.
  This matters: once the browser is on `/dashboard`, `Protected` is the
  only thing standing between an authenticated user and the app; the
  institution-match check must complete _before_ that transition, not
  after (see [§3](#3-the-institution-match-mechanism)).

---

## 3. The Institution-Match Mechanism

### Why this needs a dedicated mechanism at all

`AuthContext.signIn()` takes no institution parameter — Firebase Auth is a
single, project-wide user pool (see [§4](#4-authcontext--auth-state-resolution)); institution scoping is
resolved _after_ authentication, by reading `users/{uid}` from Firestore.
That means at the moment `signIn(email, password)` resolves, the app
doesn't yet know which institution the signed-in account belongs to — it
has to wait for that separate, async resolution before it can compare it
against what the user selected on the form.

### The one-shot handoff: `pendingLoginInstitution.ts`

[`src/lib/pendingLoginInstitution.ts`](../../src/lib/pendingLoginInstitution.ts)
is a small sessionStorage-backed helper, structurally identical in spirit
to `filterPersistence.ts`'s try/catch-wrapped storage pattern but with
one-shot "read-and-clear" (consume) semantics that module doesn't have:

```ts
const KEY = "sms_pending_login_institution";
export const PLATFORM_ADMIN_SENTINEL = "__platform_admin__";

export function setPendingLoginInstitution(value: string): void {
  /* try/catch sessionStorage.setItem */
}
export function consumePendingLoginInstitution(): string | null {
  /* read, then remove, in one call */
}
export function doesInstitutionMatch(
  selected: string,
  resolvedInstitutionId: string | null,
): boolean {
  if (selected === PLATFORM_ADMIN_SENTINEL)
    return resolvedInstitutionId === "*";
  return selected === resolvedInstitutionId;
}
```

- `setPendingLoginInstitution` is called in `LoginFormView.onSubmit`,
  immediately before `signIn()` — writing whatever was
  selected in the Institution dropdown (a real institution's Firestore ID,
  or `PLATFORM_ADMIN_SENTINEL`).
- `consumePendingLoginInstitution` is called exactly once, by
  `PostLoginInstitutionGate`, after auth resolves. A second call always
  returns `null` — this is what lets the gate distinguish "a login attempt
  just happened on this route" from "an already-signed-in session landed
  on `/login` directly" (e.g. back button, bookmark), which should just
  redirect to `/dashboard` with no mismatch check at all.
- `doesInstitutionMatch` special-cases the sentinel: it matches only
  against `institutionId === '*'`, which is the exact sentinel
  `AuthContext` assigns to `super_admin` accounts (§4). A real institution
  ID matches only the identical resolved ID — a `super_admin` selecting a
  real institution by mistake is correctly treated as a mismatch, since
  their resolved `institutionId` is always `'*'`, never a real ID.

### Why this can't be a component-local effect

An earlier design considered watching `AuthContext` state from a
`LoginFormView`-local `useEffect`. That doesn't work: `App.tsx`'s `/login`
route already needs its own logic to decide what to render once
authenticated, and a _child_ component's effect reacting to the exact same
state transition (`loading`/`user` resolving) cannot reliably win a race
against the _parent_ route's own redirect decision — both are triggered by
the identical re-render. Moving the whole decision into the route element
itself (`PostLoginInstitutionGate`) sidesteps the race entirely, since
there's only one place making the decision.

### `PostLoginInstitutionGate.tsx` — the gate itself

```tsx
export default function PostLoginInstitutionGate() {
  const { user, loading, role, institutionId, institutionExists, signOut } = useAuth();
  const navigate = useNavigate();
  const [mismatchInProgress, setMismatchInProgress] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    if (!role) return; // role/institutionId not yet resolved — see below

    // The rules live in lib/postLoginDecision.ts: "dashboard" | "mismatch" | "deleted".
    const decision = decidePostLogin({
      pending: consumePendingLoginInstitution(),
      institutionId,
      institutionExists, // read once by AuthContext while loading the profile
    });

    if (decision === "mismatch") {
      setMismatchInProgress(true);
      signOut(MISMATCH_ERROR).then(() => {
        navigate("/login", { replace: true, state: { error: MISMATCH_ERROR } });
      });
      return;
    }
    if (decision === "deleted" && institutionId) {
      setMismatchInProgress(true);
      // best-effort self-heal of the stale directory entry, then sign out
      deleteDoc(doc(db, "registration_directory", institutionId))
        .catch(() => {})
        .then(() => signOut(DELETED_INSTITUTION_ERROR))
        .then(() => {
          navigate("/login", { replace: true, state: { error: DELETED_INSTITUTION_ERROR } });
        });
      return;
    }
    // "dashboard": no pending selection (already signed in), a match, or the
    // institution could not be checked (fails open).
    setMismatchInProgress(false);
    navigate("/dashboard", { replace: true });
  }, [loading, user, role, institutionId, institutionExists, navigate, signOut]);

  if (!mismatchInProgress && !loading && user) return null; // resolved + signed in: effect above takes over next tick
  return <LoginPage />; // still resolving, not signed in, or mid-sign-out: render the form
}
```

The "deleted" branch exists because the login dropdown lists every
`registration_directory` entry, and an institution can be removed while its
entry lingers. `institutions/{id}` is not publicly readable, so this is only
known after sign-in. The gate tries to delete the stale entry (only an
admin of that institution is allowed to), then signs out with
`DELETED_INSTITUTION_ERROR`. The message is passed to `signOut()` as well as
router state, because the sign-out reloads the page.

Two details worth calling out, both hardening this against timing rather than
relying on it:

- **The `if (!role) return;` guard.** `AuthContext.fetchRole()` (§4) signs an
  account back out — silently, no error shown — if `users/{uid}` has no
  resolvable role. During that transition, `loading` can already read `false`
  and `user` can still be momentarily truthy while `institutionId` hasn't
  (or hasn't yet) been meaningfully set. Without this guard, that window
  could be misread as "resolved, and it doesn't match" — showing the
  institution-mismatch error for what's actually an unrelated account
  problem. `role` and `institutionId` are set together in `fetchRole`
  (§4), so waiting on `role` being non-null before trusting `institutionId`
  closes that gap regardless of exactly how the underlying async timing
  plays out.
- **`mismatchInProgress`.** Without it, the render logic's `null` branch
  would fire the instant `user` flips back to `null` as part of this gate's
  _own_ `signOut()` call on a mismatch — unmounting `LoginPage` (and its
  child `LoginFormView`) right when the user is being sent back to it,
  losing `LoginPage`'s `view` state (dropping back to the choice screen
  instead of the login form) and `LoginFormView`'s retained `email`. Setting
  this flag before calling `signOut()`, and holding it until the next
  match/no-pending resolution, keeps `LoginPage` continuously mounted
  through that whole round-trip.

On a mismatch, `signOut()` is awaited _before_ navigating back to
`/login` — this both clears the Firebase Auth session and (via
`AuthContext.signOut`, §4) sweeps any persisted per-page filters, so no
state from the wrong account's session lingers. The mismatch error string
travels back to `/login` via React Router's `state` on the `Navigate`
call, which `LoginFormView` reads once on mount as the initial value of
its `globalError` state:

```ts
const [globalError, setGlobalError] = useState<string | null>(
  (location.state as { error?: string } | null)?.error ?? null,
);
```

### A bug this design had to close: the competing redirect

`LoginFormView.onSubmit`'s success branch originally _also_ called
`navigate("/dashboard", { replace: true })` directly, on the assumption
that `PostLoginInstitutionGate` would "re-intercept" that navigation. It
doesn't: changing the URL to `/dashboard` flips `App.tsx`'s `isAuthRoute`
check (§10) to `false`, switching the entire rendered route tree away from
`/login` (where `PostLoginInstitutionGate` lives) to the dashboard tree,
gated only by `Protected` — which has no institution-match logic at all.
The practical effect was a full bypass: any account could sign into any
selected institution's context, unblocked, because the gate's effect never
got a chance to run before the URL — and the whole rendered tree — had
already moved on.

The fix: `onSubmit`'s success branch does **not**
navigate at all. `PostLoginInstitutionGate` is the sole owner of
post-auth navigation; `LoginFormView` only sets `loading`/`pending` state
and lets the still-mounted gate (the form only ever renders inside it —
see the tree in [§2](#2-component-architecture)) react to the resulting `AuthContext`
change on its own.

---

## 4. AuthContext — Auth State Resolution

[`src/lib/AuthContext.tsx`](../../src/lib/AuthContext.tsx) is the single
source of truth for `user`, `role`, `institutionId`, and profile fields
app-wide — not login-specific, but central to how login resolves.

- **Single Auth pool:** one Firebase project, one Firebase Auth user pool
  for the entire multi-tenant app. Multi-tenancy is achieved purely via
  Firestore data scoping (`institutionId` fields/paths), not separate Auth
  pools or projects per institution. Email addresses are globally unique
  across the whole platform, not just within one institution.
- **`signIn(email, password)`** (`AuthContext.tsx:220-227`) wraps
  `signInWithEmailAndPassword` in a try/catch, returning
  `{ error: Error | null }` rather than throwing — this is what
  `LoginFormView.onSubmit` awaits directly.
- **Institution/role resolution happens after auth, not as part of it.**
  `onAuthStateChanged` (`AuthContext.tsx:61-87`) fires once Firebase
  confirms the credential, setting `user` and immediately setting
  `loading = true` again (even though it may already have been `false`)
  before awaiting `fetchRole(uid)` — otherwise a stale `loading = false`
  could let `Protected` briefly render the dashboard with the _previous_
  role/institution still in context.
- **`fetchRole(uid)`** (`AuthContext.tsx:89-169`) reads `users/{uid}`,
  and:
  - Sets `institutionId` to the literal sentinel `'*'` if
    `role === 'super_admin'`, otherwise to `data.institutionId`
    (`AuthContext.tsx:103`). This sentinel is exactly what
    `doesInstitutionMatch` (§3) checks the `PLATFORM_ADMIN_SENTINEL`
    selection against.
  - Signs the user back out if no role is found on the document
    (`AuthContext.tsx:95-99`) or if the primary profile read itself fails
    (`AuthContext.tsx:162-165`) — an authenticated account with no
    readable `users/{uid}` document cannot safely use the app.
  - Also fetches the institution's brand data (`institutions/{id}`) for
    display purposes, and writes a `sign_in` activity-log entry once per
    session (deduplicated via a separate `sessionStorage` key,
    `SESSION_SIGNIN_KEY`).
- **`signOut()`** (`AuthContext.tsx:229-233`) clears the sign-in
  dedup key, sweeps all persisted per-page filters
  (`clearAllPersistedFilters()`), then calls Firebase's `signOut`. This is
  what `PostLoginInstitutionGate` calls on a mismatch.

---

## 5. Institution Data Sources

[`src/lib/registrationDirectory.ts`](../../src/lib/registrationDirectory.ts)
exposes two cached readers over the same `registration_directory`
collection (§7), each backing a different picker:

| Function                       | Used by                           | Filter                           | Cache                   |
| ------------------------------ | --------------------------------- | -------------------------------- | ----------------------- |
| `fetchAcceptingInstitutions()` | `/register`'s institution picker  | `acceptingRegistrations == true` | `cachedInstitutions`    |
| `fetchAllInstitutions()`       | `/login`'s Institution `<select>` | none — every entry               | `cachedAllInstitutions` |

They're kept as two separate functions with two separate caches rather
than one parameterized function, because the two callers have genuinely
different needs: `/register` should only ever show institutions currently
open to new registrations, while `/login` needs _every_ institution — one
that's stopped accepting new registrations still has existing staff and
students who need to sign in. Both cache the in-flight promise itself
(not just the resolved value), so two callers racing on first load share
one Firestore read instead of two; both cache for the browser tab's
lifetime (cleared only on a full page reload).

`DirectoryOption` (`{ id: string } & RegistrationDirectoryEntry`) is the
shape both functions resolve to; `RegistrationDirectoryEntry` is defined
in `firebase.ts` (§7).

---

## 6. Institution Creation & Directory Seeding

For an institution to be selectable on `/login`, it needs a document in
`registration_directory` (§7) — the collection both readers in §5 query.
Five separate mechanisms keep that collection populated:

1. **Creation-time seed.** [`src/components/forms/InstitutionForm.tsx`](../../src/components/forms/InstitutionForm.tsx)
   (`super_admin`-only) writes both `institutions/{id}` and
   `registration_directory/{id}` in one `writeBatch()`
   (`InstitutionForm.tsx:50-86`), the latter with
   `acceptingRegistrations: false` — so a brand-new institution is
   immediately selectable on `/login` without an admin needing to
   separately visit the registration toggle first. The two writes are
   batched deliberately, not issued as two sequential `setDoc()` calls:
   without that, a failure on just the second write would leave an
   orphaned institution — created, but invisible on `/login`, with no
   admin-visible way to notice or retry only that half.
2. **Ongoing self-heal.** [`src/components/RegistrationDirectoryToggle.tsx`](../../src/components/RegistrationDirectoryToggle.tsx)
   is the institution-side settings UI that turns `acceptingRegistrations`
   on/off. Beyond the explicit toggle action, it also has a silent
   keep-fresh effect: every time
   an `institution_admin` visits this settings section, if the directory
   entry is already accepting registrations but has since drifted out of
   sync with the institution's actual name, logo, or active academic year,
   it's silently re-written. The logo is compared by fingerprint (see
   "The logo copy" below), so an entry written before the copies existed
   gets its small copy on the next visit. The switch itself also writes the
   small copy. This is _not_ redundant with the
   creation-time seed above — it's the only thing that keeps a
   long-lived, already-public entry's active academic year from going
   stale, and it's unaffected by anything in this login work. It runs only
   while the school accepts registrations.
3. **Copy on save.** The two forms that save a school's name or logo to
   `institutions/{id}`, Brand Settings
   ([`src/components/forms/BrandForm.tsx`](../../src/components/forms/BrandForm.tsx))
   and the Institution Profile wizard (`saveInstitutionProfile` in
   [`src/lib/institutionProfileSave.ts`](../../src/lib/institutionProfileSave.ts)),
   copy a changed name or logo into the existing directory entry in the
   same `writeBatch()`, through
   [`src/lib/directoryBrandSync.ts`](../../src/lib/directoryBrandSync.ts).
   `BrandForm` is also step 2 of the super admin's onboarding
   (`src/scenes/(dashboard)/super-admin/onboard-institution/index.tsx`);
   step 1 (`InstitutionForm`) has just created the entry, so a logo added
   there reaches the login page at once.
   The logo goes in as the small copy described below, and a removed logo
   as `null`. The entry is read only when the
   name or logo changed, so an ordinary save costs no extra read, and only
   an entry that already exists is updated: creating one stays the job of
   mechanisms (1) and (2). Without this, a logo saved in the dashboard
   reached the login page only once someone used the school's registration
   switch, because the keep-fresh effect skips a school that is not
   accepting registrations. Both the switch and keep-fresh record what they
   wrote in their local copy of the entry, so a later refresh of the
   school's details does not write it again. One duplicate write remains
   after an Institution Profile save while the school accepts
   registrations: the wizard's batch updates the entry, but the switch on
   the same page still holds the old copy until it writes once. The rules allow it: `institution_admin`
   (for its own school) and `super_admin` may update the entry.
4. **One-off backfill for pre-existing institutions.**
   `scripts/backfill-registration-directory.mjs` (removed once finished; see git history)
   — a one-time Admin SDK script (already run against production) that
   created `registration_directory` entries for every institution that
   predated mechanism (1). It explicitly excludes three manually-created,
   non-institution documents that live in the `institutions` collection —
   `_placeholder`, `_platform` (the `super_admin` platform-level
   audit-log sentinel), and `master` (a reserved, currently-unused slot)
   — via a hardcoded `NON_INSTITUTION_IDS` skip-list, so none of them
   ever surface as selectable "institutions" on the public login page.
   Idempotent and safe to re-run (only creates missing entries, never
   overwrites existing ones); not needed again unless a new bulk-created
   or manually-restored institution similarly bypasses mechanism (1).
5. **Logo backfill.** `scripts/backfill-directory-logos.mjs` (removed
   once finished; see git history) was a one-time Admin SDK script, run
   against production on 2026-12-22 after v2.119.0 deployed. It found one
   entry (one school) still holding a full-size logo, gave it a small
   copy, and created no entries. It is not needed again: copy on save
   (item 3) keeps the copy current whenever the dashboard saves a logo,
   and the switch writes it too; the keep-fresh check (item 2) runs only
   while a school accepts registrations. Some schools have no entry on
   purpose: `disable-seed-accounts.mjs` removed the bulk-seed school's to
   take it off the public login page, and `delete-real-institution.mjs`
   removes a school's entry first and the school itself last, over several
   days.

### The logo copy

Every login visitor downloads every directory entry, and the login card
draws the logo at 48 px (the `/register` list at 28 px), so the entry does
not hold the full logo. [`src/lib/directoryLogo.ts`](../../src/lib/directoryLogo.ts)
redraws it at most 128 px across as WebP. A browser that cannot encode
WebP returns PNG instead (the HTML canvas rule), which also keeps
transparency. The smaller of the copy and the original is stored, so a
logo that is already small, or a link, is kept as it is, and so is one the
browser cannot redraw. A typical logo copy is 5–25 KB.

Because the copy never equals the full logo, the entry also stores
`logoSource`: the first 16 hex digits of the SHA-256 of the full logo the
copy was made from (`null` when there is no logo). A writer compares it
with the school's current logo to tell whether the copy is out of date.

---

## 7. Firebase — Collections & Document Shapes

### `registration_directory/{institutionId}`

The public directory both `/login` and `/register` read from. Document ID
is the institution's own ID (same ID as the corresponding `institutions/{id}`
document). Defined as `RegistrationDirectoryEntry` in
[`src/lib/firebase.ts:625-633`](../../src/lib/firebase.ts):

```ts
export type RegistrationDirectoryEntry = {
  name: string;
  logoUrl?: string; // the small copy, not the full logo
  logoSource?: string | null; // fingerprint of the full logo
  acceptingRegistrations: boolean;
  activeAcademicYearId?: string;
  activeAcademicYearName?: string;
  updatedAt: Timestamp | string;
  updatedBy: string;
};
```

Note `logoUrl` is typed optional here, but every writer in this codebase
(`InstitutionForm.tsx`, `RegistrationDirectoryToggle.tsx`, and the
removed backfill scripts) always writes it explicitly as `null` when
absent, never omits it — a deliberate null-sentinel convention, not an
accident.
`directoryBrandSync.ts` follows it too: it writes `logoUrl: null` when a
logo is removed, and leaves the field alone when the logo did not change.
`logoSource` is absent on entries written before the logo copy; readers
treat absent as `null`.

### `institutions/{institutionId}`

The authoritative institution record (name, status, brand fields). Not
all documents in this collection are real institutions — see the
sentinel/reserved IDs called out in [§6](#6-institution-creation--directory-seeding) item 4
(`_placeholder`, `_platform`, `master`), which deliberately have no
`registration_directory` counterpart.

### `users/{uid}`

Read by `AuthContext.fetchRole()` (§4) immediately after authentication.
Relevant fields for login purposes: `role`, `institutionId`, `status`. Full
shape is `UserDocument` in
[`src/lib/firebase.ts:186-`](../../src/lib/firebase.ts).

---

## 8. Firebase — Security Rules

Both rule blocks below are unchanged by this work — the existing rules
already covered every access pattern this login flow needs.

### `registration_directory` — public read, scoped write

```javascript
match /registration_directory/{institutionId} {
  allow read: if true;
  allow write: if isAdminOrAbove()
    && (isSuperAdmin() || myInstitutionId() == institutionId);
}
```

(`firestore.rules:735-739`) — the **only** collection in this app with an
unconditional `allow read: if true`. This is deliberate: both the
`/register` picker and the pre-auth `/login` Institution dropdown need to
read this collection _before_ the visitor is signed in, so no
authentication-gated rule would work here. Writes are still scoped: only
that institution's own admin (checked via `myInstitutionId()`, resolved
through `users/{uid}`, §4) or a `super_admin` may write an entry, and only
to that institution's own document ID.

### `institutions` — read-scoped to your own institution

```javascript
match /institutions/{institutionId} {
  allow read: if isSuperAdmin() || myInstitutionId() == institutionId;
  allow create: if isSuperAdmin();
  allow update: if isSuperAdmin()
    || (isAdmin() && myInstitutionId() == institutionId);
  allow delete: if isSuperAdmin();
}
```

(`firestore.rules:719-725`) — note this is a _narrower_ read rule than
`registration_directory`'s. This is exactly why the public directory
exists as its own top-level collection rather than the app reading
`institutions` directly pre-auth: an anonymous visitor could never satisfy
`isSuperAdmin() || myInstitutionId() == institutionId` (there is no
`request.auth` yet), so `registration_directory` deliberately duplicates
just the public-safe subset of institution data (name, logo,
registration status) behind a permissive read rule, while the full
`institutions` document stays access-controlled.

### Rule helper functions relevant here

Defined near the top of `firestore.rules`:

```javascript
function me() { return get(/databases/$(database)/documents/users/$(request.auth.uid)).data; }
function myRole() { return me().role; }
function myInstitutionId() { return me().institutionId; }
function isSuperAdmin() { return isSignedIn() && myRole() == 'super_admin'; }
function isAdmin() { return isSignedIn() && myRole() == 'institution_admin'; }
function isAdminOrAbove() { return isSuperAdmin() || isAdmin(); }
```

`myInstitutionId()` reads the _same_ `users/{uid}.institutionId` field
that client-side `AuthContext.fetchRole()` reads — the two are always
consistent, since both ultimately trust the same document. There is no
rules-level equivalent of the `'*'` sentinel `AuthContext` assigns to
`super_admin` client-side; `isSuperAdmin()` is checked as its own
independent branch in every rule that needs it.

---

## 9. Firebase — Indexes

**None required.** Every Firestore read this login flow performs is
either a single-document `get()` (`users/{uid}`, `institutions/{id}`) or
an unfiltered/single-field-filtered collection read against
`registration_directory` — none of which need a composite index.
Confirmed against `firestore.indexes.json`: no index references either
`registration_directory` or `institutions`.

---

## 10. Routing

[`src/App.tsx`](../../src/App.tsx) splits its entire route tree on one
boolean, computed once per render:

```ts
const isAuthRoute =
  location.pathname.startsWith("/login") ||
  location.pathname.startsWith("/register") ||
  location.pathname.startsWith("/password");
```

When `isAuthRoute` is true, `App()` renders a _separate_, small `<Routes>`
tree covering only `/login`, `/register`, and `/register/:institutionId` —
entirely disjoint from the large dashboard route tree rendered otherwise.
This split is why the competing-redirect bug in [§3](#3-the-institution-match-mechanism) mattered as much as
it did: navigating to `/dashboard` doesn't just change what's rendered
_within_ the auth tree, it discards the auth tree (and everything mounted
inside it, including `PostLoginInstitutionGate`) entirely in favor of the
dashboard tree.

```tsx
<Route path="/login" element={<PostLoginInstitutionGate />} />
<Route path="/login/:institutionId" element={<PostLoginInstitutionGate />} />
<Route path="/login/:institutionId/:role" element={<PostLoginInstitutionGate />} />
<Route path="/register" element={ !loading && user ? <Navigate to="/dashboard" replace /> : <RegistrationInstitutionPickerPage /> } />
<Route path="/register/:institutionId" element={ !loading && user ? <Navigate to="/dashboard" replace /> : <StudentRegistrationFormPage /> } />
```

The two longer `/login` addresses open the sign-in form straight away:

- `/login/:institutionId/:role` is the first-login email link
  (INSTITUTION_LOGIN_EMAILS_SPEC.md section 4).
- `/login/:institutionId` (added 2026-12-04) picks the institution and
  nothing else. It is where the forgot-password pages send a person back
  to. `parseInstitutionLink` in `src/lib/loginEmail/loginLink.ts` checks
  the id; an id that is not in the directory leaves the select empty, and
  an unknown role code on the longer address still means the normal
  choice screen.

`/register` and `/register/:institutionId` are untouched by this work —
they keep their own, simpler `!loading && user` redirect ternary, since
neither has an institution-selection-before-credentials step to race
against. Only `/login` needed the dedicated gate component.

---

## 11. File Reference

| File                                                                                                           | Role                                                                     |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [`src/scenes/(auth)/login/index.tsx`](<../../src/scenes/(auth)/login/index.tsx>)                               | `LoginPage`: choice screen or form, first-login and `/login/:institutionId` links |
| [`src/scenes/(auth)/login/ChoiceView.tsx`](<../../src/scenes/(auth)/login/ChoiceView.tsx>)                     | First screen: Sign In / Register with their lines, one corner help tip for both, and the `accountNotice` of an ended session |
| [`src/components/HelpTip.tsx`](../../src/components/HelpTip.tsx)                                               | The "?" help tip button and bubble, in the card's top-right corner; its open and close rules are in `src/lib/helpTip.ts` |
| [`src/scenes/(auth)/login/LoginFormView.tsx`](<../../src/scenes/(auth)/login/LoginFormView.tsx>)               | The form: state, validation, `onSubmit` (pending institution, then `signIn`) |
| [`src/scenes/(auth)/login/LoginCredentialFields.tsx`](<../../src/scenes/(auth)/login/LoginCredentialFields.tsx>) | Email Address and Password boxes and the Forgot password? links          |
| [`src/components/PublicCard.tsx`](../../src/components/PublicCard.tsx)                                         | Card, picture tile and heading of every signed-out page (login, register, password pages), in three widths, and the wide two-column layout (`layout="split"`) of the login form and the forgot-password page's first step, and a `corner` slot (the first screen's help tip); shared button, input, label and error classes |
| [`src/components/InstitutionSelect.tsx`](../../src/components/InstitutionSelect.tsx)                           | The native Institution `<select>` of the login and forgot-password pages, with the help line under it (`INSTITUTION_HINT`) |
| [`src/components/PasswordField.tsx`](../../src/components/PasswordField.tsx)                                   | Password box with show/hide; used by login, Set a new password and the change page |
| [`src/components/ButtonSpinner.tsx`](../../src/components/ButtonSpinner.tsx)                                   | Spinner and label of a working submit button                             |
| [`src/components/PublicPageShell.tsx`](../../src/components/PublicPageShell.tsx)                               | Page frame of every signed-out page (login, register, password pages); places `PublicFooter` (copyright, version, "Try the demo", "Designed by") at the bottom without covering the card; its `public-scale` class scales the page on wide screens |
| [`src/public-theme.css`](../../src/public-theme.css) | The signed-out pages' colour tokens, light in `@theme` and dark under `:root.dark` |
| [`src/lib/theme.ts`](../../src/lib/theme.ts) | `resolveTheme` and `initTheme`: saved theme, else the landing page's, else the device's |
| [`src/components/PostLoginInstitutionGate.tsx`](../../src/components/PostLoginInstitutionGate.tsx)             | Route-level guard; sole owner of post-auth navigation for `/login`       |
| [`src/lib/pendingLoginInstitution.ts`](../../src/lib/pendingLoginInstitution.ts)                               | sessionStorage one-shot handoff + `doesInstitutionMatch`                 |
| [`src/lib/AuthContext.tsx`](../../src/lib/AuthContext.tsx)                                                     | `signIn`/`signOut`, role/institution resolution, app-wide auth state     |
| [`src/lib/registrationDirectory.ts`](../../src/lib/registrationDirectory.ts)                                   | `fetchAllInstitutions` / `fetchAcceptingInstitutions`, both cached       |
| [`src/components/forms/InstitutionForm.tsx`](../../src/components/forms/InstitutionForm.tsx)                   | Institution creation; seeds `registration_directory` at creation time    |
| [`src/components/RegistrationDirectoryToggle.tsx`](../../src/components/RegistrationDirectoryToggle.tsx)       | Institution-side registration toggle + directory self-heal               |
| [`src/lib/directoryBrandSync.ts`](../../src/lib/directoryBrandSync.ts)                                         | Copies a saved name or logo into the existing directory entry (§6 item 3) |
| [`src/lib/directoryLogo.ts`](../../src/lib/directoryLogo.ts)                                                   | The entry's 128 px logo copy and its `logoSource` fingerprint (§6)        |
| [`src/components/Protected.tsx`](../../src/components/Protected.tsx)                                           | Dashboard route guard (auth-only, institution-match-unaware)             |
| [`src/App.tsx`](../../src/App.tsx)                                                                             | Route tree; `/login` → `PostLoginInstitutionGate`                        |
| [`src/lib/postLoginDecision.ts`](../../src/lib/postLoginDecision.ts)                                           | `decidePostLogin`: dashboard, mismatch or deleted institution            |
| [`src/lib/__tests__/pendingLoginInstitution.test.ts`](../../src/lib/__tests__/pendingLoginInstitution.test.ts) | Unit tests — §12                                                         |
| `firestore.rules:719-739`                                                                                      | `institutions` + `registration_directory` rule blocks                    |

---

## 12. Testing

`src/lib/__tests__/pendingLoginInstitution.test.ts` covers the one
genuinely pure, isolated piece of this system: `setPendingLoginInstitution`
/ `consumePendingLoginInstitution` round-tripping and clearing correctly,
and every branch of `doesInstitutionMatch` (real-vs-real match/mismatch,
the `PLATFORM_ADMIN_SENTINEL` case against `'*'` and against a real ID,
and the unresolved-`null` case). Uses an in-memory fake `sessionStorage`
installed at `globalThis.sessionStorage`, matching the existing pattern in
`filterPersistence.test.ts`.

`src/lib/__tests__/postLoginDecision.test.ts` covers `decidePostLogin`.

Source-text guards (`?raw` imports compared through `flat()`) pin the
login form's wiring, so a refactor cannot drop it silently:

- `loginEmail.test.ts` — first-login and `/login/:institutionId` links,
  the hidden password box in link mode, and the pending institution being
  written before `signIn()` (reads `index.tsx`, `LoginFormView.tsx` and
  `LoginCredentialFields.tsx`).
- `signInFailure.test.ts` — the form acts on `describeSignInFailure` and
  counts only real failed attempts (`LoginFormView.tsx`).
- `forgotPasswordPages.test.ts` — the two Forgot password? links and the
  three-failure hint.
- `bundleBoundaries.test.ts` — the login files are the only scenes, with
  the dashboard shell and Set a new password, in the first page load. A
  new file under `login/` must be added to its `EAGER_SCENES`.
- `helpTip.test.ts` — the help tip's open and close rules (the reducer in
  `src/lib/helpTip.ts`: hover, keyboard focus, tap, Escape, a press
  outside) and its wiring: a real button with `aria-expanded`, no Popover
  API, no `title`, one tip in the first screen's corner holding both
  blocks, a name that never says "Sign In", and `PublicCard`'s `corner`
  placed after the heading in a `relative` card box.
- `publicScaling.test.ts` — `PublicPageShell` carries `public-scale`, and
  `index.css` sets `--public-unit` on the dialogs' curve (in `dvw`) and each
  scaled Tailwind variable. It reads `index.css` from disk, because CSS imported
  with `?raw` goes through Vite's CSS pipeline.
- `publicSplitCard.test.ts` — the wide card: the 64rem media query, the
  width `min(75dvw, calc(var(--public-unit) * 64))`, the 0.4s widening and
  the 0.2s fade, both only when motion is allowed; `PublicCard` as the one
  form with the right column after the left; the login form opening on the
  first pick and never closing; the forgot-password page wide on its first
  step only; and the Institution help line in `aria-describedby`.
- `publicDarkMode.test.ts` — every colour token in `src/public-theme.css`
  has a light and a dark value; each text and icon pair meets WCAG AA in
  both themes (4.5:1 for text, 3:1 for icons and the error border); and no
  signed-out file has a raw colour class or hex colour.
- `theme.test.ts` — `resolveTheme`'s order (saved, then the landing page's
  choice, then the device), the live device listener, toggling from the
  theme on screen, and the dashboard header's icon following it.

The directory's logo copy (§6) has its own tests:

- `directoryLogo.test.ts` — the copy's size and format, the fingerprint,
  keeping the original when shrinking fails (a link from another site),
  and `keepFreshPlan`, the registration switch's "what is out of date"
  decision.
- `directoryBrandSync.test.ts` — Brand Settings and the Institution
  Profile wizard copy a changed name or logo into an existing entry in the
  same batch, read the entry only when something changed, and never create
  one.
- `brandSettingsPage.test.ts` — Brand Settings mounts its form only once
  the school's saved details have loaded.
- `registrationDirectoryToggle.test.ts` — the switch and keep-fresh record
  each write in their local copy of the entry, and keep-fresh decides
  through `keepFreshPlan`.

The e2e `login()` helper (`e2e/helpers.ts`) clicks the choice button by
name ("Sign In"), picks from the field labelled "Institution", fills "Email Address"
and "Password", and reads a failure from `p.text-red-600, p.text-red-700`.
Keep those labels and classes, or change the helper with them.

**Not covered by automated tests** — consistent with this codebase's
existing precedent of not testing page-level components or one-off
scripts:

- `PostLoginInstitutionGate`'s actual routing/timing behavior (the thing
  the [§3](#3-the-institution-match-mechanism) bug lived in) — verified only by manual testing.
- `LoginFormView`'s rendered behavior (beyond the source guards above).
- `InstitutionForm.tsx`'s and the backfill script's Firestore writes.

---

## 13. Known Limitations / Risks

- **Password changes need an administrator.** There is no self-service
  reset: a person asks on `/password/forgot`, and an administrator checks
  and approves the request before Firebase emails the link (§1 step 7).
- **`registration_directory`'s self-heal effect (§6 item 2) is the only
  thing keeping a long-lived entry's active academic year from drifting
  stale** — it only runs when an `institution_admin` happens to visit that
  settings section. There's no scheduled/triggered re-sync. The name and
  logo no longer depend on it: they are copied when saved (§6 item 3). A
  name or logo written some other way (the Firebase console, a script)
  still waits for the self-heal or the switch.
- **Every login visitor downloads every directory entry, logos included.**
  The entry holds the 128 px copy (about 5–25 KB), not the full logo, so
  this stays small. The logo backfill (§6 item 5) replaced the one
  remaining full-size logo on 2026-12-22. A logo written some other way
  (the Firebase console, a script) waits for the next dashboard save or a
  use of the switch, or for the keep-fresh check, which runs only while
  the school accepts registrations.
- **The backfill scripts' `updatedBy` values are literal strings**
  (`'backfill-registration-directory-script'` from the first backfill,
  and `'backfill-directory-logos-script'`, which one entry keeps until its
  next write), not real `users/{uid}` references. Both scripts are
  removed. This is fine today since nothing downstream assumes
  `updatedBy` is always a valid user reference, but would need revisiting
  if that ever changes.
- **Email uniqueness is platform-wide, not per-institution** (§4) — a
  prospective user cannot have the same email address registered under
  two different institutions. This is an existing, unrelated platform
  constraint, not something introduced by this work, but it's the reason
  the institution-match check exists at all: without it, correctly
  authenticating with valid credentials says nothing about which
  institution's data the account should be allowed to view.
- **The sentinel documents in `institutions`** (`_placeholder`,
  `_platform`, `master`) rely on a hardcoded skip-list in the backfill
  script (§6). If a new sentinel/reserved document is ever added to that
  collection, it needs to be added to `NON_INSTITUTION_IDS` there too, or
  it would incorrectly become selectable on `/login`. Since SMS-171 the same
  ids are also in the app (`src/lib/systemInstitutions.ts`), the scripts
  (`SYSTEM_INSTITUTION_IDS`) and `firestore.rules` (`isSystemInstitution`);
  a test keeps the lists equal, so a new one goes in all of them. The records
  also carry `system: true` (`scripts/mark-system-institutions.mjs`), and the
  super admin's pickers and dashboard lists hide a record named by either;
  the dashboard's institution counts subtract only the marked ones.
- **Two palettes.** The signed-out pages use the slate colour tokens in
  `src/public-theme.css`; the dashboard still uses gray classes with
  `dark:` variants. Signing in moves from one to the other until the
  dashboard moves onto the tokens (BACKLOG "Dashboard colours on named
  tokens").

---

## 14. Manual QA Checklist

- [ ] First view of `/login` → Sign In: only the Institution select is
      visible; Email/Password are not present until an institution is
      chosen.
- [ ] Selecting a real institution reveals Email/Password; the card's logo
      swaps to that institution's logo, and a screen reader names it
      "<school> logo".
- [ ] Selecting Platform Administration reveals Email/Password; the logo
      falls back to the default ("Platform logo").
- [ ] Deselecting back to the placeholder hides Email/Password again.
- [ ] **Matching credentials:** sign in with an account that belongs to
      the selected institution — lands on `/dashboard` normally.
- [ ] **`super_admin` via Platform Administration:** lands on `/dashboard`
      normally.
- [ ] **Mismatch:** valid credentials for institution A while institution
      B is selected — signed back out, redirected to `/login` with the
      mismatch error shown, email retained, password cleared.
- [ ] **`super_admin` selecting a real institution instead of Platform
      Administration:** treated as a mismatch.
- [ ] **Already-signed-in session hitting `/login` directly:** redirects
      straight to `/dashboard`, no mismatch check fires.
- [ ] **New institution created via the onboarding wizard:** immediately
      selectable on `/login`, no manual directory-toggle visit needed.
- [ ] **Logo saved in Brand Settings or the Institution Profile wizard:**
      after a reload of `/login`, picking that school shows the new logo.
      In the Firebase console its `registration_directory` entry's
      `logoUrl` starts with `data:image/webp` (or `data:image/png`), is a
      few KB, and `logoSource` is set.
- [ ] **Brand Settings (super admin):** picking a school fills its motto,
      phone, email, address and colour before the form can be saved.
- [ ] **Registration switch:** turning it on writes the entry once; a
      revisit of the page writes nothing more (no second `updatedAt`).
- [ ] **Forgot password, switch off (default):** no link in the Password
      row; after 3 failures the hint says "Contact your administrator".
- [ ] **Forgot password, switch on:** the link shows in the Password row
      (under the email in first-login mode) and in the 3-failure hint, and
      it carries the typed email to `/password/forgot/<id>`. Platform
      Administration shows the "contact the platform owner" text.
- [ ] **`/password/change` with no or a bad code:** shows "This link has
      expired or has already been used", and the address bar has no query.
- [ ] **Change link from a production approval:** after the new password
      is set, the request is on Changed (not Link sent).
- [ ] **`/login/<institution id>`:** opens the form with that institution
      picked; Back goes to `/login`. An unknown id opens the form with
      nothing picked (from a 1024 px window it opens wide, with "Choose
      your institution to continue" on the right).
- [ ] `/register`'s own institution picker is unaffected — still lists
      only institutions with `acceptingRegistrations: true`.
- [ ] **Accessibility:** Sign In with an empty email: the error is
      announced and read again when the Email Address box takes focus
      (it is linked to the box). Tab to "← Back": it shows a focus ring.
      The show/hide password button is a 44 px target with a name that
      says what it will do.
- [ ] **Small screens:** at 320 px wide the login page and Set a new
      password have no sideways scroll, and every box is 44 px tall.
- [ ] **Set a new password** shows the same footer as the login page.
- [ ] **Help tip:** the first screen has one ? in the card's top-right
      corner, and its bubble explains both Sign In and Register. It
      opens on mouse hover, on Tab and on a tap, and stays open while
      the mouse is over its bubble. Escape closes it and leaves focus on
      the ?; a tap outside or on the bubble closes it. Tab goes ?, Sign
      In, Register. At 375 px the ? doesn't touch the logo tile and the
      bubble stays inside the card.
- [ ] **Wide screens:** at 2560 px wide the card, text, buttons and
      footer are larger in proportion (the register list's card is about
      800 px wide); at 1440 px and narrower they are as before.
- [ ] **Register pages:** the school list, the registration form and
      "Registration received" use the shared card with dark Submit
      Registration and Return to Sign In buttons, and "Registration
      received" takes focus so a screen reader announces it.
- [ ] **Wide card, login:** at 1280 px pick a school: the card widens to
      about 960 px, the left panel turns light slate and the fields fade
      in on the right. Tab order is still Back, Institution, Email
      Address, Password, Sign In. Pick the placeholder: the card stays
      wide and says "Choose your institution to continue". At 1024 px the
      card is about 768 px; at 1440 px about 1,024 px; below 1024 px it is
      one column as before.
- [ ] **Wide card, links and motion:** `/login/<institution id>` opens
      wide at once, with no motion. With reduced motion turned on, the
      card widens at once and the fields show without fading.
- [ ] **Wide card, forgot password:** at 1280 px the first step is wide
      (Institution and its help line on the left; Email Address, the
      message and Continue on the right). Continue narrows the card for
      "Send your request"; Back widens it again.
- [ ] **Help line:** "Not sure which to pick? Ask your school." shows under
      Institution on both pages, at every width, and a screen reader reads
      it with the box.
- [ ] **Dark theme:** with the dashboard's theme set to dark, every
      signed-out page is dark: the first screen and an open tip, the
      sign-in form (narrow and wide, with an error), the forgot-password
      steps, Set a new password, the password-change link page, the
      register list, the registration form and "Registration received".
      School logos sit on a light tile. Built-in selects and scrollbars
      are dark too.
- [ ] **Theme order:** with nothing saved, the pages follow the landing
      page's choice, else the device; switching the device between light
      and dark changes an open page at once. A theme saved in the
      dashboard wins over both, and the dashboard's sun/moon icon matches
      what is on screen.

---

## 15. Implementation History

For context on how this system reached its current state (not needed to
understand or maintain it going forward): `login-refactor` diverges from
`origin/main` at `6c894b2` (PR #47, the spreadsheet-export work). The
login-gating work landed as commits on top of that, including a
competing-redirect bug found via manual QA and fixed immediately after,
and a subsequent PR-prep review pass that hardened
`PostLoginInstitutionGate` against two timing-dependent edge cases (§3)
and made `InstitutionForm.tsx`'s two Firestore writes atomic (§6).

---

## 16. Session Persistence & the One-Session Lock

Two behaviours sit on top of the sign-in flow above. Both are described in more detail in `docs/ISSUES_AND_GAPS.md` #43.

**Tab-scoped sign-in.** `lib/firebase.ts` creates Auth with `initializeAuth(app, { persistence: browserSessionPersistence })` (falling back to `getAuth` if it was already initialised, as Vite HMR can cause). The sign-in lives in the tab's `sessionStorage`, so closing the tab ends it, a reload keeps it and a new tab starts signed out. This matches the React Query cache, which also persists to `sessionStorage`. It ends the session on that device; it does not revoke a token that was already issued.

**One active session per account.** `AuthContext.fetchRole` calls `claimSession` (`lib/sessionLock.ts`) after the role and inactive checks. The lock is `/sessions/{uid} = { sessionId, startedAt }` in the Realtime Database, claimed in a transaction; `onDisconnect().remove()` frees it the moment the tab's connection ends. A second sign-in while it is held is signed back out with `SESSION_IN_USE_MESSAGE` (shown through `accountNotice`). `signOut()` releases the lock before `firebaseSignOut`. An administrator's *Clear session* button stamps `users/{uid}.sessionResetAt`; a lock that started before that moment can be taken over, and the displaced session signs itself out with `SESSION_TAKEN_MESSAGE`. The pure decisions are in `lib/sessionLockLogic.ts` (unit-tested). It is enabled only when `VITE_SINGLE_SESSION_ENABLED=true` and `VITE_FIREBASE_DATABASE_URL` are set, and it fails open: if the database is slow or unreachable, sign-in waits up to 5 seconds and then proceeds, and a claim that commits late is finished or taken back out (a claim token tells a current claim from a superseded one).

Two details keep it from deleting someone else's lock. The server-side *remove on disconnect* handler is armed only once the lock is confirmed to be this tab's (right after a committed claim, and after a re-assert on reconnect), and it is cancelled when the session is displaced. Because an idle open tab would otherwise hold the lock indefinitely, every role has an inactivity logout (`lib/inactivityTimeout.ts`): 5 minutes for staff, 30 minutes for students and parents.

**Limits.** Enforcement is client-side (Firebase Auth still authenticates the second sign-in before it is refused), the Spark plan allows 100 simultaneous Realtime Database connections (one per signed-in tab), and the Firestore offline cache is not cleared on sign-out.
