import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { makePdf } from '../src/lib/pdfWriter';
import { forceLiveData } from './helpers';
import { HAS_ADMIN_SDK, db, deleteNoteById, deleteNotesNamed, institutionId, seedNote, userByEmail } from './lesson-notes-support';
import { LESSONS_HREF, loginAs, need } from './lesson-notes-ui-support';

// The Document Viewer on a lesson note (docs/miscellaneous-specs/DOCUMENT_VIEWER_SPEC.md section 20): open a PDF from
// the note's dialog, page through it, zoom, move to the next file and close, with focus back on View; open it again
// after the viewer's own code failed to load once (DV15); and axe on the open viewer in light and dark mode. The note
// and its two small PDFs (made here, a few KB each, so nothing reaches the Realtime Database) are seeded once through
// the Admin SDK and removed afterwards. Reads: the sign-in, the Lesson Notes list and one attachment document per file
// opened. Chromium only; phones and screen readers are checked by hand (section 20).

const NOTE = 'QA Lesson Note Document Viewer';
const FILES = [
  { id: 'viewer-1', name: 'viewer-one.pdf', pages: ['one', 'two', 'three'] },
  { id: 'viewer-2', name: 'viewer-two.pdf', pages: ['one'] },
] as const;
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const pdfOf = (file: (typeof FILES)[number]) =>
  Buffer.from(makePdf(file.pages.map((page) => [`${file.name}, page ${page}`])));

let noteId = '';

async function seedViewerNote(): Promise<void> {
  const author = await userByEmail(need('admin').email);
  const iid = await institutionId();
  noteId = await seedNote({ name: NOTE, teacher: author, teacherRole: 'institution_admin' });
  const ref = db().doc(`institutions/${iid}/lessonNotes/${noteId}`);
  const meta = FILES.map((f) => ({ id: f.id, fileName: f.name, mimeType: 'application/pdf', size: pdfOf(f).length }));
  await ref.update({ hasAttachment: true, attachments: meta, attachmentIds: FILES.map((f) => f.id) });
  for (const f of FILES) {
    const bytes = pdfOf(f);
    await ref.collection('attachment').doc(f.id).set({
      dataUrl: `data:application/pdf;base64,${bytes.toString('base64')}`,
      fileName: f.name,
      mimeType: 'application/pdf',
      size: bytes.length,
    });
  }
}

async function openFirstFile(page: Page) {
  await page.goto(LESSONS_HREF);
  await page.getByRole('button', { name: `View ${NOTE}` }).click();
  const note = page.getByRole('dialog', { name: NOTE });
  await expect(note).toBeVisible({ timeout: 25_000 });
  await note.getByRole('button', { name: `View: ${FILES[0].name}` }).click();
  const viewer = page.getByRole('dialog', { name: FILES[0].name });
  await expect(viewer).toBeVisible();
  // Drawn: the first page's text layer holds its line.
  await expect(viewer.getByText(`${FILES[0].name}, page one`)).toBeVisible({ timeout: 30_000 });
  return viewer;
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  test.skip(!HAS_ADMIN_SDK, 'scripts/service-account.json is required');
  await deleteNotesNamed(NOTE); // left by an interrupted earlier run
  await seedViewerNote();
});

test.afterAll(async () => {
  if (noteId) await deleteNoteById(noteId);
});

test('opens a note PDF, pages, zooms, moves to the next file and closes back to View', async ({ page, context }) => {
  await forceLiveData(context);
  await loginAs(page, 'admin');
  const viewer = await openFirstFile(page);

  await expect(viewer.getByRole('heading', { name: FILES[0].name })).toBeFocused();
  await expect(viewer.getByText('File 1 of 2', { exact: true })).toBeVisible();
  await expect(viewer.getByRole('region', { name: `Pages of ${FILES[0].name}` })).toBeVisible();

  // The page box jumps to a page.
  const pageBox = viewer.getByRole('textbox', { name: 'Page number, 1 to 3' });
  await pageBox.fill('3');
  await pageBox.press('Enter');
  await expect(viewer.getByText(`${FILES[0].name}, page three`)).toBeInViewport({ timeout: 15_000 });
  await expect(pageBox).toHaveValue('3');

  // Zoom: Fit page is pressed until a zoom step leaves it.
  await viewer.getByRole('button', { name: 'Fit page' }).click();
  await expect(viewer.getByRole('button', { name: 'Fit page' })).toHaveAttribute('aria-pressed', 'true');
  await viewer.getByRole('button', { name: 'Zoom in' }).click();
  await expect(viewer.getByRole('button', { name: 'Fit page' })).toHaveAttribute('aria-pressed', 'false');

  // Next file, then the last file's Next says why it can't go on.
  await viewer.getByRole('button', { name: 'Next file' }).click();
  const second = page.getByRole('dialog', { name: FILES[1].name });
  await expect(second.getByText('File 2 of 2', { exact: true })).toBeVisible();
  await expect(second.getByText(`${FILES[1].name}, page one`)).toBeVisible({ timeout: 30_000 });
  await expect(second.getByRole('button', { name: 'Next file' })).toHaveAttribute('aria-disabled', 'true');

  // Escape closes the viewer only; the note's dialog stays, and focus is back on the View that opened it.
  await page.keyboard.press('Escape');
  await expect(second).toHaveCount(0);
  const note = page.getByRole('dialog', { name: NOTE });
  await expect(note).toBeVisible();
  await expect(note.getByRole('button', { name: `View: ${FILES[0].name}` })).toBeFocused();
});

test("opens on the next View after the viewer's own code failed to load (DV15)", async ({ page, context }) => {
  await forceLiveData(context);
  await loginAs(page, 'admin');
  await page.goto(LESSONS_HREF);
  await page.getByRole('button', { name: `View ${NOTE}` }).click();
  const note = page.getByRole('dialog', { name: NOTE });
  await expect(note).toBeVisible({ timeout: 25_000 });

  // The dialog's code fails once, as it does offline. Only its request is stopped, not the network: going offline
  // would drop the dev server's live connection, and the page it reloads would hide what is tested here.
  const dialogCode = '**/documentViewer/DocumentViewerDialog.tsx*';
  await page.route(dialogCode, (route) => route.abort('internetdisconnected'));
  await note.getByRole('button', { name: `View: ${FILES[0].name}` }).click();
  const failed = page.getByRole('dialog', { name: FILES[0].name });
  await expect(failed.getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await failed.getByRole('button', { name: 'Close' }).last().click();
  await expect(failed).toHaveCount(0);

  // Without a reload, the next View fetches the code again and shows the file.
  await page.unroute(dialogCode);
  await note.getByRole('button', { name: `View: ${FILES[0].name}` }).click();
  const viewer = page.getByRole('dialog', { name: FILES[0].name });
  await expect(viewer.getByText(`${FILES[0].name}, page one`)).toBeVisible({ timeout: 30_000 });
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the open viewer has no WCAG 2.2 AA violations (${scheme})`, async ({ page, context }) => {
    await forceLiveData(context);
    // The app follows its own theme setting (the header's dark-mode toggle), not only the device preference.
    await context.addInitScript((theme) => window.localStorage.setItem('theme', theme), scheme);
    await page.emulateMedia({ colorScheme: scheme });
    await loginAs(page, 'admin');
    await openFirstFile(page);
    const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).include('dialog[open]').analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}
