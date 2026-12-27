# Dialogs

**Status:**

- **PR 1 (v2.71.0):** the shared `DialogShell` is a native `<dialog>` in the browser's top layer, with toasts drawn inside it, reduced motion respected app-wide, sizes that grow on wide screens, swipe-to-close sheets and the "You're leaving" load fallback.
- **PR 2a (v2.72.0):** adds the `alert` look and the options below, and moves the attendance, academic calendar, houses, registrations and account dialogs onto it.
- **PR 2b (v2.73.0):** adds the `sheetOnPhone`, `swipe` and `fullscreen` options and moves the last nine: the exams, assignments, gradebook (with its tour), lesson notes and the PDF viewers. Every hand-rolled modal is now on `DialogShell`, except `FormModal`.
- **Still to do:** the `FormModal` rebuild, in `docs/BACKLOG.md`.

**Scope:** every dialog built on `components/DialogShell.tsx`, which includes every `ConfirmDialog`, the unsaved-changes prompt and the "You're leaving" check.

## Why

The shared dialog was a `div` drawn over the page at `z-index: 50`. Anything drawn later or higher could cover it, the page behind stayed reachable by screen readers, and keyboard focus was kept inside by hand-written code. Two open dialogs both closed on one Escape. Toasts had no screen-reader announcement.

A native `<dialog>` opened with `showModal()` sits in the browser's **top layer**, above everything on the page whatever its `z-index`, and makes the page behind it **inert**: nothing there can be clicked, focused or read until the dialog closes. Browsers handle Escape and the Android back gesture, and screen readers announce it as a dialog.

## How to use it

```tsx
{
  open && (
    <DialogShell
      title="Delete this plan?"
      onClose={() => setOpen(false)}
      busy={saving}
    >
      …
    </DialogShell>
  );
}
```

