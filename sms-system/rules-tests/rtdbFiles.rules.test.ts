import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  get,
  increment,
  ref,
  serverTimestamp,
  set,
  update,
  type Database,
} from "firebase/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildDeleteUpdate, buildPutUpdate } from "@/lib/blobStoreLogic";
import {
  buildDownloadCountUpdate,
  readerPath,
  schoolDownloadsPath,
  totalDownloadsPath,
  wireBytes,
} from "@/lib/downloadGate";

// The Realtime Database rules for large files and their counters (database.rules.json), run against the database
// emulator (`npm run test:rules`). The updates are built with the app's own helpers, so these test what the app sends.
// What they show: a counter moves only with a matching file change in the same write, and a download is counted only
// against a stored file's size, by its own account, within the hourly cap. Since R2 only members of the school (by their
// membership record, members/{uid}) may read, upload, delete or count its files.

const INST = "inst1";
const OTHER_INST = "inst2";
const KEY = "3b1ab39c-1c4e-4f0a-9d3e-0123456789ab";
const KEY2 = "7c2d4e5f-6a7b-4c8d-9e0f-abcdef012345";
const MONTH = new Date().toISOString().slice(0, 7);
const INST_COUNTER = `usage/institutions/${INST}/bytes`;
const TOTAL_COUNTER = "usage/total/bytes";
const SIZE = 3000;
const STEP = wireBytes(SIZE);
const DOC = {
  dataUrl: "data:application/pdf;base64,AAAA",
  mimeType: "application/pdf",
  size: SIZE,
};

let env: RulesTestEnvironment;
const dbs = new Map<string, Database>();
const as = (uid: string): Database => {
  let db = dbs.get(uid);
  if (!db) {
    db = env.authenticatedContext(uid).database() as unknown as Database;
    dbs.set(uid, db);
  }
  return db;
};

async function seed(values: Record<string, unknown>): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database() as unknown as Database;
    for (const [path, value] of Object.entries(values))
      await set(ref(db, path), value);
  });
}

async function read(path: string): Promise<unknown> {
  let value: unknown;
  await env.withSecurityRulesDisabled(async (ctx) => {
    value = (await get(ref(ctx.database() as unknown as Database, path))).val();
  });
  return value;
}

/** A stored file, seeded with the counters that count it. */
async function seedStoredFile(): Promise<void> {
  await seed({
    [`files/${INST}/${KEY}`]: {
      ...DOC,
      uploadedAt: Date.now() - 60_000,
      uploadedBy: "teacher",
    },
    [INST_COUNTER]: SIZE,
    [TOTAL_COUNTER]: SIZE,
  });
}

const putUpdate = (key: string, usage = { institution: 0, total: 0 }) =>
  buildPutUpdate({
    institutionId: INST,
    key,
    ...DOC,
    uploadedBy: "teacher",
    uploadedAt: serverTimestamp(),
    usage,
  });

const countUpdate = (
  uid: string,
  over: Partial<Parameters<typeof buildDownloadCountUpdate>[0]> = {},
) =>
  buildDownloadCountUpdate({
    month: MONTH,
    institutionId: INST,
    uid,
    key: KEY,
    step: STEP,
    prev: null,
    next: { reset: true, bytes: STEP },
    now: serverTimestamp(),
    increment: increment(STEP),
    ...over,
  });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-sms-rules",
    database: { rules: readFileSync("database.rules.json", "utf8") },
  });
});
afterAll(async () => {
  await env?.cleanup();
});
/** The accounts these tests act as, all members of INST unless a test removes them. */
const MEMBERS = ["teacher", "student", "anyone"];

beforeEach(async () => {
  await env.clearDatabase();
  await seed(
    Object.fromEntries(
      MEMBERS.map((uid) => [`members/${uid}`, { institutionId: INST }]),
    ),
  );
});

