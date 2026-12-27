# Inactivity warning: the countdown dialog

**Status:** built 2026-12-26 on branch `inactivity-countdown-dialog` (not yet merged). Resolves ISSUES_AND_GAPS item 103.

**Scope:** the warning before the inactivity sign-out (or the offline lock). The timeouts themselves are unchanged: 5 minutes for staff and spectators, 30 minutes for students and parents (`src/lib/inactivityTimeout.ts`).

## Why

The warning used to be a small toast in the bottom-right corner, shown 10 seconds before the sign-out, and any mouse move, key press or scroll cleared it. It was easy to miss, hard to read from a distance, cleared by accident, and shorter than the 20 seconds WCAG 2.2.1 (Timing Adjustable, Level A) asks for.

## Decisions

| #    | Decision                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| IW1  | The warning is a dialog in the browser's top layer (`DialogShell` with `alert`), centred on every screen, never a phone sheet.                                                                                                  |
| IW2  | It appears when **30 seconds** are left (`WARNING_LEAD_MS`), for every role.                                                                                                                                                   |
| IW3  | Its backdrop is darker and blurs the page (`DialogShell` `urgent`). Only this dialog has it; other dialogs keep theirs.                                                                                                        |
| IW4  | Once it shows, only **Stay signed in** or Escape keeps the session. Mouse moves, key presses, scrolling and keep-alive pings are ignored (`activityEffect` in `src/lib/inactivityClock.ts`). Before it shows, they count as before. |
| IW5  | Stay signed in has the focus. The other button is **Sign Out**, or **Lock now** when the tab would lock (offline staff). Both ask about unsaved changes first, as the header's buttons do. Sign Out leaves unsent register saves on the device, as the idle sign-out does. |
| IW6  | The countdown keeps running under that question. At zero the automatic sign-out (or lock) happens, and nothing stops it.                                                                                                        |
| IW7  | The text is large: the number is 4 dialog units (about 64px on a laptop, about 115px on a 4K TV), capped by the screen width on a narrow phone. A ring around it empties as time runs out.                                     |
| IW8  | The browser tab's title counts down too ("(0:25) Signing out · …"), so the warning is seen from another tab. The page's title comes back afterwards.                                                                           |
| IW9  | After an inactivity sign-out, the login page says "You were signed out because you were inactive." (the existing `signOut(notice)` path).                                                                                      |
| IW10 | Stay signed in makes no network call. Nothing in Firebase changes: no rules, collections, indexes, reads or writes.                                                                                                             |
| IW11 | The dialog is loaded with the app, never on demand: it must show offline, and just after a deploy, when a lazy chunk may be gone (ISSUES_AND_GAPS item 102).                                                                  |

## How it is built

- **`src/hooks/useInactivityLogout.ts`** keeps the clock (last activity, a one-second tick, a look at the clock on every wake-up). It returns `{ warning, stay }`: the seconds left and what happens at zero, or `null`, and the function the dialog calls to keep the session. It re-renders only while the countdown shows.
- **`src/components/InactivityGuard.tsx`** is the one place it is mounted. The dashboard layout and the forced change-password page render it, so the once-a-second update re-renders only the guard.
- **`src/components/InactivityWarningDialog.tsx`** draws the dialog, the ring and the tab title. Its wording is in `src/lib/inactivityText.ts`, and its styles are in `src/inactivity-warning.css`.

## Accessibility

- `role="alertdialog"`, labelled by its title and described by its message. Screen readers hear both once, when it opens.
- The big number and the ring are hidden from screen readers (`aria-hidden`). A polite live region says "10 seconds left." once; nothing is read every second.
- The ring moves smoothly only with `prefers-reduced-motion: no-preference`; otherwise it steps once a second. In forced colours it is drawn in system colours.
- The buttons are at least 44px tall and grow with the dialog. The main button uses the school's colour, deepened for 4.5:1.
- Both themes are covered. The number's digits are all the same width (`tabular-nums`), so it doesn't jiggle.

## Other dialogs and overlays

- **A dialog already open** (the unsaved-changes question, a form): the countdown opens later, so it is on top, and the other one is inert behind it. After Stay signed in, the focus goes back where it was.
- **A dialog that opens by itself while the countdown shows** (an expired register save): the countdown opens again on top (`useStayOnTop`). It doesn't after the person pressed Sign Out or Lock now, so the question they asked for stays on top.
- **Popovers** (the register grids' cell pickers) close when any modal dialog opens. Losing one 30 seconds before a sign-out is accepted.
- **The page tour** is not in the top layer, so the countdown covers it. Escape in the dialog never reaches the tour as a skip.
- **The lock screen** replaces the page, and a sign-out reloads to the login page, so the countdown goes with them.
- **Exams:** a modal dialog doesn't blur the window, so the exam's activity log records no "left the page". An exam in progress still keeps the student active (`useKeepAliveWhileOpen`).

## Browsers

- `showModal()` and `::backdrop` are within the app's floor (DIALOGS_SPEC "Browsers").
- The blur needs the `-webkit-` prefix in Safari before 18; both are set. `::backdrop` inherits custom properties only from Chrome 122, Firefox 120 and Safari 17.4, so the blur radius is in `vw`.
- Where the blur isn't supported, and with `prefers-reduced-transparency: reduce` (Chromium only) or forced colours, the backdrop is just darker. The blur never animates, because it is costly on TVs and low-end phones.
- The tab title is best effort: after five minutes hidden, Chrome runs a hidden tab's timers about once a minute.

## No JavaScript

The dialog is drawn by React, so a `<noscript>` inside it would never show. The app-wide notice in `index.html` already says JavaScript is needed. No `<noscript>` is added.

## Later

- **Drafts:** keep unsaved work as an encrypted, account-bound draft that comes back after the next sign-in and is deleted after 24 hours. A spec of its own. Today the sign-out purge keeps an exam's answer backup only when another device takes the session (`keepExamAnswersOnNextPurge`), so an inactivity sign-out deletes it.
