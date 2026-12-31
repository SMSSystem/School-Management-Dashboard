# Document Viewer: Spec

> **Status (2026-12-30): spec only, nothing built.** The owner made decisions DV1–DV8 (section 2) on 2026-12-24 and 2026-12-30. Choices made while writing the spec, not asked, are marked "default" and listed in section 22.
> **Reviewed 2026-12-30:** a check against the code corrected what the spectator can read, which device copies are kept after sign-out, the offline claim and the report-only CSP. The owner then made decisions DV9–DV13: View for the spectator where they download today, no shortcut keys between files, encrypted device copies for assignment attachments and rubric files, the viewer's code kept by the service worker, and an immediate offline message. The owner also confirmed defaults A and B (section 2).
> **Base:** written against app v2.144.0. It follows [`DESIGN_PRINCIPLES.md`](../DESIGN_PRINCIPLES.md), [`ENGINEERING_PRINCIPLES.md`](../ENGINEERING_PRINCIPLES.md) and [`SECURITY_PRINCIPLES.md`](../SECURITY_PRINCIPLES.md).
> **Scope of this document:** reading the files people have uploaded, inside the app, without downloading them. It covers the decisions, each role's view, where the View button appears, how files are drawn, the controls, states and messages, the Firebase cost, accessibility, security, the code it touches, the tours, the pull requests and the tests.

## 1. Context

Files uploaded to Lesson Notes, Lesson Plans, assignments, submissions and rubrics can only be **downloaded** today. To read one, a person saves it, finds it in their downloads and opens it in another app. On a phone that means leaving the app, and a parent or student may not have an app that opens the file at all.

The **Document Viewer** shows the file in the app instead. It doesn't replace Download: Download stays wherever it is today.

### 1.1 What the app does today

| Piece                               | File                                                                                                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| File types                          | `src/lib/documentUpload.ts`                                                                         | Uploads accept PDF, Word (.docx), PowerPoint (.pptx), JPEG, PNG and WebP. `sniffDocumentType()` decides the type from the first bytes, not the name. Rubrics also accept .xlsx, .csv and .md (`rubricFileKinds.ts`).                                                                                                                                                                                                                             |
| Lesson Notes and Lesson Plans files | `src/lib/recordFiles/recordFileDownload.ts`, `lessonNoteAttachment.ts`, `lessonPlanFileDownload.ts` | `fetchRecordFile()` reads one file on demand: one `getDoc` of its `attachment/{fileId}` document, plus a Realtime Database read for a file over 500 KB. `loadRecordFile()` first looks for a copy on the device (`noteFileStore.ts`, IndexedDB, 50 MB, wiped at sign-out).                                                                                                                                                                       |
| Assignment attachment               | `src/components/AssignmentAttachment.tsx`                                                           | A small file is embedded in the assignment and saved through an `<a href=dataUrl download>`. A large one is read with `getBlobDataUrl()` when Download is pressed.                                                                                                                                                                                                                                                                               |
| Submission files                    | `src/lib/submissionUpload/submissionDownload.ts`                                                    | `loadSubmissionFile()` reads a file's chunks (one `getDoc` per chunk), joins them, and keeps a device copy (`submissionFileCache.ts`). The copy is encrypted with the account's own key, kept for at most 14 days or until the school's removal date, in 50 MB shared by every account on the device, and deliberately not deleted at sign-out (`sessionPurge.ts`): without the key it can't be read. Group work uses the same path (`groupId`). |
| Rubric files                        | `src/lib/rubricFileStore.ts`, `components/rubric/RubricDownloadMenu.tsx`                            | `fetchRubricFile()` reads the original file; the menu also offers copies generated from the grid.                                                                                                                                                                                                                                                                                                                                                |
| Large files                         | `src/lib/blobStore.ts`                                                                              | `getBlobDataUrl()` reads a file from the Realtime Database. It raises the download counters first and refuses past the school's monthly limit (the download gate). It fails closed.                                                                                                                                                                                                                                                              |
| Saving                              | `src/lib/downloadFile.ts`                                                                           | `saveBlob()` hands a Blob to the browser as a download.                                                                                                                                                                                                                                                                                                                                                                                          |
| PDF engine                          | `src/lib/examPdf.ts` `loadPdfLib()`, `examPdfSnapshot.ts`                                           | pdf.js (`pdfjs-dist` 6.4.299, legacy build) is lazy-loaded with its worker from the app itself. The exam import reads text with it, and the exam builder's snapshot tool draws pages on a canvas.                                                                                                                                                                                                                                                |
| Word reader                         | `src/lib/docxText.ts`                                                                               | Reads a .docx's paragraphs, list numbers and pictures by scanning the XML by hand, without a DOM. Tables, text boxes and shapes are skipped and counted.                                                                                                                                                                                                                                                                                         |
| Report PDFs                         | `src/components/reports/PdfViewerModal.tsx`                                                         | The Report Card, Progress Report and Report Builder show PDFs made in the browser through `@react-pdf`'s `PDFViewer`, an iframe, in a full-screen `DialogShell`.                                                                                                                                                                                                                                                                                 |
| Staying signed in                   | `src/hooks/useKeepAliveWhileOpen.ts`                                                                | While a viewer is open the person counts as active, for up to 15 minutes.                                                                                                                                                                                                                                                                                                                                                                        |
| Spectator                           | `firestore.rules`, `database.rules.json`                                                            | The rules refuse submission files (SUBMISSION_FILES_SPEC.md S26) and rubric files (`!isSpectator()`) to the spectator. They let the spectator read lesson-note files, lesson-plan files and the assignment attachment (`canReadAdminData()` includes the spectator), and the Lesson Plans page and the note dialog show them Download.                                                                                                           |
| Service worker                      | `src/sw.ts`, `lib/serviceWorker/precacheSelection.ts`                                               | Keeps the app's core code and the two attendance registers on the device. Every other page's code, pdf.js included, is fetched on demand and works only online, unless it is still loaded in the open tab.                                                                                                                                                                                                                                       |
| Content Security Policy             | `vercel.json`                                                                                       | Sent as `Content-Security-Policy-Report-Only`: it reports breaches but blocks nothing yet (BACKLOG.md, "Make the Content-Security-Policy enforcing"). It already allows `'wasm-unsafe-eval'`, `blob:` images and `'self'` workers.                                                                                                                                                                                                               |

