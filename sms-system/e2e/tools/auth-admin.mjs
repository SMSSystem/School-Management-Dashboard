// Firebase Admin Auth calls for e2e/35-forgot-password.spec.ts. They run in their own node process because
// firebase-admin/auth's jwks-rsa dependency breaks Playwright's test loader (see e2e/lesson-notes-support.ts).
//
//   node e2e/tools/auth-admin.mjs link <email> <continue url>   prints a password-change link (sends no email)
//   node e2e/tools/auth-admin.mjs delete <email>                deletes the login account, if there is one
//
// Uses scripts/service-account.json, like the other e2e Admin SDK helpers. Prints nothing else, so the spec can read
// the link from stdout.

import { readFileSync } from "node:fs";
import process from "node:process";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [command, email, continueUrl] = process.argv.slice(2);

initializeApp({
  credential: cert(
    JSON.parse(readFileSync("scripts/service-account.json", "utf8")),
  ),
});
const auth = getAuth();

if (command === "link" && email && continueUrl) {
  process.stdout.write(
    await auth.generatePasswordResetLink(email, { url: continueUrl }),
  );
} else if (command === "delete" && email) {
  try {
    await auth.deleteUser((await auth.getUserByEmail(email)).uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
  }
} else {
  process.stderr.write(
    "Usage: node e2e/tools/auth-admin.mjs link <email> <continue url> | delete <email>\n",
  );
  process.exit(2);
}
