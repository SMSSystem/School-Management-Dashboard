import { expect, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { dismissTourIfPresent } from './helpers';
import { TERM_NAME } from './qa-names';
import { CLASS_A_NAME, INSTITUTION_NAME, SUBJECT_NAME } from './assignments-workflow-support';

// Helpers for 36-group-work-pair.spec.ts (GROUP_WORK_SPEC.md section 18, PR W3b2): the assignment form with Group
// assignment ticked, the one-off set's editor, and the Admin SDK reads that check what the app wrote: the group's
// submission, its members' own grades and their Gradebook results. The service account is required: without it the
// spec skips, because nothing on the page shows the results' group fields.

const SERVICE_ACCOUNT_PATH = 'scripts/service-account.json';
export const HAS_ADMIN_SDK = existsSync(SERVICE_ACCOUNT_PATH);
if (HAS_ADMIN_SDK && getApps().length === 0) {
  initializeApp({ credential: cert(JSON.parse(readFileSync(SERVICE_ACCOUNT_PATH, 'utf8'))) });
}
const db = () => getFirestore();

async function institution() {
  const snap = await db().collection('institutions').where('name', '==', INSTITUTION_NAME).limit(1).get();
  return snap.docs[0].ref;
}

export async function uidByEmail(email: string): Promise<string> {
  const snap = await db().collection('users').where('email', '==', email).limit(1).get();
  return snap.docs[0].id;
}

/** The assignment with this title, if there is one. */
export async function assignmentIdByTitle(title: string): Promise<string | null> {
  const snap = await (await institution()).collection('assignments').where('title', '==', title).limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

/**
 * Deletes every assignment with this title, as the app's own delete does (assignmentDelete.ts): its students' and
 * groups' upload bytes off the space counters, everything under it, its results, and a set made for it alone.
 */
export async function deleteGroupAssignments(title: string): Promise<void> {
  const inst = await institution();
  for (const a of (await inst.collection('assignments').where('title', '==', title).get()).docs) {
    let bytes = 0;
    for (const name of ['submissions', 'groupSubmissions']) {
      for (const sub of await a.ref.collection(name).listDocuments()) {
        for (const upload of (await sub.collection('uploads').get()).docs) bytes += Number(upload.data().totalBytes ?? 0);
      }
    }
    if (bytes > 0) {
      const change = { bytes: FieldValue.increment(-bytes), lastUploadPath: 'e2e-cleanup', updatedAt: FieldValue.serverTimestamp() };
      await inst.collection('usage').doc('submissionFiles').set(change, { merge: true });
      await db().collection('usage').doc('submissionFiles').set(change, { merge: true });
    }
    const results = await inst.collection('results').where('assignmentId', '==', a.id).get();
    await Promise.all(results.docs.map((r) => r.ref.delete()));
    const setId = a.data().groupWork?.setId as string | undefined;
    if (setId) {
      const set = await inst.collection('groupSets').doc(setId).get();
      if (set.exists && set.data()?.kind === 'assignment') await db().recursiveDelete(set.ref);
    }
    await db().recursiveDelete(a.ref);
  }
}

/** The assignment's one-off set and the id of its group with this name. */
export async function groupOf(assignmentId: string, groupName: string): Promise<{ setId: string; groupId: string }> {
  const inst = await institution();
  const a = await inst.collection('assignments').doc(assignmentId).get();
  const setId = a.data()?.groupWork?.setId as string;
  const set = await inst.collection('groupSets').doc(setId).get();
  const group = ((set.data()?.groups ?? []) as { id: string; name: string }[]).find((g) => g.name === groupName);
  if (!group) throw new Error(`No "${groupName}" in the set ${setId}`);
  return { setId, groupId: group.id };
}

/** The group's submission, or null when it hasn't handed in. */
export async function groupSubmission(assignmentId: string, groupId: string): Promise<Record<string, unknown> | null> {
  const inst = await institution();
  const snap = await inst.collection('assignments').doc(assignmentId).collection('groupSubmissions').doc(groupId).get();
  return snap.exists ? (snap.data() ?? null) : null;
}

/** Each member's own grade on the group (Individual mode), by member. */
export async function memberGrades(assignmentId: string, groupId: string): Promise<Record<string, number>> {
  const inst = await institution();
  const snap = await inst
    .collection('assignments').doc(assignmentId)
    .collection('groupSubmissions').doc(groupId)
    .collection('memberGrades').get();
  return Object.fromEntries(snap.docs.map((d) => [d.id, Number(d.data().grade)]));
}

/** The assignment's Gradebook results: each one's student, score, column and group. */
export async function resultsOf(assignmentId: string): Promise<{ studentId: string; score: number; columnId: string; groupId: string }[]> {
  const inst = await institution();
  const snap = await inst.collection('results').where('assignmentId', '==', assignmentId).get();
  return snap.docs.map((d) => {
    const r = d.data();
    return { studentId: r.studentId, score: Number(r.score), columnId: r.gradebookColumnId, groupId: r.groupId };
  });
}

/** Today plus `offsetDays`, in Jamaica (UTC-5 all year), as the form's date fields take it. */
function isoDate(offsetDays: number): string {
  const d = new Date(Date.now() - 5 * 60 * 60 * 1000);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/**
 * A teacher creates a group assignment in the Gradebook, with a new set for it alone and the default grade
 * Individual, then lands on its page.
 */
export async function createGroupAssignment(page: Page, opts: { title: string; columnId: string; dueDateOffsetDays: number }) {
  await page.goto('/dashboard/list/assignments');
  await dismissTourIfPresent(page);
  await page.getByRole('button', { name: 'Add new assignment' }).click();
  await expect(page.locator('input[name="title"]')).toBeVisible({ timeout: 10_000 });
  await page.locator('input[name="title"]').fill(opts.title);
  await page.locator('select[name="termId"]').selectOption({ label: TERM_NAME });
  await page.locator('select[name="subjectId"]').selectOption({ label: SUBJECT_NAME });
  await page.locator('select[name="classId"]').selectOption({ label: CLASS_A_NAME });
  await page.locator('input[name="dueDate"]').fill(isoDate(opts.dueDateOffsetDays));
  await page.locator('select[name="status"]').selectOption({ label: 'Published' });
  await page.locator('select[name="gradingMode"]').selectOption({ label: 'Add to Gradebook' });
  const column = page.locator('select[name="gradebookColumnId"]');
  await expect(column).toBeEnabled({ timeout: 10_000 });
  await column.selectOption({ value: opts.columnId });
  await page.getByLabel('Group assignment').check();
  const set = page.locator('#groupSetId');
  await expect(set).toBeEnabled({ timeout: 10_000 });
  await set.selectOption({ label: 'New set for this assignment only' });
  await page.getByLabel('Individual: a grade for each member').check();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.locator('h1', { hasText: 'Create a new assignment' })).toHaveCount(0, { timeout: 15_000 });
  let id: string | null = null;
  await expect.poll(async () => (id = await assignmentIdByTitle(opts.title)), { timeout: 30_000 }).not.toBeNull();
  return id!;
}

/** On the assignment's set editor (Set up groups), puts these students into a new Group 1 and saves. */
export async function putInGroupOne(page: Page, assignmentId: string, studentNames: readonly string[]) {
  await page.goto(`/dashboard/list/assignments/${assignmentId}`);
  await dismissTourIfPresent(page);
  await page.getByRole('link', { name: 'Set up groups' }).click();
  await page.waitForURL(/\/dashboard\/list\/student-groups\/[^/]+$/, { timeout: 15_000 });
  await dismissTourIfPresent(page);
  await page.getByRole('button', { name: 'Add group' }).click();
  for (const name of studentNames) {
    await page.getByLabel(`Move ${name} to`).selectOption({ label: 'Group 1' });
  }
  await page.getByRole('button', { name: 'Save groups' }).click();
  await expect(page.getByText(/Saved \d/)).toBeVisible({ timeout: 20_000 });
}

/** A 1×1 PNG to hand in. */
export const TINY_PNG = {
  name: 'group-work.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
};