describe("storage counters", () => {
  it("accept an upload that writes the file, both counters and the change markers together", async () => {
    await assertSucceeds(update(ref(as("teacher")), putUpdate(KEY)));
    expect(await read(INST_COUNTER)).toBe(SIZE);
    expect(await read(TOTAL_COUNTER)).toBe(SIZE);
  });

  it("refuse a counter written on its own, to any value", async () => {
    await seedStoredFile();
    for (const value of [0, SIZE + 1, 200_000_000]) {
      await assertFails(set(ref(as("anyone"), INST_COUNTER), value));
    }
    for (const value of [0, 700_000_000]) {
      await assertFails(set(ref(as("anyone"), TOTAL_COUNTER), value));
    }
  });

  it("refuse a counter change whose marker names a file that is neither created nor deleted", async () => {
    await seedStoredFile();
    await assertFails(
      update(ref(as("anyone")), {
        [INST_COUNTER]: 0,
        [TOTAL_COUNTER]: 0,
        [`usage/changes/${INST}`]: { key: KEY, at: serverTimestamp() },
        "usage/totalChange": {
          institutionId: INST,
          key: KEY,
          at: serverTimestamp(),
        },
      }),
    );
  });

  it("refuse a counter write that reuses a marker left by an earlier upload", async () => {
    await assertSucceeds(update(ref(as("teacher")), putUpdate(KEY)));
    await assertFails(set(ref(as("anyone"), INST_COUNTER), 0));
    await assertFails(set(ref(as("anyone"), TOTAL_COUNTER), 0));
  });

  it("refuse an upload whose counters move by anything but its size", async () => {
    const wrong = { ...putUpdate(KEY), [INST_COUNTER]: 1, [TOTAL_COUNTER]: 1 };
    await assertFails(update(ref(as("teacher")), wrong));
  });

  it("accept a delete that lowers both counters and names the file", async () => {
    await seedStoredFile();
    await assertSucceeds(
      update(
        ref(as("teacher")),
        buildDeleteUpdate({
          institutionId: INST,
          key: KEY,
          size: SIZE,
          usage: { institution: SIZE, total: SIZE },
          at: serverTimestamp(),
        }),
      ),
    );
    expect(await read(`files/${INST}/${KEY}`)).toBeNull();
    expect(await read(INST_COUNTER)).toBe(0);
  });

  it("refuse two files in one write, which would count only one of them", async () => {
    const twoFiles = {
      ...putUpdate(KEY),
      [`files/${INST}/${KEY2}`]: {
        ...DOC,
        uploadedAt: serverTimestamp(),
        uploadedBy: "teacher",
      },
    };
    await assertFails(update(ref(as("teacher")), twoFiles));
  });

  it("refuse a file whose change markers name another file", async () => {
    const u = putUpdate(KEY);
    u[`usage/changes/${INST}`] = { key: KEY2, at: serverTimestamp() };
    u["usage/totalChange"] = {
      institutionId: INST,
      key: KEY2,
      at: serverTimestamp(),
    };
    await assertFails(update(ref(as("teacher")), u));
  });

  it("refuse a marker written without its file change", async () => {
    await assertFails(
      set(ref(as("anyone"), `usage/changes/${INST}`), {
        key: KEY2,
        at: serverTimestamp(),
      }),
    );
  });
});