## 2. Decisions

Owner decisions, 2026-12-24 (DV1–DV4) and 2026-12-30 (DV5–DV8, and DV9–DV13 in the review).

| #    | Decision                                                                                                                                                                                                                     | Why                                                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DV1  | **PDFs and photos (JPEG, PNG, WebP) are shown in full.** Word and PowerPoint files get a **plain-text view** (section 8), built last, through the app's own readers. There is no new library and no third-party viewer.      | Office layout can't be drawn faithfully in a browser without a large library or a viewer that sends the file elsewhere, and these are minors' files.                                        |
| DV2  | **The spectator gets no viewer.** Files stay closed to them, and the rules don't change. _Revised by DV9: the rules close only submission and rubric files to the spectator._                                                | A viewer can't stop someone saving what is on screen, so "view but not download" would be a courtesy, not a protection.                                                                     |
| DV3  | **Files open in a full-screen dialog** (`DialogShell` `fullscreen`), with Previous and Next between the files of the same note, plan, submission or rubric. Escape returns to the page.                                      | The report PDFs already open this way, and it keeps the person where they were.                                                                                                             |
| DV4  | **The View button goes on** Lesson Notes, Lesson Plans, the assignment attachment, submissions (group work included) and rubric files.                                                                                       | These are every place that holds uploaded files.                                                                                                                                            |
| DV5  | **Viewing doesn't mark a file as downloaded.** Only Download does. Viewing reuses and fills the device copy, so a second view costs no reads.                                                                                | Download all must still offer a file the person has only looked at.                                                                                                                         |
| DV6  | **At most 500 pages.** For a longer PDF the viewer shows the first 500 and says "This file has {n} pages. The viewer shows the first 500. Download it to read the rest."                                                     | Protects older phones; pages are drawn only as they come into view, so ordinary files are unaffected.                                                                                       |
| DV7  | **The Word and PowerPoint text view is designed in full here and built as the last pull request.**                                                                                                                           | The design is settled now, while the build waits until the PDF and photo views are proven.                                                                                                  |
| DV8  | **Report PDFs:** first check the Report Card, Progress Report and Report Builder on an Android phone. If the iframe shows nothing, a later pull request moves them onto the viewer's PDF drawing (section 19, V5).           | `PDFViewer` is an iframe, which some phone browsers don't draw.                                                                                                                             |
| DV9  | **The spectator gets View exactly where they can download today:** lesson-note files, lesson-plan files and the assignment attachment. No View on submissions or rubric files, which the rules refuse them. No rules change. | The viewer adds no access of its own (section 3), and hiding View where Download already shows would protect nothing (the reasoning of DV2).                                                |
| DV10 | **No shortcut key moves between files.** The Previous and Next buttons do, and a swipe on touch screens.                                                                                                                     | Alt+← and Alt+→ are the browser's Back and Forward keys, and a page can't reliably take them over.                                                                                          |
| DV11 | **The assignment attachment and rubric files get an encrypted device copy**, as submissions have, and files opened in one viewer session stay in memory until it closes.                                                     | Without a copy every view reads Firestore again, and a large attachment uses the school's monthly download allowance again. These are minors' files, so the copy is never kept unencrypted. |
| DV12 | **The service worker keeps the viewer's code** (the viewer, pdf.js, its worker, fonts, character maps and decoders) the first time the viewer is used. A new version clears it, and the next use online fills it again.      | A file viewed before, with its device copy, then opens with no connection, even after a reload. People who never use the viewer download nothing extra.                                     |
| DV13 | **Offline with no device copy, the viewer says so at once.** Online, a read that takes over 30 seconds stops with Try again.                                                                                                 | A Firestore read made offline waits for the connection, which would leave a skeleton showing with no explanation.                                                                           |

**Defaults chosen while writing the spec** (section 22):

