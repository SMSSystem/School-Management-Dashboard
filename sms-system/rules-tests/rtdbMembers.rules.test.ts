import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { get, ref, remove, set, type Database } from "firebase/database";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { memberPath, memberRecord } from "@/lib/membershipLogic";

// The Realtime Database membership records (members/{uid}), run against the database emulator (`npm run test:rules`).
// They gate large files, so only a trusted account may write one: a school admin for their own school, or a platform
// admin. No account may write its own.

const INST = "inst1";
const OTHER_INST = "inst2";

let env: RulesTestEnvironment;
const as = (uid: string): Database =>
  env.authenticatedContext(uid).database() as unknown as Database;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-sms-rules",
    database: { rules: readFileSync("database.rules.json", "utf8") },
  });
});
afterAll(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database() as unknown as Database;
    await set(ref(db, memberPath("admin")), memberRecord(INST, true));
    await set(
      ref(db, memberPath("otherAdmin")),
      memberRecord(OTHER_INST, true),
    );
    await set(ref(db, memberPath("platform")), memberRecord("*", true));
    await set(ref(db, memberPath("teacher")), memberRecord(INST, false));
    await set(
      ref(db, memberPath("otherStudent")),
      memberRecord(OTHER_INST, false),
    );
  });
});

describe("members: who may write", () => {
  it("refuse an account writing or removing its own record", async () => {
    await assertFails(
      set(
        ref(as("newcomer"), memberPath("newcomer")),
        memberRecord(INST, false),
      ),
    );
    await assertFails(
      set(ref(as("teacher"), memberPath("teacher")), memberRecord(INST, true)),
    );
    await assertFails(remove(ref(as("admin"), memberPath("admin"))));
  });

  it("refuse a member who is not an admin", async () => {
    await assertFails(
      set(
        ref(as("teacher"), memberPath("newcomer")),
        memberRecord(INST, false),
      ),
    );
  });

  it("let a school admin add, change and remove members of their own school", async () => {
    const admin = as("admin");
    await assertSucceeds(
      set(ref(admin, memberPath("newcomer")), memberRecord(INST, false)),
    );
    await assertSucceeds(
      set(ref(admin, memberPath("newcomer")), memberRecord(INST, true)),
    );
    await assertSucceeds(remove(ref(admin, memberPath("newcomer"))));
    await assertSucceeds(remove(ref(admin, memberPath("teacher"))));
  });

  it("refuse a school admin touching another school's members, or moving one between schools", async () => {
    const admin = as("admin");
    await assertFails(
      set(ref(admin, memberPath("newcomer")), memberRecord(OTHER_INST, false)),
    );
    await assertFails(remove(ref(admin, memberPath("otherStudent"))));
    await assertFails(
      set(ref(admin, memberPath("otherStudent")), memberRecord(INST, false)),
    );
    await assertFails(
      set(ref(admin, memberPath("teacher")), memberRecord(OTHER_INST, false)),
    );
    await assertFails(
      set(ref(admin, memberPath("newcomer")), memberRecord("*", true)),
    );
  });

  it("let a platform admin write any school's members", async () => {
    const platform = as("platform");
    await assertSucceeds(
      set(
        ref(platform, memberPath("newcomer")),
        memberRecord(OTHER_INST, true),
      ),
    );
    await assertSucceeds(remove(ref(platform, memberPath("teacher"))));
  });

  it("refuse a record with extra fields, an admin flag other than true, or no school", async () => {
    const admin = as("admin");
    await assertFails(
      set(ref(admin, memberPath("newcomer")), {
        institutionId: INST,
        role: "teacher",
      }),
    );
    await assertFails(
      set(ref(admin, memberPath("newcomer")), {
        institutionId: INST,
        admin: false,
      }),
    );
    await assertFails(set(ref(admin, memberPath("newcomer")), { admin: true }));
  });
});

describe("members: who may read", () => {
  it("let an account read its own record, and its school's admins read it", async () => {
    await assertSucceeds(get(ref(as("teacher"), memberPath("teacher"))));
    await assertSucceeds(get(ref(as("admin"), memberPath("teacher"))));
    await assertSucceeds(get(ref(as("platform"), memberPath("teacher"))));
  });

  it("refuse anyone else", async () => {
    await assertFails(get(ref(as("teacher"), memberPath("admin"))));
    await assertFails(get(ref(as("otherAdmin"), memberPath("teacher"))));
    await assertFails(get(ref(as("stranger"), memberPath("teacher"))));
    await assertFails(get(ref(as("admin"), "members")));
  });
});
