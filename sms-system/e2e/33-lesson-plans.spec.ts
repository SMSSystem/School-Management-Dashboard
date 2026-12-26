import { test, expect, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { dismissTourIfPresent, forceLiveData, login, todayISO } from './helpers';
import { HAS_ADMIN_SDK, db, institutionId, userByEmail } from './lesson-notes-support';
import { PDF_PATH } from './lesson-notes-ui-support';

// Lesson Plans core (docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md, LP1), driven against the live QA
// institution. A teacher writes a plan, saves it as a draft, submits and withdraws it, and deletes it; an admin writes
// one and marks it Ready; the spectator reads but never writes. Every plan made here is titled with PLAN_PREFIX and
// removed afterwards (the plan, its body documents), so reruns start clean. Reads stay small: one list listener and two
// document reads per opened plan.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME;
const TEACHER = { email: process.env.QA_LESSONS_TEACHER_EMAIL, password: process.env.QA_LESSONS_TEACHER_PASSWORD };
const ADMIN = { email: process.env.QA_ADMIN_EMAIL, password: process.env.QA_ADMIN_PASSWORD };
const SENIOR = { email: process.env.QA_SENIOR_TEACHER_EMAIL, password: process.env.QA_SENIOR_TEACHER_PASSWORD };
const SPECTATOR = { email: process.env.QA_SPECTATOR_EMAIL, password: process.env.QA_SPECTATOR_PASSWORD };
const PLAN_PREFIX = 'QA Lesson Plan';
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const LIST = '/dashboard/lesson-plans';

type Who = { email?: string; password?: string };

async function signIn(page: Page, who: Who) {
  await login(page, { institutionLabel: INSTITUTION_NAME!, email: who.email!, password: who.password! });
  await dismissTourIfPresent(page);
}

async function openList(page: Page) {
  await page.goto(LIST);
  await dismissTourIfPresent(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Lesson Plans' })).toBeVisible({ timeout: 25_000 });
}

async function expectNoViolations(page: Page) {
  const result = await new AxeBuilder({ page }).include('main').withTags(WCAG_TAGS).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** Picks the first subject that offers this person at least one class, and ticks that class. */
async function chooseSubjectWithClass(page: Page) {
  const subject = page.getByLabel('Subject', { exact: true });
  await expect(subject.locator('option').nth(1)).toBeAttached({ timeout: 25_000 });
  const values = await subject.locator('option').evaluateAll((os) =>
    os.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
  );
  const classes = page.getByRole('group', { name: 'Classes' });
  for (const value of values) {
    await subject.selectOption(value);
    if ((await classes.getByRole('checkbox').count()) > 0) {
      await classes.getByRole('checkbox').first().check();
      return true;
    }
  }
  return false;
}

/** Fills the fields a plan needs and leaves the rest blank. Skips the test when the QA data can't support a plan. */
async function fillMinimalPlan(page: Page, title: string, termLabel = /^(Term|Time block)$/): Promise<string> {
  await expect(page.getByRole('heading', { level: 1, name: 'New lesson plan' })).toBeVisible({ timeout: 25_000 });
  // The term first: it narrows the subjects and classes, and changing it later unticks classes outside it (TL20).
  // Keep the term the editor started on (the current term, set while nothing is typed), else the first.
  const term = page.getByLabel(termLabel);
  await expect(term.locator('option').nth(1)).toBeAttached({ timeout: 25_000 });
  const termValues = await term.locator('option').evaluateAll((os) =>
    os.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
  );
  test.skip(termValues.length === 0, 'The QA institution has no terms');
  const termId = (await term.inputValue()) || termValues[0];
  await term.selectOption(termId);
  test.skip(!(await chooseSubjectWithClass(page)), 'No subject offers this person a class in the QA institution');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Lesson date 1', { exact: true }).fill(todayISO());
  await page.getByLabel('Objective 1', { exact: true }).fill('Add two fractions with unlike denominators');
  return termId;
}

/** A signed-in page in its own browser context, so a teacher and an admin can act on the same plan in one test. */
async function pageFor(browser: Browser, who: Who): Promise<Page> {
  const context = await browser.newContext();
  await forceLiveData(context);
  const page = await context.newPage();
  await signIn(page, who);
  return page;
}

// The school template this spec edits is removed afterwards (the rules never let the app delete it), so QA goes back
// to the built-in template.
async function removeQaTemplate(): Promise<void> {
  if (!HAS_ADMIN_SDK) return;
  await db().collection('institutions').doc(await institutionId()).collection('lessonPlanSettings').doc('template').delete();
}

async function expectStatus(page: Page, label: string) {
  await expect(page.locator('main').getByText(label, { exact: true }).first()).toBeVisible({ timeout: 25_000 });
}

async function deleteFromDetail(page: Page) {
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete plan' }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`), { timeout: 25_000 });
}

// Removes every plan this spec made (by title prefix), with its body documents, so a failed run leaves nothing behind.
async function sweepQaPlans(): Promise<number> {
  if (!HAS_ADMIN_SDK) return 0;
  const col = db().collection('institutions').doc(await institutionId()).collection('lessonPlans');
  const snap = await col.where('title', '>=', PLAN_PREFIX).where('title', '<', `${PLAN_PREFIX}`).get();
  for (const d of snap.docs) await db().recursiveDelete(d.ref);
  return snap.size;
}

test.beforeEach(() => {
  test.skip(!INSTITUTION_NAME, 'QA institution missing from .env.qa');
});

test.afterAll(async () => {
  await sweepQaPlans();
  await removeQaTemplate();
});

test.describe('teacher', () => {
  test.beforeEach(() => {
    test.skip(!TEACHER.email || !TEACHER.password, 'QA_LESSONS_TEACHER_* missing from .env.qa (spec 09 creates it)');
  });

  test('writes a draft, submits and withdraws it, then deletes it', async ({ page, context }) => {
    await forceLiveData(context);
    await signIn(page, TEACHER);
    await expect(page.locator('#tour-sidebar').getByRole('link', { name: 'Lesson Plans', exact: true })).toBeAttached();
    await openList(page);

    await page.getByRole('link', { name: 'New plan' }).click();
    const title = `${PLAN_PREFIX} ${Date.now()}`;
    await fillMinimalPlan(page, title);
    await expect(page.getByText(/^Week \d+ of the /)).toBeVisible();

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}/[A-Za-z0-9]+$`), { timeout: 25_000 });
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 25_000 });
    await expectStatus(page, 'Draft');
    await expect(page.getByText('Add two fractions with unlike denominators')).toBeVisible();

    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expectStatus(page, 'Submitted');
    await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Withdraw' }).click();
    await expectStatus(page, 'Draft');
    await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();

    // The list shows it under My plans, and keeps the search while a plan is opened and closed again.
    await openList(page);
    const search = page.getByRole('searchbox', { name: 'Search lesson plans' });
    await search.fill(title);
    await page.locator('main').getByRole('link', { name: title }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('link', { name: '← Back to lesson plans' }).click();
    await expect(search).toHaveValue(title, { timeout: 25_000 });
    await page.locator('main').getByRole('link', { name: title }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 25_000 });
    await deleteFromDetail(page);
    await expect(page.locator('main').getByText(title)).toHaveCount(0);
  });

  test('keeps unsaved typing on the tab and offers it back', async ({ page, context }) => {
    await forceLiveData(context);
    await signIn(page, TEACHER);
    await page.goto(`${LIST}/new`);
    await expect(page.getByRole('heading', { level: 1, name: 'New lesson plan' })).toBeVisible({ timeout: 25_000 });
    await page.getByLabel('Title', { exact: true }).fill(`${PLAN_PREFIX} unsaved`);
    // Leaving would lose the typing, so the page asks first; a reload of the tab keeps the draft.
    page.once('dialog', (d) => d.accept());
    await page.reload();
    await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(`${PLAN_PREFIX} unsaved`);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`list and editor have no WCAG 2.2 AA violations (${scheme})`, async ({ page, context }) => {
      await forceLiveData(context);
      await context.addInitScript((theme) => window.localStorage.setItem('theme', theme), scheme);
      await page.emulateMedia({ colorScheme: scheme });
      await signIn(page, TEACHER);
      await openList(page);
      await expectNoViolations(page);
      await page.goto(`${LIST}/new`);
      await expect(page.getByRole('heading', { level: 1, name: 'New lesson plan' })).toBeVisible({ timeout: 25_000 });
      await expectNoViolations(page);
    });
  }
});

test.describe('admin', () => {
  test.beforeEach(() => {
    test.skip(!ADMIN.email || !ADMIN.password, 'QA admin missing from .env.qa');
  });

  test('writes a plan and marks it Ready, with no review; the detail page passes axe', async ({ page, context }) => {
    await forceLiveData(context);
    await signIn(page, ADMIN);
    await page.goto(`${LIST}/new`);
    const title = `${PLAN_PREFIX} admin ${Date.now()}`;
    await fillMinimalPlan(page, title);
    await expect(page.getByRole('button', { name: 'Save and submit for review' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Save and mark ready' }).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 25_000 });
    await expectStatus(page, 'Ready');
    await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
    await expectNoViolations(page);
    // Printing shows the plan only: no header, sidebar or action buttons.
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#tour-sidebar')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('print.png'), fullPage: true });
    await page.emulateMedia({ media: 'screen' });
    // An admin may delete a plan at any status.
    await deleteFromDetail(page);
  });
});

// LP2 (LESSON_PLANS_FEATURE_SPEC.md sections 4, 6 and 7.6): review and return, the review count, Duplicate, the school
// template and the outdated check, as one story across a teacher's and an admin's sessions.
test.describe('review, duplicate, template and outdated', () => {
  test.beforeEach(() => {
    test.skip(!TEACHER.email || !ADMIN.email || !HAS_ADMIN_SDK, 'Teacher, admin or service account missing');
  });

  test('a teacher submits, an admin returns and then reviews, and an admin confirms an outdated plan', async ({ browser }) => {
    test.setTimeout(420_000);
    const teacher = await pageFor(browser, TEACHER);
    const title = `${PLAN_PREFIX} review ${Date.now()}`;
    await teacher.goto(`${LIST}/new`);
    const termId = await fillMinimalPlan(teacher, title);
    await teacher.getByRole('button', { name: 'Save and submit for review' }).click();
    await expect(teacher.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 25_000 });
    await expectStatus(teacher, 'Submitted');
    const planUrl = teacher.url();

    // The admin sees it waiting: the sidebar count, the To review tab, and the plan in it.
    const admin = await pageFor(browser, ADMIN);
    await expect(admin.locator('#tour-sidebar').getByRole('link', { name: /Lesson Plans \(\d+ to review\)/ })).toBeAttached({
      timeout: 25_000,
    });
    await admin.goto(`${LIST}?tab=review`);
    await expect(admin.getByRole('tab', { name: /To review/, selected: true })).toBeVisible({ timeout: 25_000 });
    await admin.locator('main').getByRole('link', { name: title }).first().click();

    // Returning needs a comment.
    await admin.getByRole('button', { name: 'Return with comment' }).click();
    const dialog = admin.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Return with comment' }).click();
    await expect(dialog.getByText('Write a comment so the author knows what to change.')).toBeVisible();
    await dialog.getByLabel('What should the author change?').fill('Add the minutes for each activity.');
    await dialog.getByRole('button', { name: 'Return with comment' }).click();
    await expectStatus(admin, 'Returned');
    await expect(admin.getByText('Add the minutes for each activity.')).toBeVisible();

    // The teacher sees the comment, edits and submits again.
    await teacher.goto(planUrl);
    await expect(teacher.getByText('Add the minutes for each activity.')).toBeVisible({ timeout: 25_000 });
    await teacher.getByRole('link', { name: 'Edit', exact: true }).click();
    await expect(teacher.getByText('Add the minutes for each activity.')).toBeVisible({ timeout: 25_000 });
    await teacher.getByRole('button', { name: 'Save and submit for review' }).click();
    await expectStatus(teacher, 'Submitted');

    // The admin marks it reviewed, with no note.
    await admin.goto(planUrl);
    await admin.getByRole('button', { name: 'Mark reviewed' }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Mark reviewed' }).click();
    await expectStatus(admin, 'Reviewed');

    // Duplicate opens a copy with no dates.
    await teacher.goto(planUrl);
    await teacher.getByRole('link', { name: 'Duplicate' }).click();
    await expect(teacher.getByRole('heading', { level: 1, name: 'Copy of a lesson plan' })).toBeVisible({ timeout: 25_000 });
    await expect(teacher.getByLabel('Title', { exact: true })).toHaveValue(title);
    await expect(teacher.getByLabel('Lesson date 1', { exact: true })).toHaveValue('');

    // A template change renames a heading and marks the plan as written with an older template.
    await admin.goto(`${LIST}/template`);
    const firstHeading = admin.getByLabel('Learning objectives: heading', { exact: true });
    await expect(firstHeading).toBeVisible({ timeout: 25_000 });
    await firstHeading.fill('QA goals');
    await admin.getByRole('button', { name: 'Save template' }).click();
    await expect(admin.getByText(/^Saved as version \d+\.$/)).toBeVisible({ timeout: 25_000 });
    await admin.goto(planUrl);
    await expect(admin.getByRole('heading', { level: 2, name: 'QA goals' })).toBeVisible({ timeout: 25_000 });
    await expect(admin.getByText(/Outdated: .*written with an older template/)).toBeVisible();
    await expectNoViolations(admin);

    // The admin confirms it on the outdated screen, and it leaves the list.
    await admin.goto(`${LIST}/outdated`);
    await admin.getByLabel(/^(Term|Time block)$/).selectOption(termId);
    const row = admin.getByRole('checkbox', { name: new RegExp(title) });
    await expect(row).toBeVisible({ timeout: 25_000 });
    await expectNoViolations(admin);
    await row.check();
    await admin.getByRole('button', { name: 'Confirm 1 plan still current' }).click();
    await admin.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(admin.getByText('Confirmed 1 plan as current.')).toBeVisible({ timeout: 25_000 });
    await expect(row).toHaveCount(0, { timeout: 25_000 });

    await teacher.context().close();
    await admin.context().close();
  });
});

// A senior teacher reviews their own department's regular teachers' plans (L3, the narrow rule): the count, the To
// review tab and a return, on live data, so the department queries and their indexes are checked end to end.
test.describe('senior teacher review', () => {
  test('sees a department plan waiting, and returns it with a comment', async ({ browser }) => {
    test.skip(!TEACHER.email || !SENIOR.email || !SENIOR.password || !HAS_ADMIN_SDK, 'Teacher, senior teacher or service account missing');
    const [author, senior] = await Promise.all([userByEmail(TEACHER.email!), userByEmail(SENIOR.email!)]);
    test.skip(
      !author.departmentId || author.departmentId !== senior.departmentId || senior.role !== 'senior_teacher',
      'The QA senior teacher is not in the lessons teacher\'s department',
    );
    test.setTimeout(300_000);

    const teacher = await pageFor(browser, TEACHER);
    const title = `${PLAN_PREFIX} senior ${Date.now()}`;
    await teacher.goto(`${LIST}/new`);
    await fillMinimalPlan(teacher, title);
    await teacher.getByRole('button', { name: 'Save and submit for review' }).click();
    await expectStatus(teacher, 'Submitted');

    const reviewer = await pageFor(browser, SENIOR);
    await expect(reviewer.locator('#tour-sidebar').getByRole('link', { name: /Lesson Plans \(\d+ to review\)/ })).toBeAttached({
      timeout: 25_000,
    });
    await reviewer.goto(`${LIST}?tab=review`);
    await expect(reviewer.getByRole('tab', { name: /To review \(\d+\)/, selected: true })).toBeVisible({ timeout: 25_000 });
    await reviewer.locator('main').getByRole('link', { name: title }).first().click();
    await reviewer.getByRole('button', { name: 'Return with comment' }).click();
    const dialog = reviewer.getByRole('dialog');
    await dialog.getByLabel('What should the author change?').fill('Add a starter activity.');
    await dialog.getByRole('button', { name: 'Return with comment' }).click();
    await expectStatus(reviewer, 'Returned');
    await expectNoViolations(reviewer);

    await teacher.context().close();
    await reviewer.context().close();
  });
});

// LP3 (LESSON_PLANS_FEATURE_SPEC.md sections 5, 7.2, 7.4 and O2): a file, a link to an existing record, a date
// warning, and the reflection, on one plan.
test.describe('resources and reflection', () => {
  test.beforeEach(() => {
    test.skip(!TEACHER.email || !TEACHER.password, 'QA_LESSONS_TEACHER_* missing from .env.qa');
  });

  test('a teacher adds a file and a link, sees a date warning, and writes a reflection', async ({ page, context }) => {
    test.setTimeout(300_000);
    await forceLiveData(context);
    await signIn(page, TEACHER);
    await page.goto(`${LIST}/new`);
    const title = `${PLAN_PREFIX} resources ${Date.now()}`;
    await fillMinimalPlan(page, title);

    // A Saturday is never a teaching day (or it is outside the term): either way the editor warns and still saves.
    await page.getByRole('button', { name: 'Add a lesson date' }).click();
    const saturday = new Date();
    saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
    await page.getByLabel('Lesson date 2', { exact: true }).fill(saturday.toISOString().slice(0, 10));
    await expect(page.getByText(/doesn't meet on this day of the week|outside the chosen/).first()).toBeVisible();

    // A small PDF, kept on the page until Save.
    await page.locator('input[type="file"]').setInputFiles(PDF_PATH);
    await expect(page.getByText(/qa-submission\.pdf/)).toBeVisible({ timeout: 25_000 });

    // A link to one of the teacher's lesson notes, when QA has one for this subject and class.
    await page.getByRole('button', { name: 'Link a lesson note, assignment, rubric or exam' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Kind of record').selectOption('lessonNote');
    const linkButton = dialog.getByRole('button', { name: /^Link / }).first();
    const hasNote = await linkButton
      .waitFor({ timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    let linkedTitle: string | null = null;
    if (hasNote) {
      linkedTitle = ((await linkButton.getAttribute('aria-label')) ?? '').replace(/^Link /, '');
      await linkButton.click();
    }
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expectNoViolations(page);

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible({ timeout: 60_000 });

    // The file is listed and downloads; the link shows.
    const fileButton = page.getByRole('button', { name: 'qa-submission.pdf' });
    await expect(fileButton).toBeVisible();
    const download = page.waitForEvent('download');
    await fileButton.click();
    expect((await download).suggestedFilename()).toBe('qa-submission.pdf');
    if (linkedTitle) await expect(page.getByRole('link', { name: linkedTitle })).toBeVisible();

    // The first lesson is today, so the reflection can be written now.
    await page.getByRole('button', { name: 'Write reflection' }).click();
    await page.getByLabel('What worked', { exact: true }).fill('The pairs worked well.');
    await page.getByLabel('What to change next time', { exact: true }).fill('Shorter warm-up.');
    await page.getByRole('button', { name: 'Save reflection' }).click();
    await expect(page.getByText('The pairs worked well.')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('button', { name: 'Edit reflection' })).toBeVisible();
    await expectNoViolations(page);
  });
});

// LP4 (LESSON_PLANS_FEATURE_SPEC.md section 12): both page tours on a phone and on a desktop, each card kept on screen.
test.describe('tours', () => {
  test.beforeEach(() => {
    test.skip(!TEACHER.email || !TEACHER.password, 'QA_LESSONS_TEACHER_* missing from .env.qa');
  });

  async function walkTour(page: Page, steps: number, width: number) {
    await page.getByRole('button', { name: 'Take a tour' }).click();
    for (let i = 0; i < steps; i++) {
      const next = page.getByRole('button', { name: i === steps - 1 ? 'Finish Tour' : 'Next →' });
      await expect(next).toBeVisible();
      // The card fits the screen: its buttons are inside its width.
      for (const button of [next, page.getByRole('button', { name: 'Skip Tour' })]) {
        const box = await button.boundingBox();
        expect(box, `step ${i + 1}`).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
      if (i === 0) await expectNoViolations(page);
      await next.click();
    }
    await expect(page.getByRole('button', { name: 'Skip Tour' })).toBeHidden();
  }

  for (const [label, width, height] of [
    ['a phone', 375, 812],
    ['a desktop', 1280, 800],
  ] as const) {
    test(`a teacher takes the list's tour and the editor's on ${label}`, async ({ page, context }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height });
      await forceLiveData(context);
      await signIn(page, TEACHER);
      await page.goto(LIST);
      await expect(page.getByRole('heading', { level: 1, name: 'Lesson Plans' })).toBeVisible({ timeout: 30_000 });
      await walkTour(page, 7, width);
      await page.goto(`${LIST}/new`);
      await expect(page.getByRole('heading', { level: 1, name: 'New lesson plan' })).toBeVisible({ timeout: 30_000 });
      await walkTour(page, 7, width);
    });
  }
});

test.describe('spectator', () => {
  test.beforeEach(() => {
    test.skip(!SPECTATOR.email || !SPECTATOR.password, 'QA_SPECTATOR_* missing from .env.qa');
  });

  test('reads the list with no New plan button, and is sent away from the editor', async ({ page, context }) => {
    await forceLiveData(context);
    await signIn(page, SPECTATOR);
    await openList(page);
    await expect(page.getByRole('link', { name: 'New plan' })).toHaveCount(0);
    await page.goto(`${LIST}/new`);
    await expect(page).not.toHaveURL(/\/lesson-plans\/new$/, { timeout: 25_000 });
  });
});
