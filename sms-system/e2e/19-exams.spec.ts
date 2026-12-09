import { test, expect } from '@playwright/test';
import { Timestamp } from 'firebase-admin/firestore';
import { forceLiveData } from './helpers';
import { HAS_ADMIN_SDK, expectDenied, openProbe, userByEmail } from './lesson-notes-support';
import { doc, getDoc } from 'firebase/firestore';
import { answerQuestions, confirm, createOnlineExam, examRef, downloadHead, downloadText, EXAM_MINUTES, EXAM_PREFIX, examByTitle, EXPECTED_SCORE, importQuestions, institutionId, loginAs, paperDownloadEntries, poll, QUESTIONS_CSV, resultEntry, skewDeviceClock, subCount, subDoc, sweepQaExams, timerSeconds } from './exams-support';

// Online exams, end to end (docs/miscellaneous-specs/EXAMS_FEATURE_SPEC.md §15 step 8) against the live QA
// institution, with the exam rules DEPLOYED (`npm run firebase:deploy:rules`): the teacher builds and publishes an exam,
// a student sits it with the device clock ten minutes fast, the administrator cannot delete it while the student is
// sitting it, the teacher closes and grades it, the student and the parent see the score, the student reviews their paper
// once the review opens (a parent cannot read it), and the administrator finalizes and deletes it. It uses the fixtures of specs 08 and 09 (QaLessons teacher, the fixture student and parent) and makes one
// exam of its own, swept before and after.
//
// The device-clock case needs the Realtime Database offset, which exists only when the app is built with
// VITE_SINGLE_SESSION_ENABLED=true and VITE_FIREBASE_DATABASE_URL (see spec 13); without it the clock is not skewed and
// the spec says so in its annotations.

test.describe.configure({ mode: 'serial' });

const SKEW_MINUTES = process.env.VITE_SINGLE_SESSION_ENABLED === 'true' && !!process.env.VITE_FIREBASE_DATABASE_URL ? 10 : 0;
// To the second and with a random suffix, so two runs started in the same minute cannot find each other's exam.
const TITLE = `${EXAM_PREFIX} ${new Date().toISOString().slice(0, 19).replace('T', ' ')} ${Math.random().toString(36).slice(2, 6)}`;
const state: { examId: string; studentUid: string; startedAtMs: number } = { examId: '', studentUid: '', startedAtMs: 0 };

const studentEmail = process.env.QA_ASSIGNMENTS_STUDENT_EMAIL;

test.beforeAll(async () => {
  test.skip(!HAS_ADMIN_SDK, 'scripts/service-account.json is required (ground-truth reads)');
  test.skip(
    SKEW_MINUTES === 0 && process.env.E2E_EXAMS_ALLOW_NO_SKEW !== 'true',
    'The device-clock case needs VITE_SINGLE_SESSION_ENABLED=true and VITE_FIREBASE_DATABASE_URL (or set E2E_EXAMS_ALLOW_NO_SKEW=true to run without it).',
  );
  test.skip(!studentEmail || !process.env.QA_ADMIN_EMAIL, 'QA_ASSIGNMENTS_STUDENT_* / QA_ADMIN_* missing from .env.qa');
  state.studentUid = (await userByEmail(studentEmail!)).uid;
  await sweepQaExams();
});

test.afterAll(async () => {
  if (HAS_ADMIN_SDK) await sweepQaExams();
});

const statusOf = async () => (await examByTitle(TITLE))?.data.status;

test('the teacher builds an online exam from a CSV and publishes it', async ({ page, context }) => {
  await forceLiveData(context);
  await loginAs(page, 'teacher');
  await createOnlineExam(page, TITLE);
  await poll(() => examByTitle(TITLE), (e) => e !== null);
  state.examId = (await examByTitle(TITLE))!.id;
  expect((await examByTitle(TITLE))!.data).toMatchObject({ online: true, status: 'draft', duration: EXAM_MINUTES, keyRevision: 1 });

  await page.goto(`/dashboard/list/exams/${state.examId}/build`);
  await importQuestions(page, QUESTIONS_CSV);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await poll(() => subDoc(state.examId, 'content', 'questions'), (q) => Array.isArray(q?.items) && (q!.items as unknown[]).length === 3);
  await poll(() => subDoc(state.examId, 'private', 'key'), (k) => k !== null);
  expect((await examByTitle(TITLE))!.data).toMatchObject({ questionCount: 3, totalPoints: 4 });

  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await confirm(page, /^Yes, publish$/);
  await poll(statusOf, (s) => s === 'published');
});