describe("download counters", () => {
  it("count a download against the stored file's size, with the account's reader record", async () => {
    await seedStoredFile();
    await assertSucceeds(update(ref(as("student")), countUpdate("student")));
    expect(await read(totalDownloadsPath(MONTH))).toBe(STEP);
    expect(await read(schoolDownloadsPath(MONTH, INST))).toBe(STEP);
  });

  it("refuse a counter rise without a reader record from the same write", async () => {
    await seedStoredFile();
    await assertFails(
      update(ref(as("student")), {
        [totalDownloadsPath(MONTH)]: increment(STEP),
        [schoolDownloadsPath(MONTH, INST)]: increment(STEP),
      }),
    );
  });

  it("refuse a step that doesn't match the stored size, or a file that isn't stored", async () => {
    await seedStoredFile();
    const bigger = STEP + 1_000_000;
    await assertFails(
      update(
        ref(as("student")),
        countUpdate("student", {
          step: bigger,
          increment: increment(bigger),
          next: { reset: true, bytes: bigger },
        }),
      ),
    );
    await assertFails(
      update(ref(as("student")), countUpdate("student", { key: KEY2 })),
    );
  });

  it("refuse a reader record written for another account", async () => {
    await seedStoredFile();
    await assertFails(update(ref(as("student")), countUpdate("someoneElse")));
  });

  it("refuse a school counter that the reader record does not name", async () => {
    await seedStoredFile();
    const u = countUpdate("student");
    delete u[schoolDownloadsPath(MONTH, INST)];
    u[schoolDownloadsPath(MONTH, OTHER_INST)] = increment(STEP);
    await assertFails(update(ref(as("student")), u));
  });

  it("add to this hour's window and refuse past 500 MB", async () => {
    await seedStoredFile();
    const windowStart = Date.now() - 60_000;
    await seed({
      [readerPath(MONTH, "student")]: {
        institutionId: INST,
        key: KEY,
        step: STEP,
        at: windowStart,
        windowStart,
        bytes: 1000,
      },
    });
    const prev = { windowStart, bytes: 1000 };
    await assertFails(
      update(
        ref(as("student")),
        countUpdate("student", { prev, next: { reset: true, bytes: STEP } }),
      ),
    );
    await assertSucceeds(
      update(
        ref(as("student")),
        countUpdate("student", {
          prev,
          next: { reset: false, bytes: 1000 + STEP },
        }),
      ),
    );

    const full = { windowStart, bytes: 500_000_000 - STEP + 1 };
    await seed({
      [readerPath(MONTH, "student")]: {
        institutionId: INST,
        key: KEY,
        step: STEP,
        at: windowStart,
        ...full,
      },
    });
    await assertFails(
      update(
        ref(as("student")),
        countUpdate("student", {
          prev: full,
          next: { reset: false, bytes: full.bytes + STEP },
        }),
      ),
    );
  });

  it("start a new window once the hour is over", async () => {
    await seedStoredFile();
    const windowStart = Date.now() - 2 * 3_600_000;
    const prev = { windowStart, bytes: 499_999_000 };
    await seed({
      [readerPath(MONTH, "student")]: {
        institutionId: INST,
        key: KEY,
        step: STEP,
        at: windowStart,
        ...prev,
      },
    });
    await assertSucceeds(
      update(
        ref(as("student")),
        countUpdate("student", { prev, next: { reset: true, bytes: STEP } }),
      ),
    );
  });
});

describe("membership", () => {
  it("refuse every file action to an account with no membership record", async () => {
    await seedStoredFile();
    const stranger = as("stranger");
    await assertFails(get(ref(stranger, `files/${INST}/${KEY}/size`)));
    await assertFails(
      update(
        ref(stranger),
        putUpdate(KEY2, { institution: SIZE, total: SIZE }),
      ),
    );
    await assertFails(
      update(
        ref(stranger),
        buildDeleteUpdate({
          institutionId: INST,
          key: KEY,
          size: SIZE,
          usage: { institution: SIZE, total: SIZE },
          at: serverTimestamp(),
        }),
      ),
    );
    await assertFails(update(ref(stranger), countUpdate("stranger")));
  });

  it("refuse a member of another school", async () => {
    await seedStoredFile();
    await seed({ "members/other": { institutionId: OTHER_INST } });
    const other = as("other");
    await assertFails(get(ref(other, `files/${INST}/${KEY}/size`)));
    await assertFails(
      update(ref(other), putUpdate(KEY2, { institution: SIZE, total: SIZE })),
    );
    await assertFails(update(ref(other), countUpdate("other")));
  });

  it("let a member read and upload, and lose access once the record is removed", async () => {
    await seedStoredFile();
    await assertSucceeds(get(ref(as("student"), `files/${INST}/${KEY}/size`)));
    await assertSucceeds(
      update(
        ref(as("teacher")),
        putUpdate(KEY2, { institution: SIZE, total: SIZE }),
      ),
    );
    await seed({ "members/student": null });
    await assertFails(get(ref(as("student"), `files/${INST}/${KEY}/size`)));
    await assertFails(update(ref(as("student")), countUpdate("student")));
  });
});
