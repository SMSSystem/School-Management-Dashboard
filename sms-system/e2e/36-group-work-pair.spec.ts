import { test, expect, type Page } from '@playwright/test';
import { forceLiveData, handIn, login, logout, dismissTourIfPresent } from './helpers';
import { qaEmail } from './qa-names';
import {
  INSTITUTION_NAME,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  TEACHER_EMAIL,
  TEACHER_PASSWORD,
  CLASS_A_NAME,
  STUDENT_NAME,
  STUDENT_EMAIL,
  FIXTURE_PASSWORDS,
  ensureGradebookColumn,
  ensureUserExists,
  ensurePastChangePassword,
  findGradebookColumn,
  loginAsAssignmentsStudent,
} from './assignments-workflow-support';
import {
  HAS_ADMIN_SDK,
  TINY_PNG,
  createGroupAssignment,
  deleteGroupAssignments,
  groupOf,
  groupSubmission,
  memberGrades,
  putInGroupOne,
  resultsOf,
  uidByEmail,
} from './group-work-support';

// Group work for a pair (GROUP_WORK_SPEC.md section 18, PR W3b2), against the QA institution: a teacher makes a group
// assignment with a set of its own and puts two students in Group 1; one of them hands in for both; the teacher
// grades them Individually, 72 and 80, and each member gets their own Gradebook result, marked with the group, and
// sees only their own grade; the teacher returns the work, which takes both grades away; then the other member hands
// in again, as attempt 2. Its own column, "QA Group Work Column", keeps spec 08's results out of it. It uses
// spec 08's class, subject, teacher and student, plus a second student of its own. Run it on its own: it reads
// production Firestore.

const TITLE = 'QA Group Work Pair Assignment';
const COLUMN_LABEL = 'QA Group Work Column';
const STUDENT_TWO_NAME = 'QaGroups StudentTwo';
const STUDENT_TWO_EMAIL = qaEmail('groups.student2');
const DUE_IN_DAYS = 9;

test.describe.configure({ mode: 'serial' });

async function asTeacher(page: Page) {
  await login(page, { institutionLabel: INSTITUTION_NAME!, email: TEACHER_EMAIL!, password: TEACHER_PASSWORD! });
  await dismissTourIfPresent(page);
}

async function asStudentTwo(page: Page) {
  await login(page, { institutionLabel: INSTITUTION_NAME!, email: STUDENT_TWO_EMAIL, password: FIXTURE_PASSWORDS.Student });
  await ensurePastChangePassword(page, FIXTURE_PASSWORDS.Student);
  await dismissTourIfPresent(page);
}

async function openPage(page: Page, assignmentId: string) {
  await page.goto(`/dashboard/list/assignments/${assignmentId}`);
  await dismissTourIfPresent(page);
}

