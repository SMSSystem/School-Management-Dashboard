import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  deleteApp,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import {
  Timestamp,
  getFirestore,
  type Firestore,
} from "firebase-admin/firestore";
import { runSweep } from "../scripts/sweepSubmissionFilesRun.mjs";
import { runRebuild } from "../scripts/rebuildSubmissionUsageRun.mjs";
import { removeUpload } from "../scripts/submissionUploadAdmin.mjs";

// The sweep and rebuild scripts' live paths (SUBMISSION_FILES_SPEC.md section 8, S9 and S41; PR E3), run with the
// Admin SDK against the Firestore emulator on seeded data: what goes, what stays, and the counters after. The Admin SDK
// skips the rules, as the scripts do in production. `npm run test:rules` sets FIRESTORE_EMULATOR_HOST.

const PROJECT = "demo-sms-rules";
const S = "sweepSchool";
const A = `institutions/${S}/assignments/a1`;
const SUBS = `${A}/submissions`;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const COUNTER = `institutions/${S}/usage/submissionFiles`;
const TOTAL = "usage/submissionFiles";

let app: App;
let db: Firestore;
let nowMs: number;
const at = (offsetMs: number) => Timestamp.fromMillis(nowMs + offsetMs);

async function clearEmulator() {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host)
    throw new Error(
      "Run through npm run test:rules (no FIRESTORE_EMULATOR_HOST).",
    );
  await fetch(
    `http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: "DELETE" },
  );
}

async function upload(
  path: string,
  status: string,
  totalBytes: number,
  createdAt: Timestamp,
  chunks = 1,
) {
  await db.doc(path).set({ status, totalBytes, createdAt });
  for (let i = 0; i < chunks; i++)
    await db.doc(`${path}/chunks/0_${i}`).set({ data: Buffer.from("x") });
}

/** Every case once: 2,550 bytes of uploads, with both counters at that sum. */
async function seedAll() {
  const sub = (id: string, data: Record<string, unknown>) =>
    db.doc(`${SUBS}/${id}`).set({ institutionId: S, ...data });

  // Due: files past their date, still there.
  await sub("sDue", {
    filesRemoved: false,
    filesDeleteAt: at(-HOUR),
    uploadId: "uDue",
    deleteAt: at(100 * DAY),
  });
  await upload(`${SUBS}/sDue/uploads/uDue`, "committed", 1000, at(-DAY), 2);
  await db.doc(`${SUBS}/sDue/attempts/1`).set({ deleteAt: at(100 * DAY) });

  // Stale: a superseded upload, a pending one 25 hours old named by the gate, and a fresh pending one that stays.
  await sub("sStale", {
    filesRemoved: false,
    filesDeleteAt: at(10 * DAY),
    uploadId: "uCur",
    deleteAt: at(100 * DAY),
  });
  await upload(`${SUBS}/sStale/uploads/uCur`, "committed", 500, at(-DAY));
  await upload(`${SUBS}/sStale/uploads/uOld`, "superseded", 300, at(-2 * DAY));
  await upload(`${SUBS}/sStale/uploads/uPend`, "pending", 200, at(-25 * HOUR));
  await upload(`${SUBS}/sStale/uploads/uFresh`, "pending", 100, at(-HOUR));
  await db
    .doc(`${SUBS}/sStale/uploadGate/state`)
    .set({ pendingUploadId: "uPend" });

  // Old: a whole record past its 182 days, with a leftover upload, its gate and its tombstone.
  await sub("sOld", {
    filesRemoved: true,
    filesDeleteAt: at(-100 * DAY),
    deleteAt: at(-DAY),
  });
  await db.doc(`${SUBS}/sOld/attempts/1`).set({ deleteAt: at(-2 * DAY) });
  await db.doc(`${SUBS}/sOld/attempts/2`).set({ deleteAt: at(-DAY) });
  await upload(`${SUBS}/sOld/uploads/uGhost`, "committed", 50, at(-200 * DAY));
  await db.doc(`${SUBS}/sOld/uploadGate/state`).set({ pendingUploadId: null });
  await db
    .doc(`${A}/submissionTombstones/sOld`)
    .set({ studentId: "sOld", attemptCount: 2 });

  // Live: handed in again later, so only its old attempt goes.
  await sub("sLive", {
    filesRemoved: false,
    filesDeleteAt: at(10 * DAY),
    uploadId: "uLive",
    deleteAt: at(50 * DAY),
  });
  await upload(`${SUBS}/sLive/uploads/uLive`, "committed", 400, at(-DAY));
  await db.doc(`${SUBS}/sLive/attempts/1`).set({ deleteAt: at(-DAY) });
  await db.doc(`${SUBS}/sLive/attempts/2`).set({ deleteAt: at(50 * DAY) });

  // Hourly gates: one unused for 200 days, one used yesterday.
  await db
    .doc(`institutions/${S}/submissionUploadGates/old`)
    .set({ lastStartAt: at(-200 * DAY) });
  await db
    .doc(`institutions/${S}/submissionUploadGates/recent`)
    .set({ lastStartAt: at(-DAY) });

  // Not the sweep's: an exam attempt that happens to carry a deleteAt, and a grade.
  await db
    .doc(`institutions/${S}/exams/e1/attempts/st`)
    .set({ deleteAt: at(-DAY) });
  await db.doc(`institutions/${S}/results/r1`).set({ score: 9 });

  for (const path of [COUNTER, TOTAL])
    await db
      .doc(path)
      .set({ bytes: 2550, lastUploadPath: "seed", updatedAt: at(-DAY) });
}

const exists = async (path: string) => (await db.doc(path).get()).exists;
const bytes = async (path: string) =>
  Number((await db.doc(path).get()).get("bytes"));
const sweep = (live: boolean) =>
  runSweep(db, {
    institutionIds: [S],
    institution: S,
    live,
    now: Timestamp.fromMillis(nowMs),
  });

beforeAll(async () => {
  await clearEmulator();
  app =
    getApps().find((a) => a.name === "sweep") ??
    initializeApp({ projectId: PROJECT }, "sweep");
  db = getFirestore(app);
  nowMs = Date.now();
  await seedAll();
});

afterAll(async () => {
  await deleteApp(app);
});

describe("the sweep", () => {
  it("finds every case in a dry run, and changes nothing", async () => {
    const { totals } = await sweep(false);
    expect(totals).toMatchObject({
      dueSubmissions: 1,
      dueBytes: 1000,
      staleUploads: 2,
      staleBytes: 500,
      oldSubmissions: 1,
      oldSubmissionBytes: 50,
      oldAttempts: 1,
      unusedGates: 1,
      skipped: 1, // the exam attempt
    });
    expect(await bytes(COUNTER)).toBe(2550);
    expect((await db.doc(`${SUBS}/sDue`).get()).get("filesRemoved")).toBe(
      false,
    );
    expect(await exists(`${SUBS}/sOld`)).toBe(true);
  });

  it("with --live removes exactly those, frees the gate, and takes 1,550 bytes off both counters", async () => {
    await sweep(true);

    expect((await db.doc(`${SUBS}/sDue`).get()).get("filesRemoved")).toBe(true);
    expect(await exists(`${SUBS}/sDue/uploads/uDue`)).toBe(false);
    expect(await exists(`${SUBS}/sDue/uploads/uDue/chunks/0_1`)).toBe(false);

    expect(await exists(`${SUBS}/sStale/uploads/uOld`)).toBe(false);
    expect(await exists(`${SUBS}/sStale/uploads/uPend`)).toBe(false);
    expect(await exists(`${SUBS}/sStale/uploads/uPend/chunks/0_0`)).toBe(false);
    expect(await exists(`${SUBS}/sStale/uploads/uCur`)).toBe(true);
    expect(await exists(`${SUBS}/sStale/uploads/uFresh`)).toBe(true);
    expect(
      (await db.doc(`${SUBS}/sStale/uploadGate/state`).get()).get(
        "pendingUploadId",
      ),
    ).toBeNull();

    for (const gone of [
      "sOld",
      "sOld/attempts/1",
      "sOld/uploads/uGhost",
      "sOld/uploads/uGhost/chunks/0_0",
      "sOld/uploadGate/state",
    ])
      expect(await exists(`${SUBS}/${gone}`)).toBe(false);
    expect(await exists(`${A}/submissionTombstones/sOld`)).toBe(false);

    expect(await exists(`${SUBS}/sLive`)).toBe(true);
    expect(await exists(`${SUBS}/sLive/attempts/1`)).toBe(false);
    expect(await exists(`${SUBS}/sLive/attempts/2`)).toBe(true);

    expect(await exists(`institutions/${S}/submissionUploadGates/old`)).toBe(
      false,
    );
    expect(await exists(`institutions/${S}/submissionUploadGates/recent`)).toBe(
      true,
    );
    expect(await exists(`institutions/${S}/exams/e1/attempts/st`)).toBe(true);
    expect(await exists(`institutions/${S}/results/r1`)).toBe(true);

    expect(await bytes(COUNTER)).toBe(1000);
    expect(await bytes(TOTAL)).toBe(1000);
  });

  it("finds nothing more on a second run", async () => {
    const { totals } = await sweep(true);
    expect(totals).toMatchObject({
      dueSubmissions: 0,
      staleUploads: 0,
      oldSubmissions: 0,
      oldAttempts: 0,
      unusedGates: 0,
    });
    expect(await bytes(COUNTER)).toBe(1000);
  });
});

describe("removeUpload", () => {
  it("never takes bytes off twice: a record already gone changes no counter", async () => {
    const ref = db.doc(`${SUBS}/sStale/uploads/uGoneAlready`);
    expect(await removeUpload(db, S, { ref, totalBytes: 777 })).toBe(false);
    expect(await bytes(COUNTER)).toBe(1000);
    expect(await bytes(TOTAL)).toBe(1000);
  });
});

describe("the rebuild", () => {
  it("finds the counters in step with the uploads that are left", async () => {
    const { uploads, rows } = await runRebuild(db, { live: false });
    expect(uploads).toBe(3);
    expect(rows.every((r) => r.diff === 0)).toBe(true);
  });

  it("sets a counter that drifted, and leaves it in step", async () => {
    await db
      .doc(COUNTER)
      .set({ bytes: 999, updatedAt: at(0) }, { merge: true });
    const dry = await runRebuild(db, { live: false });
    expect(dry.rows.find((r) => r.id === S)).toEqual({
      id: S,
      before: 999,
      after: 1000,
      diff: 1,
    });
    expect(await bytes(COUNTER)).toBe(999);

    await runRebuild(db, { live: true });
    expect(await bytes(COUNTER)).toBe(1000);
    expect((await db.doc(COUNTER).get()).get("lastUploadPath")).toBe("rebuild");
    expect(
      (await runRebuild(db, { live: false })).rows.every((r) => r.diff === 0),
    ).toBe(true);
  });
});
