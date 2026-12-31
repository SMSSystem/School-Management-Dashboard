# Document Viewer: Spec

> **Status (2026-12-31): V1a built** (the viewer core, the shared pdf.js loader, the build's pdf.js files, and View on Lesson Notes and Lesson Plans); V1b and V2–V4 not built. The owner made decisions DV1–DV31 (section 2) between 2026-12-24 and 2026-12-31, over the first draft and six reviews, and DV32–DV38 while planning and building V1a (Review history, at the end). Choices made while writing the spec, not asked, are marked "default" and listed in section 22.
> **Base:** written against app v2.144.0. It follows [`DESIGN_PRINCIPLES.md`](../DESIGN_PRINCIPLES.md), [`ENGINEERING_PRINCIPLES.md`](../ENGINEERING_PRINCIPLES.md) and [`SECURITY_PRINCIPLES.md`](../SECURITY_PRINCIPLES.md).
> **Scope of this document:** reading the files people have uploaded, inside the app, without downloading them. It covers the decisions, each role's view, where the View button appears, how files are drawn, the controls, states and messages, the Firebase cost, accessibility, security, the code it touches, the tours, the pull requests and the tests.

## 1. Context

Files uploaded to Lesson Notes, Lesson Plans, assignments, submissions and rubrics can only be **downloaded** today. To read one, a person saves it, finds it in their downloads and opens it in another app. On a phone that means leaving the app, and a parent or student may not have an app that opens the file at all.

The **Document Viewer** shows the file in the app instead. It doesn't replace Download: Download stays wherever it is today.

### 1.1 What the app does today

| Piece                               | File                                                                                                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| File types                          | `src/lib/documentUpload.ts`                                                                         | Uploads accept PDF, Word (.docx), PowerPoint (.pptx), JPEG, PNG and WebP. `sniffDocumentType()` knows a PDF or a photo from its first bytes; a ZIP is told apart as Word or PowerPoint by its declared type and name. Rubrics also accept .xlsx, .csv and .md (`rubricFileKinds.ts`).                                                                                                                                                            |
| Lesson Notes and Lesson Plans files | `src/lib/recordFiles/recordFileDownload.ts`, `lessonNoteAttachment.ts`, `lessonPlanFileDownload.ts` | `fetchRecordFile()` reads one file on demand: one `getDoc` of its `attachment/{fileId}` document, plus a Realtime Database read for a file over 500 KB. `loadRecordFile()` first looks for a copy on the device (`noteFileStore.ts`, IndexedDB, 50 MB, wiped at sign-out).                                                                                                                                                                       |
| Assignment attachment               | `src/components/AssignmentAttachment.tsx`                                                           | A small file is embedded in the assignment and saved through an `<a href=dataUrl download>`. A large one is read with `getBlobDataUrl()` when Download is pressed.                                                                                                                                                                                                                                                                               |
| Submission files                    | `src/lib/submissionUpload/submissionDownload.ts`                                                    | `loadSubmissionFile()` reads a file's chunks (one `getDoc` per chunk), joins them, and keeps a device copy (`submissionFileCache.ts`). The copy is encrypted with the account's own key, kept for at most 14 days or until the school's removal date, in 50 MB shared by every account on the device, and deliberately not deleted at sign-out (`sessionPurge.ts`): without the key it can't be read. Group work uses the same path (`groupId`). |
| Rubric files                        | `src/lib/rubricFileStore.ts`, `components/rubric/RubricDownloadMenu.tsx`                            | `fetchRubricFile()` reads the original file; the menu also offers copies generated from the grid.                                                                                                                                                                                                                                                                                                                                                |
| Large files                         | `src/lib/blobStore.ts`                                                                              | `getBlobDataUrl()` reads a file from the Realtime Database. It raises the download counters first and refuses past the school's monthly limit (the download gate). It fails closed.                                                                                                                                                                                                                                                              |
| Saving                              | `src/lib/downloadFile.ts`                                                                           | `saveBlob()` hands a Blob to the browser as a download.                                                                                                                                                                                                                                                                                                                                                                                          |
| PDF engine                          | `src/lib/pdfLib.ts` `loadPdfLib()`, `examPdfSnapshot.ts`                                            | pdf.js (`pdfjs-dist` 6.4.299, legacy build) is lazy-loaded with its worker from the app itself, through one shared loader (V1a moved it out of `examPdf.ts`). The exam import reads text with it, and the exam builder's snapshot tool draws pages on a canvas.                                                                                                                                                                                  |
| Word reader                         | `src/lib/docxText.ts`                                                                               | Reads a .docx's paragraphs, list numbers and pictures by scanning the XML by hand, without a DOM. Tables, text boxes and shapes are skipped and counted.                                                                                                                                                                                                                                                                                         |
| Report PDFs                         | `src/components/reports/PdfViewerModal.tsx`                                                         | The Report Card, Progress Report and Report Builder show PDFs made in the browser through `@react-pdf`'s `PDFViewer`, an iframe, in a full-screen `DialogShell`.                                                                                                                                                                                                                                                                                 |
| Staying signed in                   | `src/hooks/useKeepAliveWhileOpen.ts`                                                                | While a viewer is open the person counts as active, for up to 15 minutes. Scrolling, keys and taps inside the viewer also count, since `useInactivityLogout.ts` listens in the capture phase.                                                                                                                                                                                                                                                    |
| Spectator                           | `firestore.rules`, `database.rules.json`                                                            | The rules refuse submission files (SUBMISSION_FILES_SPEC.md S26) and rubric files (`!isSpectator()`) to the spectator. They let the spectator read lesson-note files, lesson-plan files and the assignment attachment (`canReadAdminData()` includes the spectator), and the Lesson Plans page and the note dialog show them Download.                                                                                                           |
| Service worker                      | `src/sw.ts`, `lib/serviceWorker/precacheSelection.ts`                                               | Keeps the app's core code and the two attendance registers on the device. Every other page's code, pdf.js included, is fetched on demand and works only online, unless it is still loaded in the open tab.                                                                                                                                                                                                                                       |
| Content Security Policy             | `vercel.json`                                                                                       | Sent as `Content-Security-Policy-Report-Only`: it reports breaches but blocks nothing yet (BACKLOG.md, "Make the Content-Security-Policy enforcing"). It already allows `'wasm-unsafe-eval'`, `blob:` images and `'self'` workers.                                                                                                                                                                                                               |

## 2. Decisions

Owner decisions, 2026-12-24 (DV1–DV4) and 2026-12-30 (DV5–DV8, DV9–DV13 in the first review, DV14–DV19 in the second), and 2026-12-31 (DV20–DV21 in the third, DV22–DV24 in the fourth, DV25–DV28 in the fifth, DV29–DV31 in the sixth, DV32–DV36 in V1a's plan, DV37–DV38 while building it).

| #    | Decision                                                                                                                                                                                                                                                                                                              | Why                                                                                                                                                                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DV1  | **PDFs and photos (JPEG, PNG, WebP) are shown in full.** Word and PowerPoint files get a **plain-text view** (section 8), built last, through the app's own readers. There is no new library and no third-party viewer.                                                                                               | Office layout can't be drawn faithfully in a browser without a large library or a viewer that sends the file elsewhere, and these include minors' files.                                                                                                                  |
| DV2  | **The spectator gets no viewer.** Files stay closed to them, and the rules don't change. _Revised by DV9: the rules close only submission and rubric files to the spectator._                                                                                                                                         | A viewer can't stop someone saving what is on screen, so "view but not download" would be a courtesy, not a protection.                                                                                                                                                   |
| DV3  | **Files open in a full-screen dialog** (`DialogShell` `fullscreen`), with Previous and Next between the files of the same note, plan or submission (a rubric and an assignment hold one file each). Escape returns to where the person was: the page, or the note's dialog.                                           | The report PDFs already open this way, and it keeps the person where they were.                                                                                                                                                                                           |
| DV4  | **The View button goes on** Lesson Notes, Lesson Plans, the assignment attachment, submissions (group work included) and rubric files.                                                                                                                                                                                | These are every place that holds uploaded files.                                                                                                                                                                                                                          |
| DV5  | **Viewing doesn't mark a file as downloaded.** Only Download does. Viewing reuses and fills the device copy, so a second view costs no reads.                                                                                                                                                                         | Download all must still offer a file the person has only looked at.                                                                                                                                                                                                       |
| DV6  | **At most 500 pages.** For a longer PDF the viewer shows the first 500 and says "This file has {n} pages. The viewer shows the first 500. Download it to read the rest."                                                                                                                                              | Protects older phones; pages are drawn only as they come into view, so ordinary files are unaffected.                                                                                                                                                                     |
| DV7  | **The Word and PowerPoint text view is designed in full here and built as the last pull request.**                                                                                                                                                                                                                    | The design is settled now, while the build waits until the PDF and photo views are proven.                                                                                                                                                                                |
| DV8  | **Report PDFs:** first check the Report Card, Progress Report and Report Builder on an Android phone. If the iframe shows nothing, a later pull request moves them onto the viewer's PDF drawing (section 19, V5).                                                                                                    | `PDFViewer` is an iframe, which some phone browsers don't draw.                                                                                                                                                                                                           |
| DV9  | **The spectator gets View exactly where they can download today:** lesson-note files, lesson-plan files and the assignment attachment. No View on submissions or rubric files, which the rules refuse them. No rules change.                                                                                          | The viewer adds no access of its own (section 3), and hiding View where Download already shows would protect nothing (the reasoning of DV2).                                                                                                                              |
| DV10 | **No shortcut key moves between files.** The Previous and Next buttons do, and a swipe on touch screens.                                                                                                                                                                                                              | Alt+← and Alt+→ are the browser's Back and Forward keys, and a page can't reliably take them over.                                                                                                                                                                        |
| DV11 | **The assignment attachment and rubric files get an encrypted device copy**, as submissions have, and files opened in one viewer session stay in memory until it closes.                                                                                                                                              | Without a copy every view reads Firestore again, and a large attachment uses the school's monthly download allowance again. The copy is handled as submission copies are: encrypted with the account's key, so after sign-out on a shared device nobody else can read it. |
| DV12 | **The service worker keeps the viewer's code** (the viewer, pdf.js, its worker, fonts, character maps and decoders) the first time the viewer is used. A new version clears it, and the next use online fills it again. _Narrowed by DV14 and DV16: the open tab only, each part as it is used, cleared at sign-out._ | A file viewed before, with its device copy, then opens with no connection. People who never use the viewer download nothing extra.                                                                                                                                        |
| DV13 | **Offline with no device copy, the viewer says so at once.** Online, a read that takes over 30 seconds stops with Try again.                                                                                                                                                                                          | A read made offline can wait for the connection or fail only slowly, which would leave a skeleton showing with no explanation.                                                                                                                                            |
| DV14 | **Offline works in the open tab only.** The service worker keeps each part of the viewer as it is first used, strictly on use; nothing is fetched in advance.                                                                                                                                                         | After a reload with no connection the pages that hold files don't load (their code isn't kept) and Firestore keeps nothing on the device (ISSUES_AND_GAPS.md item 51), so there is no View to press.                                                                      |
| DV15 | **Every offline failure shows the usual line,** "You're offline. Open this file again when you're back online.": a file with no copy, and a font, character map, decoder or part of the viewer that was never fetched. The next View fetches the viewer's code again, without a reload.                               | One message for one cause; the person can't act on the difference.                                                                                                                                                                                                        |
| DV16 | **The viewer's code cache is cleared at every sign-out,** wherever `sessionPurge.ts` runs (Sign Out, the inactivity sign-out, a displaced session, an expired or revoked sign-in).                                                                                                                                    | One rule with no gaps. Device copies of files are a separate store and stay (DV11, DV20). The cost is accepted: the next use downloads the viewer's code again (about 2.5 MB for a PDF: pdf.js and its worker).                                                           |
| DV17 | **Inside the toolbar, ← and → move between its buttons** (one Tab stop, a roving tabindex, as `LetterFilter.tsx` does). The page keys act when focus is on the pages area, which is focusable and labelled "Pages of {file name}".                                                                                    | `role="toolbar"` promises arrow keys between its buttons, so they can't also turn pages there.                                                                                                                                                                            |
| DV18 | **Opening a document, or drawing one page, that runs past 20 seconds is cancelled.** The viewer shows "This file couldn't be opened." with Download, and replaces the pdf.js worker.                                                                                                                                  | A crafted or badly made PDF (huge compressed streams, a very slow page) can keep pdf.js busy within the page and pixel limits.                                                                                                                                            |
| DV19 | **Unexpected failures go to `reportError` with `quiet: true`:** the detail goes to the browser console, and the person sees only the dialog's own message.                                                                                                                                                            | `reportError` otherwise adds a toast, which would say the same thing twice. The app has no remote error log.                                                                                                                                                              |
| DV20 | **The copies of large attachments and rubric files share the submissions' encrypted store:** one 50 MB pool per device, 14 days at most, least recently used dropped first.                                                                                                                                           | One set of limits and one store to reason about; `viewerFileCache.ts` is a thin entry into it, not a store of its own.                                                                                                                                                    |
| DV21 | **The screen-reader line announces the page only when it changes by a key, a button or the page-number box.** Scrolling updates the visible counter silently.                                                                                                                                                         | Announcing every page while someone scrolls is noise.                                                                                                                                                                                                                     |
| DV22 | **No allowance warning in the viewer.** When the school's monthly download limit is reached, the viewer shows the download gate's own refusal (`BlobBudgetError`), as Download does.                                                                                                                                  | `readBudgetWarning()` warns about large-file storage filling up, not downloads, and no download warning exists. A new one would cost an extra read per large view.                                                                                                        |
| DV23 | **V1 is split:** V1a is the viewer core with View on Lesson Notes and Lesson Plans, working online; V1b adds the service worker's code cache, its clearing at sign-out and the build's list of viewer files (DV12, DV14, DV16).                                                                                       | Smaller reviews; V1b touches `sw.ts`, `sessionPurge.ts` and the build alone.                                                                                                                                                                                              |
| DV24 | **One status line at the top and a Review history at the end.**                                                                                                                                                                                                                                                       | The header had grown to four status lines.                                                                                                                                                                                                                                |
| DV25 | **No tour step for Lesson Notes,** which has no page tour. Steps go on Lesson Plans (V1a), the assignment and group assignment pages (V2) and rubrics (V3). A Lesson Notes page tour goes to BACKLOG.md when V1a ships.                                                                                               | `useTourSteps.ts` has no Lesson Notes tour to add a step to; building one is its own piece of work.                                                                                                                                                                       |
| DV26 | **Links inside a viewed file get a source of their own in the "You're leaving" dialog,** with one note for every place: "This link is inside an uploaded file. We can't vouch for it."                                                                                                                                | The existing note, "A teacher added this link", is wrong for a student's or parent's submission.                                                                                                                                                                          |
| DV27 | **The code cache is also deleted when the app starts with nobody signed in** (the login page), besides the delete at sign-out (DV16).                                                                                                                                                                                 | `purgeSession()` is synchronous and the reload to the login page follows at once, so the asynchronous `caches.delete()` may not finish.                                                                                                                                   |
| DV28 | **A failed delete of the code cache:** where the browser has no Cache Storage it is skipped, with a comment; any other failure goes to `reportError` with `quiet: true`.                                                                                                                                              | The cache holds only the app's public code, so a leftover copy exposes no one's data, but a real bug should still show in the console.                                                                                                                                    |
| DV29 | **At narrow widths and at 400% browser zoom the toolbar wraps to two rows:** the page box on one, the zoom controls on the next, every control visible with its 44px target. The header bar wraps the same way; only a zoomed page or photo scrolls both ways.                                                        | DESIGN_PRINCIPLES.md requires a 320px view and 400% zoom with no loss of function (WCAG 1.4.10, 1.4.4); a zoomed page is the two-way-scroll exception the criterion allows.                                                                                               |
| DV30 | **+ or = zooms in, − or - zooms out, 0 fits.** A press with Ctrl or Cmd is always left to the browser.                                                                                                                                                                                                                | + often needs Shift with =, and Ctrl or Cmd with + is the browser's own zoom, which must keep working.                                                                                                                                                                    |
| DV31 | **The viewer takes over pinch (`touch-action`) only inside the pages area and the photo.** Elsewhere the browser's pinch-zoom keeps working, and the viewport meta tag never blocks zoom.                                                                                                                             | WCAG 1.4.4: a person must always be able to zoom the page itself.                                                                                                                                                                                                         |
| DV32 | **The offline check sits in the shared `loadRecordFile()`,** so View and Download both fail at once offline with no copy (`FileOfflineError`), and Download all stops its run on it.                                                                                                                                  | One loader per file path (section 5.2): the same offline answer everywhere, with no check of its own in the viewer.                                                                                                                                                       |
| DV33 | **On a plan's page a PDF's or photo's name opens the viewer,** then its size, then its own Download button (full width on a phone, hidden when printed). Any other file's name is plain text beside Download.                                                                                                         | The name was already the link a person presses; Download becomes a button of its own so both stay reachable.                                                                                                                                                              |
| DV34 | **A lesson note's file row reads [View] [Download] name (size).** On a phone the two buttons sit side by side, half the width each, 44px tall; View has an eye icon. A file the viewer can't show keeps Download alone.                                                                                               | Both actions at the same size and place on every row (section 4), within thumb reach.                                                                                                                                                                                     |
| DV35 | **The visible words stay "View" and "Download".** A hidden ": {file name}" follows them inside each button, and the `title` matches; a plan's name button adds a hidden ", view". View controls carry `aria-haspopup="dialog"`, and the rows they touch use slate colours.                                            | Short visible words fit a phone; a screen reader still hears which file each button acts on (WCAG 2.4.6, 2.5.3).                                                                                                                                                          |
| DV36 | **The Lesson Plans tour's "On a plan's page" step and the read-only "Reading plans" step each gain a line on viewing;** no new step.                                                                                                                                                                                  | The tour already explains the plan page; a new step for one line would lengthen it.                                                                                                                                                                                       |
| DV37 | **From 768px wide the toolbar is its own bar, under the header bar,** on one line; it no longer joins the header bar. On a phone it stays at the bottom.                                                                                                                                                              | The header bar holds the name, Previous and Next, Download, "?" and Close; adding the page and zoom controls would crowd it or wrap it on a tablet.                                                                                                                       |
| DV38 | **On a phone the header has a second row** in the same dark colour: Previous, "File 2 of 5", Next, Download and "?", under the file name and Close. The page and zoom controls stay at the bottom.                                                                                                                    | The file name keeps the whole first row, and every control keeps its 44px target at 320px.                                                                                                                                                                                |

**Defaults chosen while writing the spec** (the same list as section 22):

- Download inside the viewer appears for exactly the people who can download today.
- Zoom steps from 50% to 300%, a pixel ratio capped at 2, and at most 16 million pixels per canvas.
- The Word and PowerPoint readers stop at 300 slides and 20 MB of unpacked XML.
- A swipe moves between files only at fit width, on touch screens.
- PDFs are drawn with pdf.js on a canvas, never in an iframe.
- The file type comes from the first bytes. Only a ZIP needs more: `sniffDocumentType()` tells Word from PowerPoint by the declared type and the name, and the reader then has to open it.
- **Default A (confirmed by the owner, 2026-12-30):** View shows only for a file whose recorded type the current build can show (PDF and photos from V1a, Word and PowerPoint from V4). The bytes still decide the view once it is open.
- **Default B (confirmed by the owner, 2026-12-30):** drawn pages are limited to about 10 and to 64 million pixels in all, whichever comes first (section 6.2).

## 3. Who does what

| Role                                                            | Can view                                                                                                                                                                                                                                            |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regular teacher, senior teacher, institution_admin, super_admin | Everything they can download today: note files, plan files (not super_admin, who doesn't open the Lesson Plans page), assignment attachments, students' and groups' submissions, rubric files.                                                      |
| Student                                                         | Note files of their classes, assignment attachments, rubric files on their assignments (`canDownloadRubric`), their own submission or their group's. Download in the viewer as today. Students never read a plan (LESSON_PLANS_FEATURE_SPEC.md L1). |
| Parent                                                          | What they can download today: their children's submissions, and the note files, assignment attachments and rubric files of their children's classes. Parents never read a plan.                                                                     |
| Spectator                                                       | Note files, plan files and assignment attachments, where they can download today (DV9). No View on submissions or rubric files.                                                                                                                     |

The viewer adds no access of its own: it shows only what the rules already let a person read. A refused read shows the same message Download shows.

## 4. Where it appears

| Place                 | Component                                                      | Loader the viewer uses                                                                                                                                                                                                                                     | Notes                                                                                                                                                                                                                                                                                                               |
| --------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lesson Notes          | `components/forms/LessonNoteViewModal.tsx`                     | `loadNoteFile()` (`lessonNoteAttachment.ts`)                                                                                                                                                                                                               | The viewer opens on top of the note's dialog.                                                                                                                                                                                                                                                                       |
| Lesson Plans          | `scenes/(dashboard)/lesson-plans/PlanFilesList.tsx`            | `loadPlanFile()` (`lessonPlanFileDownload.ts`)                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                                                                     |
| Assignment attachment | `components/AssignmentAttachment.tsx`                          | a small file: its data URL, already in the loaded assignment, through `dataUrlToBlob()`, so it costs nothing and needs no copy; a large file: the encrypted device copy first (DV11), keyed by its blob key (new on every upload), then `getBlobDataUrl()` | One file, so no Previous and Next.                                                                                                                                                                                                                                                                                  |
| Submissions           | `scenes/(dashboard)/list/assignments/[id]/SubmissionFiles.tsx` | `loadSubmissionFile()`                                                                                                                                                                                                                                     | Only while the files exist: after the removal date (S9) there is no View, as there is no Download.                                                                                                                                                                                                                  |
| Rubric files          | `components/rubric/RubricDownloadMenu.tsx`                     | the encrypted device copy first (DV11), keyed by the rubric id and the file's `uploadedAt`, then `fetchRubricFile()`                                                                                                                                       | Views the original uploaded file. The body always sits at `file/current`, so the key includes `uploadedAt`: a replaced file never shows its old copy. One file, so no Previous and Next. The rubric grid itself already shows on screen. Spreadsheet and Markdown files keep Download only (default A, section 22). |

A **View** button sits before each Download button, with the same size and style, for a file whose recorded type the current build can show (default A). Until V4 ships, Word and PowerPoint files keep Download only. If the bytes turn out to be something the viewer can't show, it explains and offers Download (section 10).

## 5. How it works

### 5.1 Parts

- `src/components/documentViewer/`:
  - `DocumentViewerHost.tsx`: loads the dialog with `React.lazy`, so none of the viewer is in any page's first load; until the dialog's code arrives it shows the same full-screen frame with the file's name and the skeleton, so View answers at once (section 5.3, step 1). It also catches a dialog that fails to load or to draw (`ViewerBoundary`), showing the offline or failure message in a plain dialog. A failed load is kept by `React.lazy`, so the boundary makes a fresh one and the next View fetches the code again (DV15).
  - `useDocumentViewer.ts`: what each place in section 4 uses: `show(files, index)`, and the element to render.
  - `DocumentViewerDialog.tsx`: the dialog, its header bar (and on a phone its second row, DV38), Previous and Next, Download, the "?" list and the screen-reader line.
  - `useViewerFile.ts`: `readForViewer()`, which calls the place's `load()`, stops waiting after 30 seconds and picks the view from the first bytes (section 5.3).
  - `PdfView.tsx`, `PdfPage.tsx` and `usePdfPages.ts`: the pages, drawn as they come near the screen; opening the file, reading each page's size, tracking the page in view and keeping the drawn-page budget (section 6.2).
  - `useInnerBox.ts`: the room a page or photo fits into, less the area's padding as the browser reads it (section 6.3).
  - `ViewerLoading.tsx`: the page-shaped skeleton, shared by the loading frame and the dialog (section 12.2).
  - `PhotoView.tsx`: one photo, with zoom.
  - `TextView.tsx`: the Word and PowerPoint text view (V4).
  - `ViewerToolbar.tsx`: the page box, zoom and the roving Tab stop (DV17); `zoomControls.tsx` and `useTouchZoom.ts`, the zoom steps, pinch and double-tap that both views share.
  - `ShortcutsDialog.tsx`: the "?" list of keys and gestures.
  - `documentViewer.css`: pdf.js's text-layer rules (adapted from its `pdf_viewer.css`, Apache-2.0), the skeleton, motion, and the high-contrast and forced-colours rules.
- `src/lib/documentViewer/`:
  - `viewerLogic.ts`, pure: which view a type gets, the zoom steps and limits, the page maths, the 500-page cap, the keys, the words, and `viewerFilesFrom()`, which builds a place's list (default A).
  - `touchZoom.ts`, pure: the pinch factor and double-tap from finger positions.
  - `viewerFailure.ts`: turns an error into the message and its buttons (section 10).
  - `pdfDocument.ts`: opens a PDF with the settings in section 6.1, draws a page and its text layer, reads its links, and closes it again. It loads pdf.js through the shared `loadPdfLib()` in `lib/pdfLib.ts`, which the exam import, the snapshot tool, the rubric reader and the viewer all use.
  - `pptxText.ts`: the PowerPoint reader (V4), built on `docxText.ts`'s XML scanner.
  - `viewerFileCache.ts` (V2 for the attachment, V3 for rubric files): the encrypted device copies of assignment attachments and rubric files (DV11). It shares the encryption and the store code with `submissionUpload/submissionFileCache.ts` rather than copying it (the knowledge lives in one place, ENGINEERING_PRINCIPLES.md), and by DV20 it is the same store: the account's own key, one-way entry ids, one 50 MB pool with submission copies, 14 days at most, least recently used dropped first, and a memory fallback where IndexedDB or the key can't be used. It only adds attachment and rubric entries, which have no removal date, so the 14-day limit is the one that applies.

### 5.2 One contract

Each place hands the viewer a list of files and the index to start at. The list holds only the files the current build can show (default A), so Previous and Next never land on one it would turn away:

```ts
type ViewerFile = {
  id: string;
  name: string;
  size: number;
  /** The type recorded at upload, which `sniffDocumentType()` needs to tell Word from PowerPoint. */
  type: string;
  /**
   * Reads the file through the place's existing loader (copy in memory or on the device first).
   * Rejects at once with FileOfflineError when the browser is offline and there is no copy.
   */
  load: () => Promise<Blob>;
  /**
   * Saves it as today's Download does, so the downloaded record is kept (DV5). Given only to
   * people who may download it (the same test as today's Download button); absent, no Download shows.
   */
  download?: () => Promise<void>;
};
```

The viewer knows nothing about Firestore, the Realtime Database or the device copies: each place passes its own loader, so the costs, limits and messages stay where they are today. Only the loader knows whether it holds a copy, so it is the loader that fails fast offline: a shared helper checks `navigator.onLine` after the copy lookup and throws `FileOfflineError`, which the viewer maps to the offline line (DV13, DV15). This keeps one place in charge of each file path (ENGINEERING_PRINCIPLES.md section 4).

### 5.3 Opening a file

1. The person presses View. The dialog opens at once with a skeleton (section 12.2), and focus starts on its heading, the file name (section 12.3).
2. The viewer calls `load()`. A copy in memory or on the device answers with no reads. Otherwise:
   - if the browser reports it is offline (`navigator.onLine` is false), `load()` rejects at once with `FileOfflineError` and the offline message shows (DV13);
   - online, the place's loader reads the file as Download would; a read that takes over 30 seconds stops with "This is taking too long." and Try again. The viewer stops waiting, but the read can't be called back: a large file's download is already counted, and a read that finishes late still fills the device copy, so Try again usually finds it there.
3. It reads the first 16 bytes and calls `sniffDocumentType()` with the stored type and name. A PDF or photo is known from the bytes alone; a ZIP is told apart as Word or PowerPoint by the stored type and name, and the reader then has to open it (section 8.2). The result picks the view: PDF, photo, Word or PowerPoint text (V4), or "can't be shown here".
4. The view draws the file.
5. Previous and Next load the neighbouring file the same way. Nothing is read in advance: a file is read only when it is opened.
6. On close, the viewer cancels any drawing, calls the loading task's `destroy()`, clears the canvases, revokes object URLs, drops the files kept in memory, and returns focus to the View button. One pdf.js worker serves every file while the tab stays open, so moving between files or opening the viewer again doesn't start a new one.

## 6. The PDF view

### 6.1 Engine and settings

- pdf.js through the shared `loadPdfLib()`, legacy build, which runs on older machines (`pdfLib.ts`). pdf.js publishes no Safari floor, so V1a checks the viewer by hand on Safari 16.4, the oldest the app supports (DESIGN_PRINCIPLES.md). The worker comes from the app, never a CDN.
- `getDocument()` settings (default):
  - `enableXfa: false`. The viewer never loads pdf.js's scripting layer (`pdf.scripting`), so a PDF's own JavaScript never runs.
  - No eval setting is needed: pdf.js before 4.2.67 could run code from a crafted font (CVE-2024-4367), and the font code that did it is gone from pdf.js 6, along with its `isEvalSupported` option. Keep `pdfjs-dist` pinned, and update it through the dependency-security workflow.
  - `standardFontDataUrl` and `cMapUrl` point to pdf.js's font and character-map files, copied into the build and served from the app. Without them, a PDF that doesn't embed its fonts shows blank or wrong text.
  - `wasmUrl` points to pdf.js's image decoders served from the app. The CSP already allows `'wasm-unsafe-eval'`.
  - `iccUrl` points to pdf.js's colour profile, served from the app.
  - The fonts, character maps, colour profile and decoders sit under `/assets/pdfjs-{version}/`, named for the pdf.js version, so a pdf.js update never mixes old and new files, and the service worker's code cache (V1b) can tell them apart (DV12). Under `/assets/`, a missing file is a 404, never the app's own page.
- **The build's pdf.js files** (`scripts/pdfjsAssets.mjs`, a Vite plugin): only an allow-list is copied, the `standard_fonts`, `cmaps` and `iccs` folders and three decoders (`jbig2.wasm`, `openjpeg.wasm`, `qcms_bg.wasm`), with their `LICENSE` files. QuickJS (`quickjs-eval.*`), the engine that runs a PDF's scripts, is refused, and a missing decoder stops the build. The dev server serves the same paths. They weigh about 2.7 MB in all, and each is fetched only when a PDF needs it. `vercel.json` caches them for a year (`immutable`), since a new pdf.js gets a new folder.
- **Why a canvas, not an iframe:** Chrome and Firefox on Android don't show a PDF inside a page (they offer a download instead), and iOS Safari shows only the first page. A comment in `PdfView.tsx` says so.

### 6.2 Pages

- The pages stack in one scrolling column. The viewer reads each page's size first (`getViewport`, no drawing), so every page's box is sized before it is drawn and nothing jumps.
- A page is drawn when it comes within one screen of view (`IntersectionObserver`), and its drawing is cancelled if it scrolls away first.
- Each drawn page gets pdf.js's **text layer** on top, so text can be selected, copied and read by a screen reader.
- **Annotations:** links are kept and nothing else is. A web link goes through the app's "You're leaving" dialog (`LeavingDialog`, which `OutsideLink` opens elsewhere), with the source for links inside a viewed file (DV26). A link to another page of the same PDF scrolls there. A `javascript:` or `file:` link is dropped. Form fields are shown as drawn, not editable.
- **Time limit (DV18):** opening the document, or drawing one page, that runs past 20 seconds is cancelled. The viewer shows "This file couldn't be opened." with Download, and terminates and replaces the pdf.js worker, so the next file starts clean.
- **Cap (DV6):** above 500 pages, only the first 500 boxes exist, and the note in DV6 shows above the first page.
- **Memory:** at most about 10 drawn pages and 64 million pixels in all are kept, whichever comes first (default B); pages far from view are cleared back to their skeleton. A cleared canvas is set to 0 × 0, since Safari frees a canvas's memory only then.

### 6.3 Zoom and size

- **Fit width** (the default on phones and tablets), **fit page** (the default on wide screens), and zoom in and out in steps (50%, 75%, 100%, 125%, 150%, 200%, 300%).
- A fit takes the room inside the pages area less its padding, read from the browser rather than assumed: the padding is in rem and grows with the browser's text size, so a fixed guess would make the page too wide, scroll it sideways and turn ← and → into panning. The photo's fit does the same.
- Canvas size: the drawing uses the device's pixel ratio, capped at 2, and no canvas grows past 16 million pixels. iOS Safari refuses a canvas over about 16.7 million pixels and limits the memory of all canvases together, so the total in section 6.2 matters as much as the per-page cap. Past the cap the page is drawn at the largest allowed size and scaled with CSS.
- Pinch zoom on touch screens scales the page smoothly, then redraws it sharp when the fingers lift.
- A page zoomed wider than the screen pans sideways with a drag or with ← and →; at fit width, ← and → turn the page (section 9.3).

### 6.4 Files the PDF view can't open

| Case                                           | What the person sees                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Password-protected                             | "This PDF is password-protected and can't be shown here." + Download                              |
| Damaged or not really a PDF                    | "This file couldn't be opened. It may be damaged." + Download                                     |
| No pages                                       | "This PDF has no pages." + Download                                                               |
| Opening or a page takes over 20 seconds (DV18) | "This file couldn't be opened." + Download; the pdf.js worker is replaced                         |
| No text on a page (a scan)                     | The page is shown. The screen-reader line says "This page is a picture and has no readable text." |

## 7. The photo view

- The photo is shown from an object URL in an `<img>`, fitted to the screen, with the file name as its alternative text. Students' photos of their work have no better description available.
- Zoom: + and − buttons, double-tap or double-click to switch between fit and 100%, and pinch on touch screens. A zoomed photo pans with a drag or the arrow keys.
- HEIC photos can't be uploaded (`documentUpload.ts`), so the viewer never meets one. A photo whose bytes don't match a known type gets the "can't be shown" message.

## 8. The Word and PowerPoint text view (V4)

Built last (DV7). It shows the words of the file, not its layout.

### 8.1 What it shows

- **Word (.docx):** `readDocxLines()` from `docxText.ts`, as the exam import uses it:
  - one paragraph per line, with Word's list numbers written in, as the person sees them in Word;
  - the file's pictures, shown where they sit, if they are JPEG, PNG or WebP and under the reader's size limit;
  - a note for what was skipped, from the reader's own count, for example "2 tables and 1 text box aren't shown. Download the file to see them."
- **PowerPoint (.pptx):** a new `pptxText.ts` reads each `ppt/slides/slideN.xml` in slide order with the same hand-written XML scanner, no DOM:
  - one section per slide, headed "Slide 3 of 12";
  - the slide's text runs in reading order;
  - the speaker notes, if any, under "Notes";
  - a count of pictures and charts that aren't shown.
- A banner at the top of both: "This is the text of the file, without its layout. Download it to see it as it was made."

### 8.2 Limits and safety

- The text is rendered as **React text**: no HTML from the file ever reaches the page, so the file can't inject markup or scripts. No `dangerouslySetInnerHTML`.
- The reader stops at `MAX_INFLATED_BYTES` (20 MB of unpacked XML) and at 300 slides. Past either, it shows the "couldn't be opened" message with Download. This guards against zip bombs.
- External links in the file are shown as plain text, never as links.
- A file the reader can't parse gets the same "couldn't be opened" message.

## 9. Controls and keyboard

### 9.1 The header bar

On a phone the file name and Close keep the first row, and the other controls sit on a second row in the same dark colour (DV38).

- The file name (the dialog's heading), and "File 2 of 5" when there is more than one.
- **Previous** and **Next** (when there is more than one file).
- **Download**, when the place gives `download` (only to people who may download the file). It calls the place's own `download`, so the downloaded record and any counter work exactly as today.
- **Keyboard shortcuts** (the "?" button), opening a short list.
- **Close** (the X).

### 9.2 The toolbar (PDF and photo)

- PDF: "Page 3 of 12" (which also takes a page number to jump to), fit width, fit page, zoom out, the zoom level, zoom in.
- Photo: fit, 100%, zoom out, zoom in.
- Where the controls don't fit on one line (a phone, or 400% browser zoom), the toolbar wraps to two rows: the page box on one, the zoom controls on the next. Every control stays visible, with its 44px target (DV29).

### 9.3 Keys

| Key                 | Does                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Escape              | Closes the viewer (or the shortcut list, if open)                                           |
| ← / → (pages area)  | Previous or next page at fit width (PDF); pans a page or photo zoomed wider than the screen |
| Page Up / Page Down | Previous or next page                                                                       |
| Home / End          | First or last page                                                                          |
| + or =, − or -      | Zoom in or out (DV30)                                                                       |
| 0                   | Fit width (PDF), fit (photo)                                                                |
| ?                   | Shows the shortcut list                                                                     |

The page keys work while focus is on the pages area: the scrolling column of pages, which is focusable (`tabIndex={0}`) and labelled "Pages of {file name}" (DV17). Inside the toolbar, ← and → move between its buttons instead (one Tab stop, a roving tabindex, as `LetterFilter.tsx` does), and Home and End go to its first and last button. Escape always closes, as a native `<dialog>` does, even from the page-number box. ? works anywhere in the dialog except while typing in the page-number box. Inside the text layer, the browser's own text selection keys still work.

- **No key moves between files (DV10).** Previous and Next are buttons in the header bar, reached with Tab. Alt+← and Alt+→ stay the browser's Back and Forward.
- - (or =), − (or -), 0 and ? are single-character shortcuts. With Ctrl or Cmd held they do nothing in the viewer, so the browser's own zoom always works (DV30). +, − and 0 act only while focus is on the pages area, and ? only while focus is in the viewer; none acts while typing in the page-number box. Shortcuts active only while their part has focus are what WCAG 2.2 success criterion 2.1.4 (Character Key Shortcuts) allows.

### 9.4 Touch

- Swipe left or right between files only when the page or photo is at fit width, since a zoomed page needs the swipe to pan. The swipe is limited to `(pointer: coarse)` screens.
- The viewer is a full-screen dialog, not a phone sheet, so `DialogShell`'s sheet handle and its swipe to close don't apply (`sheetOnPhone` unset). A swipe never closes the viewer.
- Pinch to zoom inside the pages area or the photo, double-tap to switch between fit and 100%. Only those areas take over pinch (`touch-action`); the header, the toolbar and the rest of the app keep the browser's own pinch-zoom, and the viewport meta tag never blocks zoom (DV31, WCAG 1.4.4).
- Every button is at least 44px on touch.
- Every gesture has a one-pointer or keyboard way (WCAG 2.2 success criteria 2.5.1 Pointer Gestures and 2.5.7 Dragging Movements): the zoom buttons for pinch, Previous and Next for the swipe, and the scroll bars or keys for dragging a zoomed page.

## 10. States and messages

| State                                                          | What shows                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Loading the file                                               | Skeleton pages (or a photo-shaped box), and "Loading {file name}…" read by screen readers   |
| Large file loading                                             | The same, plus "This is a large file and may take a moment." (today's wording)              |
| Drawing                                                        | Each page's skeleton until it is drawn, then the page fades in                              |
| Shown                                                          | The file; the screen-reader line says "{file name}, page 1 of 12"                           |
| Can't be shown here (any other type)                           | "This kind of file can't be shown here." + Download, if allowed                             |
| Refused by the rules                                           | The place's own refused message, as Download shows it today                                 |
| Removed                                                        | "This file couldn't be opened. It may have been removed."                                   |
| Offline: no device copy, or a part of the viewer never fetched | "You're offline. Open this file again when you're back online.", shown at once (DV13, DV15) |
| Read takes over 30 seconds                                     | "This is taking too long." + Try again (DV13)                                               |
| Opening or drawing takes over 20 seconds                       | "This file couldn't be opened." + Download (DV18)                                           |
| Download limit reached (large files)                           | The download gate's own message (`BlobBudgetError`)                                         |
| Too many pages                                                 | The DV6 note above the first page                                                           |

PDF-only failures (password, damaged, no pages) are in section 6.4. Every message is plain text tied to the dialog (`role="alert"` for errors, `role="status"` for progress), never colour alone.

## 11. Firebase

### 11.1 Rules, collections and indexes

**None change.** The viewer reads through the same loaders as Download, so the same rules apply, and nothing is written for a view: no "viewed" record, no counter of its own. The spectator reads what the rules let them read today, and stays refused submission and rubric files (DV9).

The encrypted device copies (DV11) use the account's own key, `users/{uid}/deviceKeys/outbox` (`offline/sessionKey.ts`). The rules already let every signed-in person read and create their own key, whatever their role, so this needs no rule change either.

### 11.2 Free-tier budget (Spark)

| Quota                       | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore reads             | The same as Download for the first view: one `getDoc` per note or plan file, one per submission chunk, one for a rubric file. A small attachment costs nothing (it is already in the loaded assignment); a large one reads the Realtime Database, not Firestore (next row). A second view on the same device reads nothing (device copy, DV11). The first encrypted copy in a tab reads the account's key once; it is then kept in sessionStorage for that tab (`offline/sessionKey.ts`). |
| Realtime Database downloads | Large files (over 500 KB) count against the school's monthly download allowance, as Download does. A read the viewer gives up on after 30 seconds is still counted, since the counter is raised before the read; the late result still fills the device copy, so Try again usually costs nothing more.                                                                                                                                                                                    |
| Writes                      | None for a view. Large-file reads still raise the download counters, as today. A person with no device key yet writes it once, the first time a copy is kept.                                                                                                                                                                                                                                                                                                                             |
| Storage                     | None in Firebase. Device copies stay on the device: note and plan copies are wiped at sign-out; submission, attachment and rubric copies share one encrypted store (DV20): 50 MB per device, 14 days at most, least recently used dropped first, unreadable without the account's key.                                                                                                                                                                                                    |

**Risk:** viewing is easier than downloading, so people may open more files, and the monthly allowance will run down faster. The device copies soften this (a second view is free). There is no warning before the limit (DV22): `readBudgetWarning()` is about storage, not downloads. When the limit is reached, the viewer shows the download gate's own refusal (`BlobBudgetError`), as Download does.

### 11.3 Offline

- **The open tab only (DV14).** If the connection drops while the app is open, a file with a copy in memory or on the device still opens. After a reload with no connection the pages that hold files don't load, since their code isn't kept and Firestore keeps nothing on the device (ISSUES_AND_GAPS.md item 51), so there is no View to press. The spec promises nothing after a reload.
- **The viewer's code (DV12, DV14).** The existing service worker (`src/sw.ts`) keeps each part of the viewer in a Cache Storage cache of its own, the viewer's code cache (V1b), as it is first fetched: the viewer's chunks, pdf.js, its worker, and each font, character map and decoder a PDF asks for. Nothing is fetched in advance, so a part never needed before the drop is missing. The build names the viewer's files from Vite's manifest, as `precacheSelection.ts` does for the registers, so the worker knows which requests belong in that cache. The app's precached download is unchanged.
- **When the code cache is cleared.** At every sign-out, wherever `sessionPurge.ts` runs (DV16); when the app starts with nobody signed in, in case the sign-out delete was cut short by the reload (DV27); and when a new version takes over, so no file of an old version outlives it. A browser with no Cache Storage skips the delete; any other failure is logged quietly (DV28). The next use online fills it again, which costs about 2.5 MB for a PDF.
- **The files.** A file viewed or downloaded before has a device copy. With no copy, or with a part of the viewer missing, the offline line shows at once (DV13, DV15). The service worker never stores the files themselves.

## 12. UX and accessibility

### 12.1 Layout and scaling

- **Mobile first.** On a phone the dialog fills the screen (`100svh`), with the header bar at the top, the toolbar at the bottom within thumb reach, and the file between. On a phone the header has a second row for Previous, Next, Download and "?" (DV38). From 768px wide (`DialogShell`'s phone breakpoint) the toolbar is its own bar under the header bar (DV37).
- Sizes use `rem` and the `--dialog-unit` scaling curve, so everything grows with the screen, with no ceiling, up to large monitors and TVs. The viewer's own widths use `dvw`, never `vw` (ENGINEERING_PRINCIPLES.md); the shared `--dialog-unit` is still `vw`-based until BACKLOG.md's "Dialog and page sizes in dvw" lands. Text in the viewer's own controls follows the person's text size; PDF pages zoom instead (section 6.3).
- The PDF column is centred with a maximum reading width at fit page, so very wide screens stay readable.
- **Reflow and browser zoom.** At 320px and at 400% browser zoom nothing is lost: the toolbar and header bar wrap (DV29), and only a page or photo zoomed wider than the screen scrolls in both directions, the exception WCAG 1.4.10 allows for content that needs it.

### 12.2 States of each control

| Element     | Distinct states                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Buttons     | default, hover, active (pressed), focus-visible, disabled (`aria-disabled`, with the reason in `title`) |
| Zoom choice | selected (fit width, fit page or a level), plus the button states                                       |
| Pages       | skeleton, drawn, failed (with Try again)                                                                |
| Dialog      | loading (from the first press, while the viewer's own code arrives), shown, error, offline              |

The skeletons match the final page or photo size, so nothing moves when the content arrives (CLS ≤ 0.1).

### 12.3 Screen readers and keyboard

- The dialog is a native `<dialog>` (`DialogShell`), labelled with the file name. Focus starts on the heading, which carries `data-autofocus` and `tabIndex={-1}` (`DialogShell` focuses `[data-autofocus]` first), and returns to the View button on close.
- The pages area is focusable and labelled "Pages of {file name}"; the page keys act there (DV17).
- The toolbar is `role="toolbar"` with one Tab stop; ← and → move between its buttons (DV17). Every control has an accessible name, from visible text or `aria-label`, and a `title` that matches it (DESIGN_PRINCIPLES.md: `title` on every control, never the only name).
- A polite `aria-live` line announces the file, zoom changes, loading, and the page when it changes by a key, a button or the page-number box (DV21). Scrolling updates the visible counter silently. Errors use `role="alert"`.
- Each page is a `role="group"` labelled "Page 3 of 12", holding its canvas (`aria-hidden`) and its text layer.
- Tagged PDFs: pdf.js exposes headings and lists in its text layer where the file carries them, but screen-reader support is uneven, so an untagged or scanned PDF is announced as having no readable text.

### 12.4 Motion

- The dialog fades and scales in (about 150 ms), and each page fades in when drawn.
- Moving between files slides the content a short way (`transform` and `opacity` only).
- Under `prefers-reduced-motion: reduce`, every change is instant.

### 12.5 Colour and contrast

- WCAG 2.2 AA in light and dark mode, using the slate tokens: 4.5:1 for text, 3:1 for icons, borders and the focus ring (at least 2px).
- The page area is a neutral slate backdrop in both themes; PDF pages and photos are shown as drawn (a white page stays white in dark mode).
- `prefers-contrast: more` thickens the borders and the focus ring.
- Under `forced-colors: active` (Windows contrast themes) the controls use system colours and keep visible borders, as `inactivity-warning.css` does; PDF pages and photos stay as drawn.

### 12.6 Browsers and devices

- Chrome, Edge, Firefox, Samsung Internet (the latest two versions) and Safari 16.4 and later, on Blink, Gecko and WebKit.
- Phones from 320px to screens of 3840px; smart-TV browsers on a best-effort basis.
- `IntersectionObserver`, canvas, `<dialog>` and pointer events are available in these browsers. pdf.js's legacy build is expected to run in them, but pdf.js publishes no Safari floor, so V1a checks it by hand on Safari 16.4 (section 6.1).

## 13. Security and privacy

Built to OWASP ASVS 5.0 Level 2, as SECURITY_PRINCIPLES.md sets out. The Firebase rules stay the trust boundary: the viewer never widens what a person can read.

| Risk                                       | Answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A crafted PDF runs code in the app         | pdf.js parses in a worker, with no scripting layer or XFA, at a pinned version without the eval-based font code (section 6.1). The CSP in `vercel.json` is still report-only, so the viewer doesn't rely on it; V1a checks its reports for anything the viewer sets off (and V1b for the service worker's cache), so it is ready when the CSP is enforced.                                                                                                                                                                                    |
| A PDF link sends someone to a harmful site | Web links go through the "You're leaving" dialog; `javascript:` and `file:` links are dropped.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A Word or PowerPoint file injects markup   | Its text is rendered as React text; no HTML from a file reaches the page (section 8.2).                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A zip bomb or huge file freezes the device | Uploads are at most 5 MB; the Word and PowerPoint readers stop at 20 MB of unpacked XML and 300 slides; PDFs stop at 500 pages, 16 million pixels per canvas, and 20 seconds to open or to draw a page, after which the pdf.js worker is replaced (DV18).                                                                                                                                                                                                                                                                                     |
| A file pretends to be another type         | PDFs and photos are known from their first bytes (`sniffDocumentType()`), never the name. A ZIP is told apart as Word or PowerPoint by the stored type and name, and then must parse as that kind or it shows "couldn't be opened" (section 8.2).                                                                                                                                                                                                                                                                                             |
| The spectator reads files                  | The rules refuse them submission and rubric files, and the viewer shows nothing more than they can download today (DV9).                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Files linger on a shared device            | Note and plan copies are wiped at sign-out, as today, but are stored unencrypted until then, an existing gap listed in section 22. Submission, attachment and rubric copies are encrypted with the account's own key and kept in one shared store (50 MB, 14 days, DV20). The key lives only in the tab's sessionStorage and `purgeSession()` removes it (`forgetSessionKey()`), so after sign-out the copies are unreadable to anyone; their entry ids don't say whose work they are (DV11). Files kept in memory go when the viewer closes. |
| A device copy outlives a change of access  | A copy isn't re-checked against the rules: note and plan copies last until sign-out (`recordFileDownload.ts`), encrypted copies up to 14 days. But a copy is reached only through View, on a page whose record (note, plan, assignment, submission, rubric) the rules let the person read in this session: online, losing access removes the page and its View; offline, only the open tab counts (DV14).                                                                                                                                     |
| Leaks through logs                         | `reportError` is called with `quiet: true` (DV19): the error and the place go to the browser console only, never the file name or its contents (no PII in logs). The app has no remote error log.                                                                                                                                                                                                                                                                                                                                             |

### 13.1 OWASP ASVS 5.0

The chapters that bear on the viewer (requirement numbers are left to the pull requests, checked against the published standard):

| Chapter                                                           | What the viewer does                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V3 Web Frontend Security (3.2, unintended content interpretation) | Files are drawn by pdf.js on a canvas or shown as React text, never loaded as a page, an iframe or HTML.                                                                                                                                                                                                                                                                                 |
| V5 File Handling (5.2 upload and content, 5.4 download)           | Type from the bytes, size and page limits, decompression limits, Download through the place's own path.                                                                                                                                                                                                                                                                                  |
| V8 Authorization                                                  | The rules decide every read; the viewer adds no access.                                                                                                                                                                                                                                                                                                                                  |
| V14 Data Protection (14.3, client-side data)                      | Submission, attachment and rubric copies are encrypted with the account's key. They outlive sign-out, but the key doesn't, so 14.3.1 (clear authenticated data at session end) is met by making them unreadable. Note and plan copies are wiped at sign-out (their encryption is the gap in section 22). The code cache holds only the app's public code. Nothing is written for a view. |
| V16 Security Logging and Error Handling                           | Unexpected failures are logged to the console without the file name or contents (DV19); expected ones aren't logged.                                                                                                                                                                                                                                                                     |

## 14. Error handling

- Every `catch` in the viewer either shows a message from section 10, calls `reportError`, rethrows, or says in a comment why ignoring is safe (ENGINEERING_PRINCIPLES.md section 7). No silent swallow.
- Expected failures (refused, removed, offline, timed out, too slow under DV18, limit reached, password, damaged) show their message and aren't reported.
- Unexpected failures (a pdf.js crash, a draw that throws) show "This file couldn't be opened." and go to `reportError` with `quiet: true`, so the detail reaches the console and no toast repeats the dialog's message (DV19).
- A failed page shows its own Try again; the other pages stay.
- The dialog sits inside a `CardErrorBoundary`, so a thrown render closes to a message, never a blank screen.
- A cancelled drawing (the page scrolled away, the dialog closed) is not an error and is ignored, with a comment saying why.
- A failed delete of the code cache is skipped, with a comment, where the browser has no Cache Storage; any other failure goes to `reportError` with `quiet: true` (DV28).

## 15. Performance

- **Nothing loads until View is pressed:** the dialog is `React.lazy`, pdf.js and its worker are dynamic imports, and the Word and PowerPoint readers load only for those files. `pdfjs-dist` joins `LAZY_ONLY_PACKAGES` in `bundleBoundaries.test.ts`, so no page's first load can pick it up by accident.
- **Drawing:** only pages within a screen of view, cancelled when they leave; at most about 10 drawn pages and 64 million pixels kept; pixel ratio capped at 2.
- **Memory:** on close or file change, the loading task's `destroy()`, revoke object URLs, clear canvases to 0 × 0. One pdf.js worker is kept for the tab.
- **Responsiveness:** the first page or the photo should appear within about a second for a device copy, and opening the dialog must not block input (INP ≤ 200 ms). Lab checks first, as DESIGN_PRINCIPLES.md section 8 sets.

## 16. Existing code it touches

| File or area                                                                                                     | Change                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/examPdf.ts`                                                                                             | `loadPdfLib()` moved to a shared `src/lib/pdfLib.ts`; `examPdfSnapshot.ts` and `rubricPdf.ts` import it from there (V1a, done)                                                                                                                                      |
| `LessonNoteViewModal.tsx`, `PlanFilesList.tsx`                                                                   | A View button per note file and a viewing name per plan file (DV33–DV35), and the viewer with Previous and Next (V1a, done)                                                                                                                                         |
| `AssignmentAttachment.tsx`                                                                                       | A View button; the embedded file is saved through `saveBlob()` instead of a data-URL link                                                                                                                                                                           |
| `SubmissionFiles.tsx`                                                                                            | A View button per file while the files exist                                                                                                                                                                                                                        |
| `RubricDownloadMenu.tsx`                                                                                         | A View option for the original file                                                                                                                                                                                                                                 |
| `vite.config.ts` and the build                                                                                   | Copy pdf.js's standard fonts, character maps and wasm decoders into the build, served from the app (V1a); name the viewer's built files from Vite's manifest for the service worker, as `precacheSelection.ts` does (V1b)                                           |
| `lessonPlanTourSteps.ts`, `assignmentTourSteps.ts` (assignment and group assignment pages), `rubricTourSteps.ts` | One step each, in the pull request that adds its View; no Lesson Notes step (DV25, section 18)                                                                                                                                                                      |
| `src/components/DialogShell.tsx`                                                                                 | `focusTitle`, opt-in: a full-screen dialog's title takes the first focus (V1a, done)                                                                                                                                                                                |
| `src/lib/recordFiles/recordFileDownload.ts`                                                                      | `loadRecordFile()` throws `FileOfflineError` offline with no copy, for View and Download (DV32, V1a, done)                                                                                                                                                          |
| `vercel.json`                                                                                                    | A year's `immutable` cache for `/assets/pdfjs-*` (V1a, done)                                                                                                                                                                                                        |
| `src/lib/outsideLinks.ts`                                                                                        | A `LeavingSource` for links inside a viewed file, with its note (DV26, V1a)                                                                                                                                                                                         |
| `src/lib/__tests__/bundleBoundaries.test.ts`                                                                     | `pdfjs-dist` added to `LAZY_ONLY_PACKAGES`                                                                                                                                                                                                                          |
| `src/sw.ts`                                                                                                      | A cache-first route for the viewer's files into its own code cache (V1b), filled as each part is first fetched, and deleting that cache when a new version takes over (DV12, DV14)                                                                                  |
| `submissionUpload/submissionFileCache.ts`                                                                        | Opened to attachment and rubric entries through the thin `viewerFileCache.ts` (DV11, DV20): one store, one 50 MB pool, with no change to how submission copies behave                                                                                               |
| `sessionPurge.ts`                                                                                                | Deletes the viewer's code cache at every sign-out (DV16, V1b), and the app's start-up does the same when nobody is signed in (DV27), with the DV28 failure rule; its comment lists the attachment and rubric copies beside the submission copies as kept on purpose |
| **Unchanged**                                                                                                    | The Firebase rules and indexes, the loaders' costs and limits, Download and Download all, what the service worker precaches                                                                                                                                         |

## 17. Clean-up done along the way

| Item                                                                                                                                                               | Where                                                                                             | PR  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | --- |
| One shared pdf.js loader (done)                                                                                                                                    | `examPdf.ts` → `lib/pdfLib.ts`                                                                    | V1a |
| Four copies of the busy and error state around a file action become one `useFileAction` hook (the Rule of Three is met)                                            | `AssignmentAttachment.tsx`, `SubmissionFiles.tsx`, `PlanFilesList.tsx`, `LessonNoteViewModal.tsx` | V2  |
| `SubmissionFiles.tsx` swallows the cause of a failed download with a bare `catch`                                                                                  | `SubmissionFiles.tsx:43`                                                                          | V2  |
| `AssignmentAttachment.tsx` uses a data-URL link, gray classes instead of slate, and `text-gray-400` and `text-red-400` text, both too faint on white (under 4.5:1) | `AssignmentAttachment.tsx`                                                                        | V2  |

## 18. Tours and guide

- **No new tour.** One step is added to each existing page tour where View appears: Lesson Plans, the assignment page, the group assignment page and the rubrics page (`rubricTourSteps.ts`, for the roles that see View). Lesson Notes has no page tour, so it gets no step; building one goes to BACKLOG.md (DV25). Each step ships in the pull request that adds its View, so no tour points at a missing button or misses a new one.
- The viewer's own "?" list explains the keys and gestures.
- `USER_GUIDE.md` describes viewing once, as "Viewing a file" under the administrator's Lesson Notes (V1a), and each other place points to it; `WALKTHROUGH_TOUR_SPEC.md` lists the new steps.

## 19. Pull requests

Ask the owner for a version bump before each pull request.

| PR   | Contents                                                                                                                                                                                                                                                                                  | Suggested bump |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Docs | This spec                                                                                                                                                                                                                                                                                 | none           |
| V1a  | The viewer core (dialog, PDF and photo views, toolbar, keys, states), the shared pdf.js loader, the build's font and decoder files, the leaving-dialog source for links in files (DV26), and View on Lesson Notes and Lesson Plans with the Lesson Plans tour step, working online (DV23) | minor          |
| V1b  | After V1a: the service worker's code cache, its clearing at sign-out and at a signed-out start, and the build's list of viewer files (DV12, DV14, DV16, DV23, DV27, DV28)                                                                                                                 | minor          |
| V2   | View on the assignment attachment and submissions (group work included), the encrypted device copy for the attachment (DV11), the `useFileAction` clean-up, and the tour steps of the assignment and group assignment pages                                                               | minor          |
| V3   | View on rubric files with their encrypted device copy (DV11), the rubric tour's step and the user guide                                                                                                                                                                                   | minor          |
| V4   | The Word and PowerPoint text view (section 8)                                                                                                                                                                                                                                             | minor          |
| V5   | Only if the Android check (DV8) fails: the report PDFs move onto the viewer's PDF drawing                                                                                                                                                                                                 | patch          |

**Deploy notes:** no Firebase rules, indexes or scripts in any of them. Each is a normal Vercel deploy.

## 20. Tests

- **Unit:**
  - `viewerLogic.ts`: view per type, zoom steps and limits, page maths, the 500-page cap, error to message;
  - `useDocumentViewer`: open, Previous and Next at the ends, close;
  - each place's View button: shown when it should be, per role (the spectator sees it on notes, plans and the attachment, never on submissions or rubric files), hidden after removal and for a type the build can't show;
  - each place's `load()`: `FileOfflineError` at once when offline with no copy, the copy returned when there is one; the viewer's offline message, and the 30-second timeout with Try again;
  - the shared store: attachment and rubric entries share the 50 MB pool with submission copies and go after 14 days;
  - the screen-reader line announces the page on a key, a button or the page-number box, never while scrolling;
  - the encrypted copy: kept and read back for the same account, unreadable for another, dropped past its limits;
  - the service worker: viewer files cached as each part is first fetched, and the cache deleted when a new version takes over, at sign-out and when the app starts with nobody signed in (DV27);
  - a failed delete of the code cache: skipped without Cache Storage, sent to `reportError` with `quiet: true` otherwise (DV28);
  - a web link in a viewed file opens the leaving dialog with the DV26 note, for every place;
  - the 20-second limit: a stalled open or draw is cancelled, the message shows, and the worker is replaced;
  - the rubric copy: replace the file, then view, and the new file shows;
  - the list given to the viewer leaves out files the build can't show, so Previous and Next skip nothing on screen;
  - the toolbar's ← and → move between its buttons, and the page keys act only on the pages area;
  - = zooms in like +, and Ctrl or Cmd with +, − or 0 is left to the browser (DV30);
  - `pptxText.ts` and the text view (V4).
- **Property-based (fast-check):** zoom and page maths never leave their limits; the type sniffing never throws on random bytes; the PowerPoint reader never throws on random or truncated zips.
- **Fixtures:** damaged, truncated, password-protected and zero-page PDFs; a PDF with more than 500 pages; a PDF with a `javascript:` link; a PDF without embedded fonts; a photo whose name says one type and bytes another; a PDF whose pages together pass the pixel budget; a .pptx with notes, pictures and 301 slides; a zip bomb.
- **Mutation testing:** StrykerJS on `viewerLogic.ts` and `pptxText.ts` once the tool lands (BACKLOG.md, "Mutation and property-based testing").
- **e2e** (production quota, only with the owner's OK): one spec, which seeds its own QA note with two small PDFs through `lesson-notes-support.ts` and removes it afterwards: open a lesson note's PDF, page through, zoom, move to the next file, close, and check focus returns to View; an axe check on the open viewer in light and dark mode, as the other e2e specs run it.
- **By hand:** NVDA and VoiceOver; keyboard only; Android Chrome, iOS Safari, Firefox and Samsung Internet; light, dark and high contrast; reduced motion; a 320px phone, a tablet and a 3840px screen; 400% browser zoom at 1280px wide (DV29); pinch outside the pages area zooms the page itself (DV31); the Android check of the report PDFs (DV8).

## 21. Docs to update when the code ships

V1a updated the Lesson Notes, Lesson Plans, rubrics and tour specs, `scripts/README.md`, ISSUES_AND_GAPS.md (item 105), BACKLOG.md (the "Document Viewer" section, with the Lesson Notes page tour, DV25) the README (its feature line and pdf.js in the tech table) and `USER_GUIDE.md` (viewing on Lesson Notes and Lesson Plans, for every role that sees them). Its code comments say why a canvas and not an iframe, why the file type comes from its bytes and why a cancelled drawing is ignored. The rest follow the pull request that ships their part:

- `docs/miscellaneous-specs/ASSIGNMENTS_FEATURE_SPEC.md` and `SUBMISSION_FILES_SPEC.md` (V2), and `RUBRICS_UPLOAD_SPEC.md` (V3): a short "Viewing files" note linking here.
- `docs/guides/USER_GUIDE.md`: the assignment and rubric places, pointing to "Viewing a file" (V2, V3); and `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md` for the assignment, group assignment and rubric tour steps (V2, V3).
- `docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md`: the service worker's code cache (DV12, V1b) beside what it precaches.
- `docs/ISSUES_AND_GAPS.md`: the report-PDF result from the DV8 check, if it fails.
- Code comments (V4): why no HTML from a Word file reaches the page.

## 22. Open items

1. **Defaults chosen while writing the spec**, for the owner to confirm (the same list as section 2):
   - Download in the viewer for exactly the people who can download today;
   - PDFs drawn with pdf.js on a canvas, never in an iframe;
   - the type from the first bytes, with a ZIP told apart by its stored type and name;
   - zoom steps 50–300%, a pixel ratio capped at 2 and 16 million pixels per canvas;
   - 300 slides and 20 MB of unpacked XML for the Word and PowerPoint readers;
   - swipe between files only at fit width, on touch screens.

   Defaults A and B (section 2) were confirmed by the owner on 2026-12-30: View only for a type the current build can show, so Word and PowerPoint files show it from V4 and spreadsheet and Markdown rubric files keep Download only; and at most about 10 drawn pages and 64 million pixels kept in memory.

2. **For later (in BACKLOG.md, "Document Viewer", since V1a):** search inside a PDF, print, rotate, page thumbnails, viewing a submission beside the grade dialog on wide screens, spreadsheet and Markdown rubric files in the text view, and a Lesson Notes page tour with a View step (DV25).
3. **Existing gap, not in scope:** lesson-note and lesson-plan device copies are stored unencrypted in IndexedDB, unlike submission, attachment and rubric copies (ISSUES_AND_GAPS.md item 105).
4. **The DV8 check** on an Android phone, before V5 is planned.

## Review history

- **First draft, 2026-12-24 and 2026-12-30:** decisions DV1–DV8.
- **First review, 2026-12-30:** corrected what the spectator can read, which device copies are kept after sign-out, the offline claim and the report-only CSP. Decisions DV9–DV13 (View for the spectator where they download today, no shortcut keys between files, encrypted copies for attachments and rubric files, the service worker keeps the viewer's code, an immediate offline message); defaults A and B confirmed.
- **Second review, 2026-12-30:** offline narrowed to the open tab; how the type is found, the rubric file's copy key, the small attachment, the toolbar keys and how failures are reported. Decisions DV14–DV19.
- **Third review, 2026-12-31:** each place's loader reports "offline, no copy" itself; `canDownload` removed; reads per place, the stale-access row and the Safari wording corrected; gesture alternatives, forced colours and an axe check added. Decisions DV20–DV21.
- **Fourth review, 2026-12-31:** the storage warning mistaken for a download warning, rubric files for students and parents, "code cache" against device copies, browser support stated once. Decisions DV22–DV24.
- **Fifth review, 2026-12-31:** Lesson Notes has no tour, the leaving note for links in files, a backstop for the sign-out cache delete, a rubric's single file, focus at open, the key's lifetime and ASVS 14.3.1. Decisions DV25–DV28.
- **Sixth review, 2026-12-31:** 400% browser zoom and reflow, the zoom keys against the browser's, pinch limited to the pages area, the lazy-only package list named, faint grey text in the attachment and `--dialog-unit`'s units. Decisions DV29–DV31.
- **V1a plan and build, 2026-12-31:** the offline check in the shared loader, the note and plan rows, their wording and the tour (DV32–DV36); the toolbar as its own bar from 768px and the phone's second header row (DV37–DV38). The place's file now carries its recorded type (section 5.2). The later items of section 22 went to BACKLOG.md, and the unencrypted note and plan copies to ISSUES_AND_GAPS.md.
- **V1a review before the pull request, 2026-12-31:** a fit read the padding as 32px, though it is in rem and grows with the text size; the file buttons dropped below 44px on tablets; View showed nothing until the viewer's code arrived; the toolbar had no line between it and the pages. All four fixed in V1a; this section 21 brought up to date.
- **Second V1a review before the pull request, 2026-12-31:** a failed load of the viewer's code was kept by `React.lazy`, so View stayed broken until a reload (now fetched again on the next View, with an e2e test); the user guide gained viewing for Lesson Notes and Lesson Plans; the CSP reports (section 16) are checked on the pull request's Vercel preview, since the dev server doesn't send the header.

## Sources

- pdf.js code execution through fonts: [GitHub advisory GHSA-wgrm-67xf-hhpq (CVE-2024-4367)](https://github.com/advisories/GHSA-wgrm-67xf-hhpq), [Mozilla bug 1893645](https://bugzilla.mozilla.org/show_bug.cgi?id=1893645)
- PDFs inside pages on phone browsers: [Mozilla support: PDF blob in an iframe prompts for download](https://support.mozilla.org/yo/questions/1358248), [Oracle forum: PDF in an inline dialog on Android Chrome](https://community.oracle.com/mosc/discussion/4600834/show-pdf-on-inline-dialog-on-android-device-chrome)
- pdf.js and screen readers: [Mozilla bug 1894849 (tagged PDFs)](https://bugzilla.mozilla.org/show_bug.cgi?id=1894849)
- Alt+← in web pages: [Mozilla bug 1725233 (a page shouldn't take over Alt+Left)](https://bugzilla.mozilla.org/show_bug.cgi?id=1725233)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/), including [2.1.4 Character Key Shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html), [2.5.1 Pointer Gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html) and [2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)
- pdf.js supported browsers: [pdf.js FAQ](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions) and the [`pdfjs-dist` package notes on the legacy build](https://www.npmjs.com/package/pdfjs-dist)
- [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) and its [chapter list on GitHub](https://github.com/OWASP/ASVS)
