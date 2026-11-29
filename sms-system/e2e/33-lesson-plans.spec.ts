import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { dismissTourIfPresent, forceLiveData, login, todayISO } from './helpers';
import { HAS_ADMIN_SDK, db, institutionId } from './lesson-notes-support';

// Lesson Plans core (docs/miscellaneous-specs/LESSON_PLANS_FEATURE_SPEC.md, LP1), driven against the live QA
// institution. A teacher writes a plan, saves it as a draft, submits and withdraws it, and deletes it; an admin writes
// one and marks it Ready; the spectator reads but never writes. Every plan made here is titled with PLAN_PREFIX and
// removed afterwards (the plan, its body documents), so reruns start clean. Reads stay small: one list listener and two
// document reads per opened plan.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME;
const TEACHER = { email: process.env.QA_LESSONS_TEACHER_EMAIL, password: process.env.QA_LESSONS_TEACHER_PASSWORD };
const ADMIN = { email: process.env.QA_ADMIN_EMAIL, password: process.env.QA_ADMIN_PASSWORD };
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
async function fillMinimalPlan(page: Page, title: string, termLabel = /^(Term|Time block)$/) {
  await expect(page.getByRole('heading', { level: 1, name: 'New lesson plan' })).toBeVisible({ timeout: 25_000 });
  await page.getByLabel('Title', { exact: true }).fill(title);
  test.skip(!(await chooseSubjectWithClass(page)), 'No subject offers this person a class in the QA institution');
  const term = page.getByLabel(termLabel);
  const termValues = await term.locator('option').evaluateAll((os) =>
    os.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
  );
  test.skip(termValues.length === 0, 'The QA institution has no terms');
  await term.selectOption(termValues[0]);
  await page.getByLabel('Lesson date 1', { exact: true }).fill(todayISO());
  await page.getByLabel('Objective 1', { exact: true }).fill('Add two fractions with unlike denominators');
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