- Download inside the viewer appears for exactly the people who can download today.
- PDFs are drawn with pdf.js on a canvas, never in an iframe.
- The file type comes from the first bytes, never the name or the stored type.
- **Default A (confirmed by the owner, 2026-12-30):** View shows only for a file whose recorded type the current build can show (PDF and photos from V1, Word and PowerPoint from V4). The bytes still decide the view once it is open.
- **Default B (confirmed by the owner, 2026-12-30):** drawn pages are limited to about 10 and to 64 million pixels in all, whichever comes first (section 6.3).

## 3. Who does what

| Role                                                            | Can view                                                                                                                                                                                       |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regular teacher, senior teacher, institution_admin, super_admin | Everything they can download today: note files, plan files (not super_admin, who doesn't open the Lesson Plans page), assignment attachments, students' and groups' submissions, rubric files. |
| Student                                                         | Note files of their classes, assignment attachments, their own submission or their group's. Download in the viewer as today. Students never read a plan (LESSON_PLANS_FEATURE_SPEC.md L1).     |
| Parent                                                          | What they can download today: their children's submissions, and the note files and assignment attachments of their children's classes. Parents never read a plan.                              |
| Spectator                                                       | Note files, plan files and assignment attachments, where they can download today (DV9). No View on submissions or rubric files.                                                                |

The viewer adds no access of its own: it shows only what the rules already let a person read. A refused read shows the same message Download shows.

## 4. Where it appears

| Place                 | Component                                                      | Loader the viewer uses                                                                                                               | Notes                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lesson Notes          | `components/forms/LessonNoteViewModal.tsx`                     | `loadNoteFile()` (`lessonNoteAttachment.ts`)                                                                                         | The viewer opens on top of the note's dialog.                                                                                                                |
| Lesson Plans          | `scenes/(dashboard)/lesson-plans/PlanFilesList.tsx`            | `loadPlanFile()` (`lessonPlanFileDownload.ts`)                                                                                       |                                                                                                                                                              |
| Assignment attachment | `components/AssignmentAttachment.tsx`                          | the encrypted device copy first (DV11), then the embedded data URL through `dataUrlToBlob()`, or `getBlobDataUrl()` for a large file | One file, so no Previous and Next.                                                                                                                           |
| Submissions           | `scenes/(dashboard)/list/assignments/[id]/SubmissionFiles.tsx` | `loadSubmissionFile()`                                                                                                               | Only while the files exist: after the removal date (S9) there is no View, as there is no Download.                                                           |
| Rubric files          | `components/rubric/RubricDownloadMenu.tsx`                     | the encrypted device copy first (DV11), then `fetchRubricFile()`                                                                     | Views the original uploaded file. The rubric grid itself already shows on screen. Spreadsheet and Markdown files keep Download only (default A, section 22). |

A **View** button sits before each Download button, with the same size and style, for a file whose recorded type the current build can show (default A). Until V4 ships, Word and PowerPoint files keep Download only. If the bytes turn out to be something the viewer can't show, it explains and offers Download (section 10).

## 5. How it works

### 5.1 Parts

- `src/components/documentViewer/`:
  - `DocumentViewerDialog.tsx`: the dialog, its header bar and Previous and Next. Loaded with `React.lazy`, so none of the viewer is in any page's first load.
  - `PdfView.tsx`: the pages, drawn as they come into view.
  - `PhotoView.tsx`: one photo, with zoom.
  - `TextView.tsx`: the Word and PowerPoint text view (V4).
  - `ViewerToolbar.tsx`: page counter, zoom and the help button.
  - `useDocumentViewer.ts`: which file is open and which is current; used by every place in section 4.
- `src/lib/documentViewer/`:
  - `viewerLogic.ts`, pure: which view a type gets, the zoom steps and limits, the page maths, the 500-page cap, and turning an error into a message.
  - `pdfDocument.ts`: opens a PDF with the settings in section 6.1 and closes it again. It loads pdf.js through `loadPdfLib()`, which moves from `examPdf.ts` to a shared `lib/pdfLib.ts` so the exam import, the snapshot tool, the rubric reader and the viewer use one loader.
  - `pptxText.ts`: the PowerPoint reader (V4), built on `docxText.ts`'s XML scanner.
  - `viewerFileCache.ts`: the encrypted device copies of assignment attachments and rubric files (DV11). It shares the encryption and the store code with `submissionUpload/submissionFileCache.ts` rather than copying it (the knowledge lives in one place, ENGINEERING_PRINCIPLES.md), with the same rules: the account's own key, one-way entry ids, a size cap, least recently used dropped first, and a memory fallback where IndexedDB or the key can't be used.

### 5.2 One contract

Each place hands the viewer a list of files and the index to start at:

```ts
type ViewerFile = {
  id: string;
  name: string;
  size: number;
  /** Reads the file through the place's existing loader (device copy first). */
  load: () => Promise<Blob>;
  /** Whether this person may download it (the same test as today's Download button). */
  canDownload: boolean;
  /** Saves it as today's Download does, so the downloaded record is kept (DV5). */
  download?: () => Promise<void>;
};
```

The viewer knows nothing about Firestore, the Realtime Database or the device copies: each place passes its own loader, so the costs, limits and messages stay where they are today. This keeps one place in charge of each file path (ENGINEERING_PRINCIPLES.md section 4).

### 5.3 Opening a file

1. The person presses View. The dialog opens at once with a skeleton (section 12.2).
2. The viewer calls `load()`. A copy in memory or on the device answers with no reads. Otherwise:
   - if the browser reports it is offline (`navigator.onLine` is false), the offline message shows at once (DV13);
   - online, the place's loader reads the file as Download would; a read that takes over 30 seconds stops with "This is taking too long." and Try again.
3. It reads the first 16 bytes and calls `sniffDocumentType()`. The result picks the view: PDF, photo, Word or PowerPoint text (V4), or "can't be shown here".
4. The view draws the file. Focus moves to the dialog's heading, the file name.
5. Previous and Next load the neighbouring file the same way. Nothing is read in advance: a file is read only when it is opened.
6. On close, the viewer cancels any drawing, calls the loading task's `destroy()`, clears the canvases, revokes object URLs, drops the files kept in memory, and returns focus to the View button. One pdf.js worker serves every file while the tab stays open, so moving between files or opening the viewer again doesn't start a new one.

## 6. The PDF view

### 6.1 Engine and settings

- pdf.js through the shared `loadPdfLib()`, legacy build, so Safari 16.4 and later work. The worker comes from the app, never a CDN.
- `getDocument()` settings (default):
  - `enableXfa: false`. The viewer never loads pdf.js's scripting layer (`pdf.scripting`), so a PDF's own JavaScript never runs.
  - No eval setting is needed: pdf.js before 4.2.67 could run code from a crafted font (CVE-2024-4367), and the font code that did it is gone from pdf.js 6, along with its `isEvalSupported` option. Keep `pdfjs-dist` pinned, and update it through the dependency-security workflow.
  - `standardFontDataUrl` and `cMapUrl` point to pdf.js's font and character-map files, copied into the build and served from the app. Without them, a PDF that doesn't embed its fonts shows blank or wrong text.
  - `wasmUrl` points to pdf.js's image decoders served from the app. The CSP already allows `'wasm-unsafe-eval'`.
  - The fonts, character maps and decoders sit under a folder named for the pdf.js version, so a pdf.js update never mixes old and new files, and the service worker's viewer cache can tell them apart (DV12).
- **Why a canvas, not an iframe:** Chrome and Firefox on Android don't show a PDF inside a page (they offer a download instead), and iOS Safari shows only the first page. A comment in `PdfView.tsx` says so.

### 6.2 Pages

- The pages stack in one scrolling column. The viewer reads each page's size first (`getViewport`, no drawing), so every page's box is sized before it is drawn and nothing jumps.
- A page is drawn when it comes within one screen of view (`IntersectionObserver`), and its drawing is cancelled if it scrolls away first.
- Each drawn page gets pdf.js's **text layer** on top, so text can be selected, copied and read by a screen reader.
- **Annotations:** links are kept and nothing else is. A web link goes through the app's "You're leaving" dialog (`OutsideLink`). A link to another page of the same PDF scrolls there. A `javascript:` or `file:` link is dropped. Form fields are shown as drawn, not editable.
- **Cap (DV6):** above 500 pages, only the first 500 boxes exist, and the note in DV6 shows above the first page.
- **Memory:** at most about 10 drawn pages and 64 million pixels in all are kept, whichever comes first (default B); pages far from view are cleared back to their skeleton. A cleared canvas is set to 0 × 0, since Safari frees a canvas's memory only then.

### 6.3 Zoom and size

- **Fit width** (the default on phones and tablets), **fit page** (the default on wide screens), and zoom in and out in steps (50%, 75%, 100%, 125%, 150%, 200%, 300%).
- Canvas size: the drawing uses the device's pixel ratio, capped at 2, and no canvas grows past 16 million pixels. iOS Safari refuses a canvas over about 16.7 million pixels and limits the memory of all canvases together, so the total in section 6.2 matters as much as the per-page cap. Past the cap the page is drawn at the largest allowed size and scaled with CSS.
- Pinch zoom on touch screens scales the page smoothly, then redraws it sharp when the fingers lift.
- A page zoomed wider than the screen pans sideways with a drag or with ← and →; at fit width, ← and → turn the page (section 9.3).

### 6.4 Files the PDF view can't open

| Case                        | What the person sees                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| Password-protected          | "This PDF is password-protected and can't be shown here." + Download                              |
| Damaged or not really a PDF | "This file couldn't be opened. It may be damaged." + Download                                     |
| No pages                    | "This PDF has no pages." + Download                                                               |
| No text on a page (a scan)  | The page is shown. The screen-reader line says "This page is a picture and has no readable text." |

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

- The file name (the dialog's heading), and "File 2 of 5" when there is more than one.
- **Previous** and **Next** (when there is more than one file).
- **Download**, when `canDownload` is true. It calls the place's own `download`, so the downloaded record and any counter work exactly as today.
- **Keyboard shortcuts** (the "?" button), opening a short list.
- **Close** (the X).

### 9.2 The toolbar (PDF and photo)

- PDF: "Page 3 of 12" (which also takes a page number to jump to), fit width, fit page, zoom out, the zoom level, zoom in.
- Photo: fit, 100%, zoom out, zoom in.

### 9.3 Keys

| Key                 | Does                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Escape              | Closes the viewer (or the shortcut list, if open)                                           |
| ← / →               | Previous or next page at fit width (PDF); pans a page or photo zoomed wider than the screen |
| Page Up / Page Down | Previous or next page                                                                       |
| Home / End          | First or last page                                                                          |
| + / −               | Zoom in or out                                                                              |
| 0                   | Fit width                                                                                   |
| ?                   | Shows the shortcut list                                                                     |

The keys work while focus is in the dialog and not in the page-number box. Inside the text layer, the browser's own text selection keys still work.

- **No key moves between files (DV10).** Previous and Next are buttons in the header bar, reached with Tab. Alt+← and Alt+→ stay the browser's Back and Forward.
- +, −, 0 and ? are single-character shortcuts. They act only while focus is inside the viewer, which WCAG 2.2 success criterion 2.1.4 (Character Key Shortcuts) allows, and never while typing in the page-number box.

### 9.4 Touch

- Swipe left or right between files only when the page or photo is at fit width, since a zoomed page needs the swipe to pan. The swipe is limited to `(pointer: coarse)` screens.
- The viewer is a full-screen dialog, not a phone sheet, so `DialogShell`'s sheet handle and its swipe to close don't apply (`sheetOnPhone` unset). A swipe never closes the viewer.
- Pinch to zoom, double-tap to switch between fit and 100%.
- Every button is at least 44px on touch.

## 10. States and messages

| State                                | What shows                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Loading the file                     | Skeleton pages (or a photo-shaped box), and "Loading {file name}…" read by screen readers |
| Large file loading                   | The same, plus "This is a large file and may take a moment." (today's wording)            |
| Drawing                              | Each page's skeleton until it is drawn, then the page fades in                            |
| Shown                                | The file; the screen-reader line says "{file name}, page 1 of 12"                         |
| Can't be shown here (any other type) | "This kind of file can't be shown here." + Download, if allowed                           |
| Refused by the rules                 | The place's own refused message, as Download shows it today                               |
| Removed                              | "This file couldn't be opened. It may have been removed."                                 |
| Offline, no device copy              | "You're offline. Open this file again when you're back online.", shown at once (DV13)     |
| Read takes over 30 seconds           | "This is taking too long." + Try again (DV13)                                             |
| Download limit reached (large files) | The download gate's own message (`BlobBudgetError`)                                       |
| Too many pages                       | The DV6 note above the first page                                                         |

Every message is plain text tied to the dialog (`role="alert"` for errors, `role="status"` for progress), never colour alone.

## 11. Firebase

### 11.1 Rules, collections and indexes

**None change.** The viewer reads through the same loaders as Download, so the same rules apply, and nothing is written for a view: no "viewed" record, no counter of its own. The spectator reads what the rules let them read today, and stays refused submission and rubric files (DV9).

The encrypted device copies (DV11) use the account's own key, `users/{uid}/deviceKeys/outbox` (`offline/sessionKey.ts`). The rules already let every signed-in person read and create their own key, whatever their role, so this needs no rule change either.

### 11.2 Free-tier budget (Spark)

| Quota                       | Effect                                                                                                                                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Firestore reads             | The same as Download for the first view: one `getDoc` per note or plan file, one per submission chunk, one for an attachment or rubric file. A second view on the same device reads nothing (device copy, DV11). The first encrypted copy in a session reads the account's key once. |
| Realtime Database downloads | Large files (over 500 KB) count against the school's monthly download allowance, as Download does.                                                                                                                                                                                   |
| Writes                      | None for a view. Large-file reads still raise the download counters, as today. A person with no device key yet writes it once, the first time a copy is kept.                                                                                                                        |
| Storage                     | None in Firebase. Device copies stay on the device: note and plan copies are wiped at sign-out; submission, attachment and rubric copies are encrypted and kept until their age or size limit, unreadable without the account's key.                                                 |

**Risk:** viewing is easier than downloading, so people may open more files, and the monthly allowance will run down faster. The viewer shows the existing allowance warning (`readBudgetWarning()`) when the school is near its limit, as the upload forms do.

### 11.3 Offline

- **The viewer's code (DV12).** The first time the viewer opens online, the existing service worker (`src/sw.ts`) keeps its built files in a Cache Storage cache of its own: the viewer's chunk, pdf.js, its worker, and the fonts, character maps and decoders. Afterwards the viewer opens with no connection, even after a reload. Nothing is fetched in advance for someone who never uses it, and the app's precached download is unchanged.
- **On a new version,** the worker that takes over deletes the viewer cache, so no file of an old version outlives it. The next use online fills it again, so until then the viewer works offline only in a tab that still has the old code loaded.
- **The files.** A file viewed or downloaded before has a device copy and opens offline. Any other file shows the offline message at once (DV13). The service worker never stores the files themselves.

## 12. UX and accessibility

### 12.1 Layout and scaling

- **Mobile first.** On a phone the dialog fills the screen (`100svh`), with the header bar at the top, the toolbar at the bottom within thumb reach, and the file between. On wider screens the toolbar joins the header bar.
- Sizes use `rem` and the `--dialog-unit` scaling curve, so everything grows with the screen, with no ceiling, up to large monitors and TVs. Widths use `dvw`, never `vw`. Pages never render smaller than the visitor's own text size.
- The PDF column is centred with a maximum reading width at fit page, so very wide screens stay readable.

### 12.2 States of each control

| Element     | Distinct states                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Buttons     | default, hover, active (pressed), focus-visible, disabled (`aria-disabled`, with the reason in `title`) |
| Zoom choice | selected (fit width, fit page or a level), plus the button states                                       |
| Pages       | skeleton, drawn, failed (with Try again)                                                                |
| Dialog      | loading, shown, error, offline                                                                          |

The skeletons match the final page or photo size, so nothing moves when the content arrives (CLS ≤ 0.1).

### 12.3 Screen readers and keyboard

- The dialog is a native `<dialog>` (`DialogShell`), labelled with the file name. Focus starts on the heading and returns to the View button on close.
- The toolbar is `role="toolbar"`. Every control has an accessible name, from visible text or `aria-label`, and a `title` that matches it (DESIGN_PRINCIPLES.md: `title` on every control, never the only name).
- A polite `aria-live` line announces the file, the page reached, zoom changes and loading. Errors use `role="alert"`.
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

### 12.6 Browsers and devices

- Chrome, Edge, Firefox, Samsung Internet (the latest two versions) and Safari 16.4 and later, on Blink, Gecko and WebKit.
- Phones from 320px to screens of 3840px; smart-TV browsers on a best-effort basis.
- pdf.js's legacy build, `IntersectionObserver`, canvas, `<dialog>` and pointer events are all available in these browsers.

## 13. Security and privacy

Built to OWASP ASVS 5.0 Level 2, as SECURITY_PRINCIPLES.md sets out. The Firebase rules stay the trust boundary: the viewer never widens what a person can read.

| Risk                                       | Answer                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A crafted PDF runs code in the app         | pdf.js parses in a worker, with no scripting layer or XFA, at a pinned version without the eval-based font code (section 6.1). The CSP in `vercel.json` is still report-only, so the viewer doesn't rely on it; V1 checks its reports for anything the viewer sets off, so it is ready when the CSP is enforced.                                                |
| A PDF link sends someone to a harmful site | Web links go through the "You're leaving" dialog; `javascript:` and `file:` links are dropped.                                                                                                                                                                                                                                                                  |
| A Word or PowerPoint file injects markup   | Its text is rendered as React text; no HTML from a file reaches the page (section 8.2).                                                                                                                                                                                                                                                                         |
| A zip bomb or huge file freezes the device | Uploads are at most 5 MB; the Word and PowerPoint readers stop at 20 MB of unpacked XML and 300 slides; PDFs stop at 500 pages and 16 million pixels per canvas.                                                                                                                                                                                                |
| A file pretends to be another type         | The type comes from the first bytes (`sniffDocumentType()`), never the name.                                                                                                                                                                                                                                                                                    |
| The spectator reads files                  | The rules refuse them submission and rubric files, and the viewer shows nothing more than they can download today (DV9).                                                                                                                                                                                                                                        |
| Files linger on a shared device            | Note and plan copies are wiped at sign-out, as today, but are stored unencrypted until then, an existing gap listed in section 22. Submission, attachment and rubric copies are encrypted with the account's own key and kept, unreadable to anyone else; their entry ids don't say whose work they are (DV11). Files kept in memory go when the viewer closes. |
| A device copy outlives a change of access  | Existing behaviour: a copy isn't re-checked against the rules until sign-out (`recordFileDownload.ts`). Unchanged.                                                                                                                                                                                                                                              |
| Leaks through logs                         | `reportError` gets the error and the place, never the file name or its contents (no PII in logs).                                                                                                                                                                                                                                                               |

### 13.1 OWASP ASVS 5.0

The chapters that bear on the viewer (requirement numbers are left to the pull requests, checked against the published standard):

| Chapter                                                           | What the viewer does                                                                                                                                                                                  |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V3 Web Frontend Security (3.2, unintended content interpretation) | Files are drawn by pdf.js on a canvas or shown as React text, never loaded as a page, an iframe or HTML.                                                                                              |
| V5 File Handling (5.2 upload and content, 5.4 download)           | Type from the bytes, size and page limits, decompression limits, Download through the place's own path.                                                                                               |
| V8 Authorization                                                  | The rules decide every read; the viewer adds no access.                                                                                                                                               |
| V14 Data Protection (14.3, client-side data)                      | Submission, attachment and rubric copies are encrypted with the account's key; note and plan copies are wiped at sign-out (their encryption is the gap in section 22); nothing is written for a view. |
| V16 Security Logging and Error Handling                           | Unexpected failures are reported without the file name or contents; expected ones aren't reported.                                                                                                    |

## 14. Error handling

- Every `catch` in the viewer either shows a message from section 10, calls `reportError`, rethrows, or says in a comment why ignoring is safe (ENGINEERING_PRINCIPLES.md section 7). No silent swallow.
- Expected failures (refused, removed, offline, timed out, limit reached, password, damaged) show their message and aren't reported.
- Unexpected failures (a pdf.js crash, a draw that throws) show "This file couldn't be opened." and are reported.
- A failed page shows its own Try again; the other pages stay.
- The dialog sits inside a `CardErrorBoundary`, so a thrown render closes to a message, never a blank screen.
- A cancelled drawing (the page scrolled away, the dialog closed) is not an error and is ignored, with a comment saying why.

## 15. Performance

- **Nothing loads until View is pressed:** the dialog is `React.lazy`, pdf.js and its worker are dynamic imports, and the Word and PowerPoint readers load only for those files. `pdfjs-dist` joins the guarded list in `bundleBoundaries.test.ts`, so no page's first load can pick it up by accident.
- **Drawing:** only pages within a screen of view, cancelled when they leave; at most about 10 drawn pages and 64 million pixels kept; pixel ratio capped at 2.
- **Memory:** on close or file change, the loading task's `destroy()`, revoke object URLs, clear canvases to 0 × 0. One pdf.js worker is kept for the tab.
- **Responsiveness:** the first page or the photo should appear within about a second for a device copy, and opening the dialog must not block input (INP ≤ 200 ms). Lab checks first, as DESIGN_PRINCIPLES.md section 8 sets.

## 16. Existing code it touches

| File or area                                   | Change                                                                                                                                                |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/examPdf.ts`                           | `loadPdfLib()` moves to a shared `src/lib/pdfLib.ts`; `examPdfSnapshot.ts` and `rubricPdf.ts` import it from there                                    |
| `LessonNoteViewModal.tsx`, `PlanFilesList.tsx` | A View button per file, and the viewer with Previous and Next                                                                                         |
| `AssignmentAttachment.tsx`                     | A View button; the embedded file is saved through `saveBlob()` instead of a data-URL link                                                             |
| `SubmissionFiles.tsx`                          | A View button per file while the files exist                                                                                                          |
| `RubricDownloadMenu.tsx`                       | A View option for the original file                                                                                                                   |
| `vite.config.ts` and the build                 | Copy pdf.js's standard fonts, character maps and wasm decoders into the build, served from the app                                                    |
| `src/lib/__tests__/bundleBoundaries.test.ts`   | `pdfjs-dist` on the guarded list                                                                                                                      |
| `src/sw.ts`                                    | A cache-first route for the viewer's files into a cache of its own, filled on first use, and deleting that cache when a new version takes over (DV12) |
| `submissionUpload/submissionFileCache.ts`      | Its encryption and store code shared with the new `viewerFileCache.ts` (DV11), with no change to how submission copies behave                         |
| `sessionPurge.ts`                              | Its comment lists the viewer copies beside the submission copies as kept on purpose                                                                   |
| **Unchanged**                                  | The Firebase rules and indexes, the loaders' costs and limits, Download and Download all, what the service worker precaches                           |

## 17. Clean-up done along the way

| Item                                                                                                                                 | Where                                                                                             | PR  |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | --- |
| One shared pdf.js loader                                                                                                             | `examPdf.ts` → `lib/pdfLib.ts`                                                                    | V1  |
| Four copies of the busy and error state around a file action become one `useFileAction` hook (the Rule of Three is met)              | `AssignmentAttachment.tsx`, `SubmissionFiles.tsx`, `PlanFilesList.tsx`, `LessonNoteViewModal.tsx` | V2  |
| `SubmissionFiles.tsx` swallows the cause of a failed download with a bare `catch`                                                    | `SubmissionFiles.tsx:43`                                                                          | V2  |
| `AssignmentAttachment.tsx` uses a data-URL link, gray classes instead of slate, and `text-red-400`, which is too faint in light mode | `AssignmentAttachment.tsx`                                                                        | V2  |

## 18. Tours and guide

- **No new tour.** One step is added to each existing page tour where View appears: Lesson Notes, Lesson Plans and the assignment page.
- The viewer's own "?" list explains the keys and gestures.
- `USER_GUIDE.md` gets a "Viewing files" section; `WALKTHROUGH_TOUR_SPEC.md` lists the new steps.

## 19. Pull requests

Ask the owner for a version bump before each pull request.

| PR   | Contents                                                                                                                                                                                                                | Suggested bump |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Docs | This spec                                                                                                                                                                                                               | none           |
| V1   | The viewer core (dialog, PDF and photo views, toolbar, keys, states), the shared pdf.js loader, the build's font and decoder files, the service worker's viewer cache (DV12), and View on Lesson Notes and Lesson Plans | minor          |
| V2   | View on the assignment attachment and submissions (group work included), the encrypted device copy for the attachment (DV11), and the `useFileAction` clean-up                                                          | minor          |
| V3   | View on rubric files with their encrypted device copy (DV11), the tour steps and the user guide                                                                                                                         | minor          |
| V4   | The Word and PowerPoint text view (section 8)                                                                                                                                                                           | minor          |
| V5   | Only if the Android check (DV8) fails: the report PDFs move onto the viewer's PDF drawing                                                                                                                               | patch          |

**Deploy notes:** no Firebase rules, indexes or scripts in any of them. Each is a normal Vercel deploy.

## 20. Tests

- **Unit:**
  - `viewerLogic.ts`: view per type, zoom steps and limits, page maths, the 500-page cap, error to message;
  - `useDocumentViewer`: open, Previous and Next at the ends, close;
  - each place's View button: shown when it should be, per role (the spectator sees it on notes, plans and the attachment, never on submissions or rubric files), hidden after removal and for a type the build can't show;
  - the offline message at once with no copy, and the 30-second timeout with Try again;
  - the encrypted copy: kept and read back for the same account, unreadable for another, dropped past its limits;
  - the service worker: viewer files cached on first use and the cache deleted when a new version takes over;
  - `pptxText.ts` and the text view (V4).
- **Property-based (fast-check):** zoom and page maths never leave their limits; the type sniffing never throws on random bytes; the PowerPoint reader never throws on random or truncated zips.
- **Fixtures:** damaged, truncated, password-protected and zero-page PDFs; a PDF with more than 500 pages; a PDF with a `javascript:` link; a PDF without embedded fonts; a photo whose name says one type and bytes another; a PDF whose pages together pass the pixel budget; a .pptx with notes, pictures and 301 slides; a zip bomb.
- **Mutation testing:** StrykerJS on `viewerLogic.ts` and `pptxText.ts` once the tool lands (BACKLOG.md, "Mutation and property-based testing").
- **e2e** (production quota, only with the owner's OK): one spec: open a lesson note's PDF, page through, zoom, move to the next file, close, and check focus returns to View.
- **By hand:** NVDA and VoiceOver; keyboard only; Android Chrome, iOS Safari, Firefox and Samsung Internet; light, dark and high contrast; reduced motion; a 320px phone, a tablet and a 3840px screen; the Android check of the report PDFs (DV8).

## 21. Docs to update when the code ships

- `docs/miscellaneous-specs/LESSON_NOTES_FEATURE_SPEC.md`, `LESSON_PLANS_FEATURE_SPEC.md`, `ASSIGNMENTS_FEATURE_SPEC.md`, `SUBMISSION_FILES_SPEC.md` and `RUBRICS_UPLOAD_SPEC.md`: a short "Viewing files" note linking here.
- `docs/guides/USER_GUIDE.md` and `docs/miscellaneous-specs/WALKTHROUGH_TOUR_SPEC.md`.
- `docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md`: the service worker's viewer cache (DV12) beside what it precaches.
- `docs/ISSUES_AND_GAPS.md`: the report-PDF result from the DV8 check, if it fails.
- `docs/BACKLOG.md`: the later items in section 22.
- `README.md`: the feature line, once V1 ships.
- Code comments: why a canvas and not an iframe; why the file type comes from its bytes; why no HTML from a Word file reaches the page; why a cancelled drawing is ignored.

## 22. Open items

1. **Defaults chosen while writing the spec**, for the owner to confirm:
   - Download in the viewer for exactly the people who can download today;
   - zoom steps 50–300%, a pixel ratio capped at 2 and 16 million pixels per canvas;
   - 300 slides and 20 MB of unpacked XML for the Word and PowerPoint readers;
   - swipe between files only at fit width, on touch screens.

   Defaults A and B (section 2) were confirmed by the owner on 2026-12-30: View only for a type the current build can show, so Word and PowerPoint files show it from V4 and spreadsheet and Markdown rubric files keep Download only; and at most about 10 drawn pages and 64 million pixels kept in memory.

2. **For later (BACKLOG.md when V1 ships):** search inside a PDF, print, rotate, page thumbnails, viewing a submission beside the grade dialog on wide screens, and spreadsheet and Markdown rubric files in the text view.
3. **Existing gap, not in scope:** lesson-note and lesson-plan device copies are stored unencrypted in IndexedDB, unlike submission copies.
4. **The DV8 check** on an Android phone, before V5 is planned.

## Sources

- pdf.js code execution through fonts: [GitHub advisory GHSA-wgrm-67xf-hhpq (CVE-2024-4367)](https://github.com/advisories/GHSA-wgrm-67xf-hhpq), [Mozilla bug 1893645](https://bugzilla.mozilla.org/show_bug.cgi?id=1893645)
- PDFs inside pages on phone browsers: [Mozilla support: PDF blob in an iframe prompts for download](https://support.mozilla.org/yo/questions/1358248), [Oracle forum: PDF in an inline dialog on Android Chrome](https://community.oracle.com/mosc/discussion/4600834/show-pdf-on-inline-dialog-on-android-device-chrome)
- pdf.js and screen readers: [Mozilla bug 1894849 (tagged PDFs)](https://bugzilla.mozilla.org/show_bug.cgi?id=1894849)
- Alt+← in web pages: [Mozilla bug 1725233 (a page shouldn't take over Alt+Left)](https://bugzilla.mozilla.org/show_bug.cgi?id=1725233)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/), including [2.1.4 Character Key Shortcuts](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html)
- [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) and its [chapter list on GitHub](https://github.com/OWASP/ASVS)