test('a pair hands in once, is graded one by one, and the return reopens it for both', async ({ page, context }) => {
  test.skip(
    !INSTITUTION_NAME || !ADMIN_EMAIL || !TEACHER_EMAIL || !STUDENT_EMAIL,
    'QA_INSTITUTION_NAME / QA_ADMIN_* / QA_TEACHER_* / QA_ASSIGNMENTS_STUDENT_* missing from .env.qa',
  );
  test.skip(!HAS_ADMIN_SDK, 'Needs scripts/service-account.json: the results are checked in Firestore');
  test.setTimeout(8 * 60_000);
  await forceLiveData(context);
  await deleteGroupAssignments(TITLE);

  await test.step('fixtures: the second student and the column', async () => {
    await login(page, { institutionLabel: INSTITUTION_NAME!, email: ADMIN_EMAIL!, password: ADMIN_PASSWORD! });
    await dismissTourIfPresent(page);
    await ensureUserExists(page, { name: STUDENT_TWO_NAME, email: STUDENT_TWO_EMAIL, roleLabel: 'Student', className: CLASS_A_NAME });
    await logout(page);
    await asTeacher(page);
    if (!(await findGradebookColumn(COLUMN_LABEL))) await ensureGradebookColumn(page, { label: COLUMN_LABEL, maxScore: 100, weight: 10 });
  });

  const columnId = (await findGradebookColumn(COLUMN_LABEL))!;
  const [one, two] = await Promise.all([uidByEmail(STUDENT_EMAIL!), uidByEmail(STUDENT_TWO_EMAIL)]);
  let assignmentId = '';
  let groupId = '';

  await test.step('the teacher makes the group assignment and puts the pair in Group 1', async () => {
    assignmentId = await createGroupAssignment(page, { title: TITLE, columnId, dueDateOffsetDays: DUE_IN_DAYS });
    await putInGroupOne(page, assignmentId, [STUDENT_NAME, STUDENT_TWO_NAME]);
    groupId = (await groupOf(assignmentId, 'Group 1')).groupId;
    await logout(page);
  });

  await test.step('student one hands in for the group', async () => {
    await loginAsAssignmentsStudent(page);
    await openPage(page, assignmentId);
    await expect(page.getByText('Group 1').first()).toBeVisible({ timeout: 20_000 });
    await handIn(page, [TINY_PNG]);
    await expect.poll(async () => (await groupSubmission(assignmentId, groupId))?.status, { timeout: 30_000 }).toBe('submitted');
    await logout(page);
  });

  await test.step('the teacher grades each member, and the row lists both grades', async () => {
    await asTeacher(page);
    await openPage(page, assignmentId);
    const row = page.locator('li').filter({ hasText: 'Submitted by' }).filter({ hasText: 'Group 1' }).first();
    await row.getByRole('button', { name: 'Grade', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Individual: a grade each')).toBeChecked({ timeout: 15_000 });
    await dialog.getByRole('group', { name: STUDENT_NAME }).getByLabel('Score', { exact: true }).fill('72');
    await dialog.getByRole('group', { name: STUDENT_TWO_NAME }).getByLabel('Score', { exact: true }).fill('80');
    await dialog.getByRole('button', { name: 'Save Grade' }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await expect(row).toContainText(`${STUDENT_NAME}: 72 / 100`, { timeout: 20_000 });
    await expect(row).toContainText(`${STUDENT_TWO_NAME}: 80 / 100`);
  });

  await test.step('Firestore: one result each, in the column and marked with the group, and each own grade', async () => {
    const results = await resultsOf(assignmentId);
    expect(results).toHaveLength(2);
    const byStudent = Object.fromEntries(results.map((r) => [r.studentId, r]));
    expect(byStudent[one]).toMatchObject({ score: 72, columnId, groupId });
    expect(byStudent[two]).toMatchObject({ score: 80, columnId, groupId });
    expect(await memberGrades(assignmentId, groupId)).toEqual({ [one]: 72, [two]: 80 });
    const g = await groupSubmission(assignmentId, groupId);
    expect(g).toMatchObject({ status: 'graded', gradeMode: 'individual' });
    expect(g?.grade).toBeUndefined();
    await logout(page);
  });

  await test.step('each member sees only their own grade', async () => {
    await loginAsAssignmentsStudent(page);
    await openPage(page, assignmentId);
    await expect(page.getByText('Grade: 72 / 100')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Grade: 80 / 100')).toHaveCount(0);
    await logout(page);
    await asStudentTwo(page);
    await openPage(page, assignmentId);
    await expect(page.getByText('Grade: 80 / 100')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Grade: 72 / 100')).toHaveCount(0);
    await logout(page);
  });

  await test.step('the teacher returns the work: both results and own grades go', async () => {
    await asTeacher(page);
    await openPage(page, assignmentId);
    const row = page.locator('li').filter({ hasText: 'Submitted by' }).filter({ hasText: 'Group 1' }).first();
    await row.getByRole('button', { name: 'Re-grade', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Return for resubmission' }).click();
    await dialog.getByRole('button', { name: 'Confirm return' }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await expect.poll(async () => (await groupSubmission(assignmentId, groupId))?.status, { timeout: 30_000 }).toBe('returned');
    expect(await resultsOf(assignmentId)).toHaveLength(0);
    expect(await memberGrades(assignmentId, groupId)).toEqual({});
    await logout(page);
  });

  await test.step('student two hands in again, as attempt 2', async () => {
    await asStudentTwo(page);
    await openPage(page, assignmentId);
    await handIn(page, [TINY_PNG]);
    await expect
      .poll(async () => {
        const g = await groupSubmission(assignmentId, groupId);
        return [g?.status, g?.currentAttemptNumber, g?.submittedBy];
      }, { timeout: 30_000 })
      .toEqual(['submitted', 2, two]);
    await logout(page);
  });

  await test.step('clean-up: the assignment, its set and its results', async () => {
    await deleteGroupAssignments(TITLE);
    expect(await resultsOf(assignmentId)).toHaveLength(0);
  });
});