test('students and parents cannot reach the staff pages, the key, or the questions before starting', async ({ page, context }) => {
  await forceLiveData(context);
  await loginAs(page, 'studentA');
  for (const path of ['build', 'preview', 'results']) {
    await page.goto(`/dashboard/list/exams/${state.examId}/${path}`);
    await expect(page).toHaveURL(/\/dashboard$/);
  }

  const iid = await institutionId();
  const student = await openProbe(process.env.QA_ASSIGNMENTS_STUDENT_EMAIL!, process.env.QA_ASSIGNMENTS_STUDENT_PASSWORD!);
  const parent = await openProbe(process.env.QA_ASSIGNMENTS_PARENT_EMAIL!, process.env.QA_ASSIGNMENTS_PARENT_PASSWORD!);
  try {
    const at = (p: string) => `institutions/${iid}/exams/${state.examId}/${p}`;
    await expectDenied('the student reads the questions before starting an attempt', getDoc(doc(student.db, at('content/questions'))));
    await expectDenied('the student reads the answer key', getDoc(doc(student.db, at('private/key'))));
    await expectDenied('a parent reads the questions', getDoc(doc(parent.db, at('content/questions'))));
    await expectDenied('a parent reads the answer key', getDoc(doc(parent.db, at('private/key'))));
  } finally {
    await student.close();
    await parent.close();
  }
});

