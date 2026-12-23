import { execFileSync } from "node:child_process";
import process from "node:process";
import { test, expect } from "@playwright/test";
import { initializeApp as initClientApp, deleteApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { dismissTourIfPresent, forceLiveData, login, logout } from "./helpers";
import { HAS_ADMIN_SDK, db, institutionId } from "./lesson-notes-support";
import { qaEmail } from "./qa-names";

// Forgot password, end to end (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, section 21.3; PRs B
// and C1). Against the production project, so run this spec on its own. For the run only, it opens the QA institution's
// forgot-password switch with the Admin SDK (the QA school has no change template, so the page's Open button would be
// refused, D15) and creates a throwaway student; afterAll puts the switch back and deletes the student, its users
// document, the requests and the run's audit entries. No email is sent: the QA admin approves on the Password requests
// page while Firebase's sendOobCode call is intercepted, and the change link is made with the Admin SDK in a separate
// process (e2e/tools/auth-admin.mjs).

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME!;
const ADMIN = {
  email: process.env.QA_ADMIN_EMAIL!,
  password: process.env.QA_ADMIN_PASSWORD!,
};
// An address with no account, for the reject case.
const NOBODY = qaEmail("forgot.password.nobody").toLowerCase();
const RUN_STARTED = new Date().toISOString();
const STUDENT = {
  email: qaEmail("forgot.password.student"),
  firstPassword: "QaForgot1first",
  newPassword: "QaForgot2changed",
};

let iid = "";
let uid = "";
let switchBefore: unknown = undefined;

function authAdmin(...args: string[]): string {
  return execFileSync(process.execPath, ["e2e/tools/auth-admin.mjs", ...args], {
    encoding: "utf8",
    timeout: 60_000,
  });
}

// The page writes the request under the lower-cased address, whatever QA_EMAIL_PREFIX looks like.
const requestDoc = (email = STUDENT.email.toLowerCase()) =>
  db().doc(`institutions/${iid}/password_requests/${email}`);

test.describe.configure({ mode: "serial" });
test.skip(!HAS_ADMIN_SDK, "scripts/service-account.json is required");
test.skip(
  !ADMIN.email || !ADMIN.password,
  "QA_ADMIN_EMAIL / QA_ADMIN_PASSWORD missing from .env.qa",
);

test.beforeAll(async () => {
  iid = await institutionId();
  const directory = db().doc(`registration_directory/${iid}`);
  switchBefore = (await directory.get()).get("forgotPasswordOpen");
  await directory.set({ forgotPasswordOpen: true }, { merge: true });

  // A fresh login account for this run only (a stale one from a crashed run is removed first).
  authAdmin("delete", STUDENT.email);
  const app = initClientApp(
    {
      apiKey: process.env.VITE_FIREBASE_API_KEY,
      authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.VITE_FIREBASE_PROJECT_ID,
      appId: process.env.VITE_FIREBASE_APP_ID,
    },
    `forgot-${Date.now()}`,
  );
  try {
    uid = (
      await createUserWithEmailAndPassword(
        getAuth(app),
        STUDENT.email,
        STUDENT.firstPassword,
      )
    ).user.uid;
  } finally {
    await deleteApp(app).catch(() => undefined);
  }
  await db().collection("users").doc(uid).set({
    uid,
    firstName: "QA",
    lastName: "Forgot",
    name: "QA Forgot",
    // Lower case, as the app stores it at creation: the page finds the account by this address.
    email: STUDENT.email.toLowerCase(),
    phone: "",
    role: "student",
    institutionId: iid,
    status: "active",
    mustChangePassword: false,
    createdAt: AdminTimestamp.now(),
  });
  await requestDoc().delete();
  await requestDoc(NOBODY).delete();
});

test.afterAll(async () => {
  if (!iid) return;
  const directory = db().doc(`registration_directory/${iid}`);
  await directory.set(
    { forgotPasswordOpen: switchBefore === true },
    { merge: true },
  );
  for (const email of [STUDENT.email.toLowerCase(), NOBODY])
    await requestDoc(email)
      .delete()
      .catch(() => undefined);
  // The approval's and the rejection's audit entries from this run.
  const audit = await db()
    .collection(`institutions/${iid}/audit_log`)
    .where("eventType", "in", [
      "password_change_link_sent",
      "password_change_request_rejected",
    ])
    .orderBy("timestamp", "desc")
    .limit(20)
    .get();
  await Promise.all(
    audit.docs
      .filter((d) => String(d.get("timestamp")) >= RUN_STARTED)
      .map((d) => d.ref.delete()),
  );
  if (uid) {
    const activity = await db()
      .collection("users")
      .doc(uid)
      .collection("activity_log")
      .get();
    await Promise.all(activity.docs.map((d) => d.ref.delete()));
    await db().collection("users").doc(uid).delete();
  }
  authAdmin("delete", STUDENT.email);
});

test("a person asks for a change, follows the link, chooses a new password and signs in with it", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await forceLiveData(context);

  // Sign-in page → Forgot password? with the email carried along.
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page
    .getByLabel("Institution")
    .selectOption({ label: INSTITUTION_NAME });
  await page.getByLabel("Email Address").fill(STUDENT.email);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(new RegExp(`/password/forgot/${iid}$`));
  await expect(
    page.getByRole("heading", { name: "Forgot your password?" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email Address")).toHaveValue(STUDENT.email);

  await page.getByLabel(/Message to your administrator/).fill("QA run");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Send your request" }),
  ).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Before you continue" }),
  ).toBeVisible();
  const send = page.getByRole("button", { name: "Send request" });
  await expect(send).toBeDisabled();
  await page.getByLabel("I understand").check();
  await send.click();
  await expect(
    page.getByRole("heading", { name: "Request received" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).not.toContainText(STUDENT.email);

  await expect
    .poll(async () => (await requestDoc().get()).get("status"), {
      timeout: 15_000,
    })
    .toBe("requested");
  expect((await requestDoc().get()).get("note")).toBe("QA run");

  // Asking again straight away is refused by the rules, and the page says the same thing anyway.
  await page.goto(`/password/forgot/${iid}`);
  await page.getByLabel("Email Address").fill(STUDENT.email);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("I understand").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(
    page.getByRole("heading", { name: "Request received" }),
  ).toBeVisible();
  expect((await requestDoc().get()).get("note")).toBe("QA run");

  // A second request, from an address with no account, for the reject case.
  await requestDoc(NOBODY).set({
    institutionId: iid,
    email: NOBODY,
    note: "",
    status: "requested",
    requestedAt: AdminTimestamp.now(),
  });

  // The QA admin approves on the Password requests page. Firebase's send is intercepted, so no email goes out.
  let sends = 0;
  await page.route("**/accounts:sendOobCode*", (route) => {
    sends += 1;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        kind: "identitytoolkit#GetOobConfirmationCodeResponse",
      }),
    });
  });
  await login(page, {
    institutionLabel: INSTITUTION_NAME,
    email: ADMIN.email,
    password: ADMIN.password,
  });
  await dismissTourIfPresent(page);

  // While the request waits, the Students list shows the badge under the student's name (D13).
  await page.goto("/dashboard/list/students");
  await dismissTourIfPresent(page);
  await page
    .getByRole("searchbox", { name: "Search by name" })
    .fill("QA Forgot");
  await expect(
    page.getByRole("row").filter({ hasText: "QA Forgot" }),
  ).toContainText("Password change requested", { timeout: 15_000 });

  await page.goto("/dashboard/admin/password-requests");
  await expect(
    page.getByRole("heading", { name: "Password requests" }),
  ).toBeVisible();
  await expect(
    page.getByText("Password requests from the login page:"),
  ).toContainText("Open");

  const studentRow = page
    .getByRole("listitem")
    .filter({ hasText: STUDENT.email.toLowerCase() });
  await expect(studentRow).toContainText("QA Forgot");
  await expect(studentRow).toContainText("QA run");
  await studentRow.getByRole("button", { name: "Approve" }).click();
  const approve = page.getByRole("dialog", {
    name: /Approve password change for QA Forgot/,
  });
  const approveButton = approve.getByRole("button", {
    name: "Approve and send link",
  });
  await expect(approveButton).toBeDisabled();
  await approve
    .getByLabel(
      "I have checked that this request comes from the account holder.",
    )
    .check();
  await approve.getByLabel("Phone").check();
  await approveButton.click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Approved. Firebase is emailing QA Forgot" }),
  ).toBeVisible();
  expect(sends).toBe(1);
  const approved = (await requestDoc().get()).data()!;
  expect(approved).toMatchObject({
    status: "approved",
    targetUid: uid,
    targetRole: "student",
    verifiedMethod: "phone",
  });
  expect(approved.linkSentAt).toBeTruthy();

  // Resend waits 5 minutes.
  await page.getByRole("button", { name: "Link sent" }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: STUDENT.email.toLowerCase() })
      .getByRole("button", { name: "Resend link" }),
  ).toBeDisabled();

  // The request with no account can only be rejected, and nothing is emailed.
  await page.getByRole("button", { name: "Waiting" }).click();
  const nobodyRow = page.getByRole("listitem").filter({ hasText: NOBODY });
  await expect(nobodyRow).toContainText("No account with this address");
  await expect(nobodyRow.getByRole("button", { name: "Approve" })).toHaveCount(
    0,
  );
  await nobodyRow.getByRole("button", { name: "Reject" }).click();
  const reject = page.getByRole("dialog", { name: "Reject this request?" });
  await reject.getByLabel("Reason").selectOption("No matching account");
  await reject.getByRole("button", { name: "Reject request" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Request rejected. Nothing was emailed." }),
  ).toBeVisible();
  expect((await requestDoc(NOBODY).get()).get("status")).toBe("rejected");
  expect(sends).toBe(1);
  await logout(page);
  // Let the sign-out's own redirect finish before opening the link, or the two navigations collide.
  await expect(
    page.getByRole("button", { name: "Sign In", exact: true }),
  ).toBeVisible({ timeout: 15_000 });

  // The change link, made by the Admin SDK and opened on this server instead of production.
  const origin = new URL(page.url()).origin;
  const firebaseLink = new URL(
    authAdmin("link", STUDENT.email, `${origin}/login/${iid}`).trim(),
  );
  const local = `${origin}/password/change${firebaseLink.search}`;
  await page.goto(local);
  await expect(
    page.getByText(`Change the password for ${STUDENT.email}?`),
  ).toBeVisible();
  expect(new URL(page.url()).search).toBe("");

  await page
    .getByRole("button", { name: "Yes, choose a new password" })
    .click();
  await page
    .getByLabel("New Password", { exact: true })
    .fill(STUDENT.newPassword);
  await page
    .getByLabel("Confirm New Password", { exact: true })
    .fill(STUDENT.newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(
    page.getByRole("heading", { name: "Your password has been changed" }),
  ).toBeVisible();
  await expect
    .poll(async () => (await requestDoc().get()).get("status"), {
      timeout: 15_000,
    })
    .toBe("changed");

  // The same link again has been used up.
  await page.goto(local);
  await expect(
    page.getByText("This link has expired or has already been used."),
  ).toBeVisible();

  // Back to sign-in with the school picked, and the new password works.
  await page.getByRole("link", { name: "Go to sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`/login/${iid}$`));
  await login(page, {
    institutionLabel: INSTITUTION_NAME,
    email: STUDENT.email,
    password: STUDENT.newPassword,
  });
  await expect(page).toHaveURL(/\/dashboard/);

  // That sign-in writes "Changed password" to My activity once and stamps the request (D18).
  await expect
    .poll(async () => (await requestDoc().get()).get("activityLoggedAt"), {
      timeout: 15_000,
    })
    .toBeTruthy();
  const entries = await db()
    .collection("users")
    .doc(uid)
    .collection("activity_log")
    .where("eventType", "==", "password_change")
    .get();
  expect(entries.size).toBe(1);
});

test("a school that has not turned requests on shows the closed message", async ({
  page,
  context,
}) => {
  await forceLiveData(context);
  await page.goto("/password/forgot/no-such-school");
  await expect(
    page.getByText("Your school has not turned on password requests."),
  ).toBeVisible();
  await expect(page.getByLabel("Email Address")).toHaveCount(0);
});