- **Open while mounted.** Render it to show it, and stop rendering it to close it. The X, Escape and the back gesture call `onClose`.
- **`busy`:** while a save is in flight, nothing closes it and the X is disabled.
- **Variants:**
  - **plain** (the default, 28 units wide);
  - **`wide`** (56 units, for a picture);
  - **`card`** (42 units, roomier, for reading a rubric);
  - **`sheet`** (36 units, rising from the bottom on a phone, with a grab handle);
  - **`alert`** (plain width) for a consequential choice: deleting, deactivating an account, clearing a session, submitting an exam. It is `role="alertdialog"` with no X, so its own buttons (and Escape, unless busy) are the way out. `AccountDialog`, the house delete and the exam's Submit use it;
  - **`sheetOnPhone`**: a `sheet` below 768px (`MOBILE_QUERY`, with the swipe handle) and a `card` above it. The lesson-note view uses it;
  - **`fullscreen`**: fills the screen under a dark bar (in both themes, as a document viewer's) holding the title, the page's own buttons (`headerActions`) and the X; the content fills the rest. The PDF viewers use it. While the focus is inside a PDF the browser's viewer has the keys, so the X is the way out there.
- **Options:**
  - **`title`** is any React content (a name in bold, say), not only text;
  - **`describedBy`**: the id of the text that explains the choice (`aria-describedby`), read after the title;
  - **`closeLabel`**: what the X says, when closing does something else (stopping a download);
  - **`tourHostId`**: an id for a full-screen layer inside the dialog that a page tour draws into (a tour step's `viewportID`), so the tour's card sits above the dialog. The gradebook's Add column uses it: its five field steps name `GRADEBOOK_COLUMN_TOUR_HOST` and take no arrow keys (`blockKeyboardControl`), and `hooks/useGradebookTourBridge.ts` moves the tour on when the dialog opens on "+ Column", closes it outside the field steps, moves on to the grid when a column is saved, and steps back to "+ Column" if it's closed unsaved mid-tour;
  - **`urgent`**: a darker backdrop that blurs the page (`src/inactivity-warning.css`). Only the inactivity countdown uses it (`INACTIVITY_WARNING_SPEC.md`), so it stands apart from every other dialog;
  - **`swipe`**: `false` turns a sheet's swipe off without disabling the X (the lesson note during "Download all", whose X then stops the run).
- **First focus:** an element marked `data-autofocus` gets it; otherwise the first field (a `select` counts) or button that isn't the X or disabled.
- **Its own content** should use the looks in `components/dialogStyles.ts` (text, buttons, the button row), which are in `em` so they grow with the dialog. The main button takes `DIALOG_PRIMARY_CLS` with `style={DIALOG_PRIMARY_STYLE}`, the school's colour deepened for 4.5:1.

### Moving a hand-rolled modal onto it

1. Replace its overlay `div` with `<DialogShell title=… onClose=… busy=…>`, and delete its own heading and X: the shell gives both.
2. Use `dialogStyles` for the text and buttons; a list that scrolls inside the dialog gets `min-h-0`.
3. Pass `busy` for its saving or deleting flag, so Escape and the X wait. A Firestore write only settles once the server answers, so `busy` alone traps someone who loses the connection: `hooks/useDialogWrite.ts` gives a `locked` flag that lets go while offline, and toasts for closing early and for how the write ended (the gradebook's Add column and Edit column; the other dialogs are in BACKLOG).
4. Find it in e2e by role and name (`getByRole("dialog", { name })`), never by its classes. To measure its size, measure its `.dialog-box`: the `<dialog>` itself covers the whole screen.
5. A menu inside it that closes on Escape handles the key on itself (React `onKeyDown`) and calls `preventDefault()`, not on `document`, which runs after the dialog's own Escape (`TemplateMenu` in the exam import, `ExportMenu` in the gridsheet preview).

Already moved:

- **PR 2b:** the exam's Submit (alert, focus on Go back) and Import (card size on the file step, wide after), the assignment Grade and Convert to Gradebook, the gradebook's Add column (with its tour) and Edit column, the lesson-note view (`sheetOnPhone`), and the report card, progress report, report builder and attendance gridsheet PDF viewers (`fullscreen`).
- **PR 2a:** the register's save and fill confirms, its PDF export, the calendar's New Time Block and Edit Session Days, the house delete (alert) and Manage Students (card), the registration and its "Convert to accounts" steps (one dialog whose title changes; it can't close while an account is being created), and `AccountDialog` (alert).

## How it behaves

| What                       | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Top layer**              | `showModal()` on mount and `close()` on unmount, in a layout effect. The explicit `role="dialog"` stays, because `hooks/useSwipe.ts` and tests find dialogs by it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Escape**                 | React's `onKeyDown` on the `<dialog>`, so anything inside handles it first. A search box's first Escape clears it (`SearchBox` stops the event), and in nested dialogs the inner one closes alone (it calls `preventDefault`, which the outer one sees). `preventDefault` also stops the browser's own `cancel`. The dialog also stops the event, so listeners on `window` never see an Escape it handled: the gradebook tour would otherwise take the same key as a skip. Code that handles Escape inside a dialog must call `preventDefault()`, not only `stopPropagation()`: otherwise the browser's `cancel` still closes the dialog. Listeners on `document` (the sidebar drawer's) skip an Escape whose `defaultPrevented` is set. |
| **The browser closing it** | A `cancel` event (the back gesture) is treated as Escape. If a browser closes it anyway, it calls `onClose`, or reopens it while `busy`. A `close` event that reaches a dialog that's open again (React mounts effects twice in development) is ignored.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Focus**                  | The element that had focus is noted before `showModal()` moves it. Focus goes to an element marked `data-autofocus`, else the first field or button (not the X), and returns on close. Tab can't reach the page; it moves through the dialog and the browser's own controls. Safari doesn't focus a clicked button, so focus returns to the opener when the dialog was opened from the keyboard.                                                                                                                                                                                                                                                                                                                                         |
| **Toasts**                 | Each dialog offers an element to draw toasts in (`lib/toastHost.ts`), and `lib/ToastContext.tsx` portals them into the most recent one. Otherwise they'd be behind the dialog, inert. Errors and warnings are `role="alert"` and the rest `role="status"`. Every toast goes by itself after a few seconds (the inactivity countdown, once a toast, is a dialog now). A dialog opening or closing moves the toasts and mounts them again; only a toast's first mount announces it, so they aren't read twice.                                                                                                                                                                                                                                                                  |
| **Backdrop**               | `::backdrop`, black at 60% (70% and blurred with `urgent`). Clicking it does nothing, as before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **The page behind**        | It doesn't scroll while a dialog is open (`html:has(dialog[open]:modal)` in `src/index.css`). The dashboard's own document never scrolls (its panes do), so no scrollbar disappears and nothing shifts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Sizes**                  | `--dialog-unit` is 16px up to a 1440px-wide screen, then grows with the width and no upper limit: about 29px at 3840px, the landing page's curve. Widths, padding, gaps, the title and the X are multiples of it (`src/index.css`, keyed by `data-variant`), and the dialog's font size is the unit, so text in `em` grows too. Text written in `rem` inside a dialog doesn't grow yet (BACKLOG "Proportional scaling across the dashboard"). The X is never smaller than 44px.                                                                                                                                                                                                                                                          |
| **Motion**                 | A 0.15 s fade and lift as it opens (a sheet slides up), only with `prefers-reduced-motion: no-preference` and where the browser supports `@starting-style`. Closing is instant. With reduced motion, the app-wide backstop in `src/index.css` stops every animation and transition.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Swipe**                  | On a sheet, on a touch screen (`(pointer: coarse)`), a downward drag of 80px or a quick flick on the handle closes it (`lib/sheetSwipe.ts`, `components/SheetHandle.tsx`). The sheet follows the finger only when motion is allowed. Never while `busy`. The handle is hidden from screen readers, which close the sheet with its buttons.                                                                                                                                                                                                                                                                                                                                                                                               |
| **Contrast**               | Buttons in the school's colour (`--brand-button-bg`) are deepened just enough for white text to reach 4.5:1 (`lib/brandContrast.ts`, set by `components/BrandApplicator.tsx`). The default before sign-in is `#027cbb`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

## "You're leaving" when its code can't load

`OutsideLink` loads the dialog's code when the pointer comes over a checked link, the link is focused or touched (`lib/moduleLoader.ts`), so it's normally ready by the click.

- **If the download failed** (offline, or a tab left open across a deploy): the click isn't stopped, and the browser opens the link itself, with `rel="noopener noreferrer"`, as an unchecked link does.
- **If it's still downloading at the click:** the check shows once it arrives. If it fails then, the site opens while the click still counts. A browser that blocks that leaves the next click to go straight through.

## No JavaScript

Dialogs need JavaScript. With it turned off, `index.html`'s notice says so.

- It follows the device's light or dark setting, with text contrast above 4.5:1 in both.
- It grows on wide screens on the same curve.
- `<meta name="color-scheme" content="light dark">` lets the first paint follow the device. Once `src/index.css` loads, `color-scheme` follows the app's `dark` class instead (SMS-131), so built-in controls match the app's theme; the notice keeps its own colours for the device's setting.

## Browsers

- **Floor:** Safari 16.4 and the last two versions of Chrome, Edge, Firefox and Samsung Internet (`LANDING_PAGE_SPEC.md`). That covers `showModal`, `::backdrop`, `inert`, `:modal` and `:has()`.
- **Only where supported:** `@starting-style` (the open animation, Safari 17.5).
- **Not used:** `closedby` and `popover`, which Safari 16.4 lacks.

## Tests

- **Unit tests:**
  - `dialogsTopLayer.test.ts`: the frame, Escape, the close backstops, focus return, toasts, swipe, the load fallback, scaling and motion, the phone sheet, fullscreen and a long title;
  - `gradebookTourDialog.test.ts`: the gradebook tour inside Add column, and the column dialogs when the connection drops;
  - `brandContrast.test.ts` and `noscriptNotice.test.ts`;
  - the existing pins on `DialogShell` (`confirmDialog`, `attemptRobustness`, `examPictureView`, `questionSheet`, `resultsMobile`).
- **Cross-browser** (`npm run test:e2e:dialogs`, `playwright.dialogs.config.ts`): a test page with the real components and no Firebase (`e2e/dialogs/harness/`), run in Chromium, Firefox and WebKit. It checks:
  - the top layer and the inert page;
  - Tab, Escape (top dialog only), a search box's first Escape, and busy;
  - focus return and a clickable toast inside the dialog;
  - 375px and 3840px, and reduced motion;
  - axe (WCAG 2.2 AA) in both themes, for a dialog, an alert and a fullscreen viewer;
  - `sheetOnPhone` (a card on a wide screen, a sheet that swipes closed on a phone) and `fullscreen` (its size, its bar and Escape);
  - an alert (role, description, no X, the marked button focused, Escape) and a select as the first field;
  - the swipe, in Chromium and WebKit, since Firefox can't emulate a phone.
- **The app's own e2e** (production Firebase): the specs that open dialogs are listed in the PR.

## Still to do

- **`FormModal`:** rebuild it on `DialogShell` (BACKLOG, ISSUES_AND_GAPS #28).
- **Scaling the rest of the dashboard** (BACKLOG).