test('a student sits the exam on a fast device clock, and the administrator cannot delete it meanwhile', async ({ page, context, browser }) => {
  if (SKEW_MINUTES === 0) {
    test.info().annotations.push({ type: 'note', description: 'No Realtime Database offset in this run: the device clock was NOT skewed. Set VITE_SINGLE_SESSION_ENABLED=true and VITE_FIREBASE_DATABASE_URL.' });
  }
  await forceLiveData(context);
  await skewDeviceClock(context, SKEW_MINUTES);
  await loginAs(page, 'studentA');
  await page.goto('/dashboard/list/exams');
  await page.getByRole('link', { name: `Start ${TITLE}` }).click();
  await page.getByRole('button', { name: 'Start exam' }).click();

  // The countdown follows the server: about ten minutes, however fast the device clock is.
  await expect(page.getByRole('timer').first()).toBeVisible({ timeout: 30_000 });
  const seconds = await timerSeconds(page);
  expect(seconds, 'the countdown starts from the exam duration').toBeGreaterThan(EXAM_MINUTES * 60 - 40);
  expect(seconds).toBeLessThanOrEqual(EXAM_MINUTES * 60);

  await poll(() => subDoc(state.examId, 'attempts', state.studentUid), (a) => a !== null);
  const attempt = (await subDoc(state.examId, 'attempts', state.studentUid))!;
  const startedAt = (attempt.startedAt as { toMillis(): number }).toMillis();
  const deadlineAt = (attempt.deadlineAt as { toMillis(): number }).toMillis();
  state.startedAtMs = startedAt;
  expect(Math.abs(startedAt - Date.now()), 'the start is the server time, not the skewed device time').toBeLessThan(60_000);
  expect(deadlineAt - startedAt, 'the deadline is one duration after the start').toBeGreaterThan((EXAM_MINUTES * 60 - 10) * 1000);
  expect(deadlineAt - startedAt).toBeLessThanOrEqual(EXAM_MINUTES * 60 * 1000);
  expect(attempt).toMatchObject({ status: 'in_progress', tabSwitches: 0 });

  await test.step('Submit is off, with how many are left, until every question is answered', async () => {
    await expect(page.getByRole('button', { name: 'Submit exam' })).toBeDisabled();
    await expect(page.getByText('Answer all questions to submit (3 left)')).toBeVisible();
  });

  await answerQuestions(page);
  await expect(page.getByRole('button', { name: 'Submit exam' })).toBeEnabled();
  await expect(page.getByText('Answer all questions to submit')).toHaveCount(0);

  await test.step('the administrator is refused while the student is sitting', async () => {
    const adminContext = await browser.newContext();
    await forceLiveData(adminContext);
    const admin = await adminContext.newPage();
    try {
      await loginAs(admin, 'admin');
      await admin.goto('/dashboard/list/exams');
      await admin.locator('tr', { hasText: TITLE }).getByRole('button', { name: 'Delete exam' }).click();
      await expect(admin.getByRole('alert').filter({ hasText: /still sitting this exam/ })).toBeVisible({ timeout: 30_000 });
      await expect(admin.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled();
    } finally {
      await adminContext.close();
    }
  });

  await page.getByRole('button', { name: 'Submit exam' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit exam' }).click();
  await poll(() => subDoc(state.examId, 'attempts', state.studentUid), (a) => a?.status === 'submitted');
  const submitted = (await subDoc(state.examId, 'attempts', state.studentUid))!;
  expect(submitted).toMatchObject({ status: 'submitted', submitReason: 'student' });
  expect(Object.keys(submitted.answers as object)).toHaveLength(3);
  expect(submitted.flags).toHaveLength(1);
});

test('the teacher closes the exam, it is graded and released, and the student and the parent see the score', async ({ page, context, browser }) => {
  await forceLiveData(context);
  await loginAs(page, 'teacher');
  await page.goto(`/dashboard/list/exams/${state.examId}/build`);
  await page.getByRole('button', { name: 'Close early' }).click();
  await confirm(page, /^Yes, close early$/);
  await poll(statusOf, (s) => s === 'closed');

  await page.goto(`/dashboard/list/exams/${state.examId}/results`);
  await poll(() => subDoc(state.examId, 'grades', state.studentUid), (g) => g !== null, 60_000);
  const grade = (await subDoc(state.examId, 'grades', state.studentUid))!;
  expect(grade).toMatchObject({ ...EXPECTED_SCORE, method: 'auto', resultSynced: true });
  expect(await resultEntry(state.examId, state.studentUid), 'the score is copied into the results').toMatchObject({ score: EXPECTED_SCORE.score });

  // The paper is saved beside the grade (EXAM_PAPER_REVIEW_SPEC.md §5.1) and the teacher can open it (§8.1).
  const paper = await subDoc(state.examId, 'papers', state.studentUid);
  expect(paper, 'the paper is saved with the grade').toMatchObject({ studentId: state.studentUid, keyRevision: 1 });
  expect(Object.values(paper!.results as Record<string, string>).length, 'one result per question').toBeGreaterThan(0);
  await page.getByRole('link', { name: /^View paper of / }).first().click();
  await expect(page).toHaveURL(new RegExp(`/exams/${state.examId}/results/${state.studentUid}$`));
  await expect(page.getByRole('heading', { name: 'Question 1' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Chosen').first()).toBeVisible();
  await expect(page.getByText('Correct answer').first()).toBeVisible();

  // The paper PDFs (EXAM_PAPER_REVIEW_SPEC.md §8.2): one student's, then the class's, each recorded in the audit log
  // before the file is saved (R27). Needs the rules with exam_paper_download deployed.
  const [onePdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Download PDF' }).click()]);
  // The title's ":" characters become spaces in a file name.
  const fileTitle = TITLE.replace(/:/g, ' ');
  expect(onePdf.suggestedFilename()).toBe(`${fileTitle} - ${String(paper!.studentName)}.pdf`);
  expect(await downloadHead(onePdf), 'the file is a PDF').toBe('%PDF-');
  // The paper fonts load from the app's own assets in a real browser and are embedded (not the built-in Helvetica).
  expect(await downloadText(onePdf), 'the PDF embeds Noto Sans').toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSans-/);
  await page.getByRole('link', { name: '← Back to results' }).click();
  const [classPdf] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Download all papers (PDF)' }).click()]);
  expect(classPdf.suggestedFilename()).toBe(`${fileTitle} - all papers.pdf`);
  expect(await downloadHead(classPdf), 'the class file is a PDF').toBe('%PDF-');
  expect(await downloadText(classPdf), 'the class PDF embeds Noto Sans').toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSans-/);
  await expect(page.getByText('Downloaded 1 paper in one PDF.')).toBeVisible();
  await poll(() => paperDownloadEntries(state.examId), (e) => e.length >= 2);
  const entries = await paperDownloadEntries(state.examId);
  expect(entries, 'each download is in the audit log').toHaveLength(2);
  expect(entries.some((d) => d.startsWith('Downloaded the paper of '))).toBe(true);
  expect(entries.some((d) => d.startsWith('Downloaded all papers (1 paper)'))).toBe(true);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/i);

  for (const who of ['studentA', 'parent'] as const) {
    const other = await browser.newContext();
    await forceLiveData(other);
    const view = await other.newPage();
    try {
      await loginAs(view, who);
      await view.goto('/dashboard/list/exams');
      await expect(view.locator('tr', { hasText: TITLE }).first()).toContainText(`${EXPECTED_SCORE.score} / ${EXPECTED_SCORE.maxScore}`, { timeout: 30_000 });
    } finally {
      await other.close();
    }
  }
});

// The student's review (EXAM_PAPER_REVIEW_SPEC.md §6, §8.4). It opens 120 minutes after the close, so the close is moved
// back with the Admin SDK rather than waited for. Needs the rules with examReviewOpenFor deployed (v2.85.0).
test('the student reviews their paper once it opens, never seeing the correct answers; a parent cannot', async ({ page, context }) => {
  await forceLiveData(context);
  expect((await examByTitle(TITLE))?.data.review, 'a new online exam has review on').toBe(true);
  const iid = await institutionId();
  const at = (p: string) => `institutions/${iid}/exams/${state.examId}/${p}`;
  const student = await openProbe(process.env.QA_ASSIGNMENTS_STUDENT_EMAIL!, process.env.QA_ASSIGNMENTS_STUDENT_PASSWORD!);
  const parent = await openProbe(process.env.QA_ASSIGNMENTS_PARENT_EMAIL!, process.env.QA_ASSIGNMENTS_PARENT_PASSWORD!);
  try {
    // Before close + 120 minutes: the page says when it opens, and the rules refuse the paper.
    await loginAs(page, 'studentA');
    await page.goto(`/dashboard/list/exams/${state.examId}/review`);
    await expect(page.getByText(/You can review your paper from /)).toBeVisible({ timeout: 30_000 });
    await expectDenied('the student reads their paper before the review opens', getDoc(doc(student.db, at(`papers/${state.studentUid}`))));

    const closesAtMs = Date.now() - 3 * 60 * 60_000;
    await (await examRef(state.examId)).update({ opensAt: Timestamp.fromMillis(closesAtMs - 60 * 60_000), closesAt: Timestamp.fromMillis(closesAtMs) });

    await expect(getDoc(doc(student.db, at(`papers/${state.studentUid}`))).then((d) => d.exists()), 'the student reads their own paper once open').resolves.toBe(true);
    await expectDenied('the student reads the answer key during the review', getDoc(doc(student.db, at('private/key'))));
    await expectDenied('a parent reads the paper', getDoc(doc(parent.db, at(`papers/${state.studentUid}`))));
    await expectDenied('a parent reads the questions during the review', getDoc(doc(parent.db, at('content/questions'))));

    await page.goto('/dashboard/list/exams');
    await page.locator('tr', { hasText: TITLE }).first().getByRole('link', { name: `Review your paper: ${TITLE}` }).click({ timeout: 30_000 });
    await expect(page).toHaveURL(new RegExp(`/exams/${state.examId}/review$`));
    await expect(page.getByRole('heading', { name: 'Question 1' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`${EXPECTED_SCORE.score} / ${EXPECTED_SCORE.maxScore}`)).toBeVisible();
    await expect(page.getByText('Your answer').first()).toBeVisible();
    await expect(page.getByText(/^(Correct|Incorrect|Not answered)$/).first()).toBeVisible();
    await expect(page.getByText('Correct answer')).toHaveCount(0);
    await page.getByLabel('Show only incorrect and not answered').check();
    await expect(page.getByLabel('Show only incorrect and not answered')).toBeChecked();
  } finally {
    await student.close();
    await parent.close();
  }
});

test('the administrator finalizes the exam and then deletes it with everything under it', async ({ page, context }) => {
  await forceLiveData(context);
  await loginAs(page, 'admin');
  await page.goto(`/dashboard/list/exams/${state.examId}/results`);
  await page.getByRole('button', { name: 'Finalize exam' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Finalize exam' }).click();
  await poll(statusOf, (s) => s === 'finalized', 60_000);
  expect(await subCount(state.examId, 'attempts'), 'the attempts are removed at Finalize').toBe(0);
  expect(await subCount(state.examId, 'grades'), 'the grades are kept').toBe(1);
  expect(await subCount(state.examId, 'papers'), 'the papers are kept (EXAM_PAPER_REVIEW_SPEC.md §5.5)').toBe(1);
  expect((await examByTitle(TITLE))?.data.papersKept, 'Finalize records that the papers are kept').toBe(true);
  await page.goto(`/dashboard/list/exams/${state.examId}/results/${state.studentUid}`);
  await expect(page.getByRole('heading', { name: 'Question 1' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Chosen').first()).toBeVisible();

  await page.goto('/dashboard/list/exams');
  await page.locator('tr', { hasText: TITLE }).getByRole('button', { name: 'Delete exam' }).click();
  await expect(page.getByText(/Its questions and answer key go with it/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await poll(() => examByTitle(TITLE), (e) => e === null, 60_000);

  for (const [collection, id] of [['content', 'questions'], ['private', 'key'], ['grades', state.studentUid]] as const) {
    expect(await subDoc(state.examId, collection, id), `${collection}/${id} is deleted with the exam`).toBeNull();
  }
  expect(await subCount(state.examId, 'grades')).toBe(0);
  expect(await subCount(state.examId, 'papers'), 'the papers go with the exam').toBe(0);
  expect(await resultEntry(state.examId, state.studentUid), 'the results entry stays: it is the academic record').not.toBeNull();
});
