import { execFileSync } from "node:child_process";
import process from "node:process";
import { test, expect } from "@playwright/test";
import { initializeApp as initClientApp, deleteApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import { forceLiveData, login } from "./helpers";
import { HAS_ADMIN_SDK, db, institutionId } from "./lesson-notes-support";
import { qaEmail } from "./qa-names";

// Forgot password, the signed-out half (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, section 21.3;
// PR B). Against the production project, so run this spec on its own. For the run only, it opens the QA institution's
// forgot-password switch and creates a throwaway student; afterAll puts the switch back and deletes the student, its
// users document and its request. No email is sent: the change link is made with the Admin SDK in a separate process
// (e2e/tools/auth-admin.mjs). The administrator's approval arrives in PR C; until then the spec marks the request
// approved with the Admin SDK.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME!;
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
const requestDoc = () =>
  db().doc(
    `institutions/${iid}/password_requests/${STUDENT.email.toLowerCase()}`,
  );

test.describe.configure({ mode: "serial" });
test.skip(!HAS_ADMIN_SDK, "scripts/service-account.json is required");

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
    email: STUDENT.email,
    phone: "",
    role: "student",
    institutionId: iid,
    status: "active",
    mustChangePassword: false,
    createdAt: AdminTimestamp.now(),
  });
  await requestDoc().delete();
});

test.afterAll(async () => {
  if (!iid) return;
  const directory = db().doc(`registration_directory/${iid}`);
  await directory.set(
    { forgotPasswordOpen: switchBefore === true },
    { merge: true },
  );
  await requestDoc()
    .delete()
    .catch(() => undefined);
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
  await page.getByRole("button", { name: "Login", exact: true }).click();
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

  // The approval (PR C), done here with the Admin SDK.
  await requestDoc().update({ status: "approved", targetUid: uid });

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
