import { test, expect, type Page } from "@playwright/test";
import { dismissTourIfPresent, forceLiveData, login, logout } from "./helpers";
import {
  HAS_ADMIN_SDK,
  db,
  institutionId,
  snapshotUser,
  userByEmail,
} from "./lesson-notes-support";

// Session changes on the subject register (SESSION_CHANGES_SPEC.md section 15, PR SC-C2), against the QA institution:
// the admin postpones a session of a QA subject that meets every school day to TBD, sees it muted with the TBD count,
// undoes it from the TBD list, cancels a session and undoes that, and moves one to this week's Saturday. A daily
// subject of its own is seeded through the Admin SDK, so the week always has sessions, and removed afterwards with
// its session changes. Run it on its own, only on the owner's word: it reads and writes production Firestore.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME;
const SUBJECT_NAME = "QA Session Changes Subject";
const REASON = "QA session change";
const fixtures = { iid: "", subjectId: "", className: "" };

const col = (name: string) =>
  db().collection("institutions").doc(fixtures.iid).collection(name);

test.describe.configure({ mode: "serial" });

// The dev server starts in mock mode, where the Subject Register shows only its demo notice; every test needs live data.
test.beforeEach(async ({ context }) => {
  await forceLiveData(context);
});

test.beforeAll(async () => {
  test.skip(!HAS_ADMIN_SDK, "scripts/service-account.json is required");
  test.skip(!INSTITUTION_NAME, "QA_INSTITUTION_NAME missing from .env.qa");
  fixtures.iid = await institutionId();
  const student = await userByEmail(process.env.QA_ASSIGNMENTS_STUDENT_EMAIL!);
  const classId = (await snapshotUser(student.uid)).classId as string;
  fixtures.className =
    ((await col("classes").doc(classId).get()).data()?.name as string) ?? "";
  const subject = col("subjects").doc();
  await subject.set({
    name: SUBJECT_NAME,
    description: "QA fixture",
    institutionId: fixtures.iid,
    classScope: "institution",
    classIds: [],
    classNames: [],
    teacherIds: [],
    teacherNames: [],
    cwWeight: 40,
    examWeight: 60,
    frequency: "daily",
    sessionDayOfWeek: [1, 2, 3, 4, 5],
    createdAt: new Date(),
    createdBy: "qa-session-changes",
    updatedAt: new Date(),
    updatedBy: "qa-session-changes",
  });
  fixtures.subjectId = subject.id;
});

test.afterAll(async () => {
  if (!HAS_ADMIN_SDK || !fixtures.iid || !fixtures.subjectId) return;
  const changes = await col("sessionChanges")
    .where("subjectId", "==", fixtures.subjectId)
    .get();
  await Promise.all(changes.docs.map((d) => d.ref.delete()));
  await col("subjects")
    .doc(fixtures.subjectId)
    .delete()
    .catch(() => undefined);
});

async function openRegister(page: Page) {
  await login(page, {
    institutionLabel: INSTITUTION_NAME!,
    email: process.env.QA_ADMIN_EMAIL!,
    password: process.env.QA_ADMIN_PASSWORD!,
  });
  await dismissTourIfPresent(page);
  await page.goto("/dashboard/attendance/subject");
  await page
    .locator("select", { hasText: "Select a subject…" })
    .selectOption({ label: SUBJECT_NAME });
  const classSelect = page.locator("select", { hasText: "Select a class…" });
  if ((await classSelect.count()) > 0)
    await classSelect.selectOption({ label: fixtures.className });
  // Out of term (a break, a holiday week) the register has no sessions: skip rather than fail.
  const rows = page.locator("tbody tr").first();
  const empty = page.getByText(/No sessions scheduled for this week|outside/);
  await expect(rows.or(empty).first()).toBeVisible({ timeout: 20_000 });
  test.skip(
    !(await rows.isVisible()),
    "no sessions this week (outside a term)",
  );
}

async function saveDialog(page: Page, choice: RegExp, reason = true) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: choice }).check();
  if (reason)
    await dialog.getByRole("textbox", { name: /Reason/ }).fill(REASON);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
}

test("postpone to TBD, then undo it from the TBD list", async ({ page }) => {
  await openRegister(page);
  const change = page
    .getByRole("button", { name: /^Change the session on / })
    .first();
  test.skip(
    (await change.count()) === 0,
    "no session without a saved register this week",
  );
  await change.click();
  await saveDialog(page, /Postpone, new date/);
  await expect(page.getByText("Postponed · new date")).toBeVisible();
  await page
    .getByRole("button", { name: /1 session with new date to be determined/ })
    .click();
  await page
    .getByRole("button", { name: /^Change the session postponed from / })
    .click();
  await saveDialog(page, /Undo change/, false);
  await expect(page.getByText("Change undone.")).toBeVisible();
  await expect(page.getByText("Postponed · new date")).toHaveCount(0);
  await logout(page).catch(() => undefined);
});

test("cancel a session, then undo it from its muted column", async ({
  page,
}) => {
  await openRegister(page);
  const change = page
    .getByRole("button", { name: /^Change the session on / })
    .first();
  test.skip(
    (await change.count()) === 0,
    "no session without a saved register this week",
  );
  const label = (await change.getAttribute("aria-label")) ?? "";
  await change.click();
  await saveDialog(page, /Cancel session/);
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: label }).click();
  await saveDialog(page, /Undo change/, false);
  await expect(page.getByText("Cancelled", { exact: true })).toHaveCount(0);
  await logout(page).catch(() => undefined);
});

test("move a session to this week's Saturday, then undo it", async ({
  page,
}) => {
  await openRegister(page);
  const change = page
    .getByRole("button", { name: /^Change the session on / })
    .first();
  test.skip(
    (await change.count()) === 0,
    "no session without a saved register this week",
  );
  await change.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Move to a date/ }).check();
  const monday = await page.evaluate(() => {
    const now = new Date(Date.now() - 5 * 3_600_000); // Jamaica
    const day = (now.getUTCDay() + 6) % 7;
    return new Date(now.getTime() - day * 86_400_000)
      .toISOString()
      .slice(0, 10);
  });
  const saturday = new Date(`${monday}T12:00:00Z`);
  saturday.setUTCDate(saturday.getUTCDate() + 5);
  await dialog
    .getByLabel(/^New date for /)
    .first()
    .fill(saturday.toISOString().slice(0, 10));
  await dialog.getByRole("textbox", { name: /Reason/ }).fill(REASON);
  await dialog.getByRole("button", { name: "Save" }).click();
  const refused = dialog.getByRole("alert");
  if (await refused.isVisible({ timeout: 5_000 }).catch(() => false))
    test.skip(true, "Saturday is outside the block");
  await expect(dialog).toBeHidden({ timeout: 20_000 });
  await expect(page.getByText(/^Moved from /)).toBeVisible();
  await page
    .getByRole("button", { name: /^Change the session on / })
    .filter({ hasText: "Change session" })
    .last()
    .click();
  await saveDialog(page, /Undo change/, false);
  await expect(page.getByText(/^Moved from /)).toHaveCount(0);
  await logout(page).catch(() => undefined);
});
