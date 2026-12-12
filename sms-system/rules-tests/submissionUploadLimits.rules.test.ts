import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import {
  APP_CONFIG_PATH,
  hourlyGatePath,
  schoolCounterPath,
  TOTAL_COUNTER_PATH,
  uploadGatePath,
  uploadPath,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  INST,
  OTHER_INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  manyFiles,
  pdf,
  ref,
  reserve,
  seedAssignment,
} from "./submissionUploadFixtures";

// The limits around a submission upload (SUBMISSION_FILES_SPEC.md sections 2.2, 2.3, 4.5 and 9, PR C1): the upload
// gates (S34, S39), the space counters (S31, S35), the budget for large work (S8, S11) and the pause switch (S6).

const r = (uploadId: string) => ref("studentA", uploadId);
const counter = (bytes: number) => ({
  bytes,
  lastUploadPath: "seed",
  updatedAt: Timestamp.now(),
});
const LARGE = [pdf(600_000)];
const SMALL = [pdf(500_000)];

describe("submission upload limits (PR C1)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedAssignment();
  });

  it("refuses an 11th upload start within the hour, across assignments, and allows one after it (S39)", async () => {
    await seedDoc(hourlyGatePath(INST, "studentA"), {
      windowStart: Timestamp.fromMillis(Date.now() - 30 * 60_000),
      startsInWindow: 10,
      lastStartAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
    await assertFails(reserve("studentA", "up1", SMALL, "increment"));
    await assertFails(reserve("studentA", "up1", SMALL, "reset"));
    await seedDoc(hourlyGatePath(INST, "studentA"), {
      windowStart: Timestamp.fromMillis(Date.now() - 61 * 60_000),
      startsInWindow: 10,
      lastStartAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
    await assertSucceeds(reserve("studentA", "up1", SMALL, "reset"));
  });

  it("keeps the hourly gate to its student's own forward counting", async () => {
    await assertSucceeds(reserve("studentA", "up1", SMALL));
    const gate = doc(as("studentA"), hourlyGatePath(INST, "studentA"));
    await assertFails(
      setDoc(gate, {
        windowStart: serverTimestamp(),
        startsInWindow: 1,
        lastStartAt: serverTimestamp(),
      }),
    );
    await assertFails(
      setDoc(doc(as("studentA2"), hourlyGatePath(INST, "studentA")), {
        windowStart: serverTimestamp(),
        startsInWindow: 1,
        lastStartAt: serverTimestamp(),
      }),
    );
    await assertFails(
      getDoc(doc(as("studentA2"), hourlyGatePath(INST, "studentA"))),
    );
    await assertSucceeds(getDoc(gate));
  });

  it("refuses an upload start without both gates, or with a gate naming another upload (S34)", async () => {
    const db = as("studentA");
    const batch = writeBatch(db);
    batch.set(doc(db, uploadPath(r("up1"))), {
      status: "pending",
      fileSizes: [1000],
      totalBytes: 1000,
      large: false,
      createdAt: serverTimestamp(),
    });
    await assertFails(batch.commit());
    await assertFails(
      setDoc(doc(db, uploadGatePath(r("up1"))), { pendingUploadId: "up9" }),
    );
  });

  it("refuses counter changes that do not match an upload made or removed in the same batch (S31)", async () => {
    await assertSucceeds(reserve("studentA", "up1", SMALL));
    const db = as("studentA");
    const bump = {
      bytes: increment(1),
      lastUploadPath: uploadPath(r("up1")),
      updatedAt: serverTimestamp(),
    };
    await assertFails(
      setDoc(doc(db, schoolCounterPath(INST)), bump, { merge: true }),
    );
    await assertFails(
      setDoc(
        doc(db, TOTAL_COUNTER_PATH),
        { ...bump, bytes: increment(-500_000) },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(db, schoolCounterPath(INST)),
        { ...bump, lastUploadPath: `institutions/${OTHER_INST}/x` },
        { merge: true },
      ),
    );
  });

  it("refuses a reserve whose counters move by the wrong amount", async () => {
    const db = as("studentA");
    const batch = writeBatch(db);
    const path = uploadPath(r("up1"));
    batch.set(doc(db, path), {
      status: "pending",
      fileSizes: [1000],
      totalBytes: 1000,
      large: false,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, uploadGatePath(r("up1"))), { pendingUploadId: "up1" });
    batch.set(doc(db, hourlyGatePath(INST, "studentA")), {
      windowStart: serverTimestamp(),
      startsInWindow: 1,
      lastStartAt: serverTimestamp(),
    });
    const change = {
      bytes: increment(1),
      lastUploadPath: path,
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, schoolCounterPath(INST)), change, { merge: true });
    batch.set(doc(db, TOTAL_COUNTER_PATH), change, { merge: true });
    await assertFails(batch.commit());
  });

  it("refuses file sizes that do not add up, or a file over 5 MB, or more than 12 files", async () => {
    await assertFails(reserve("studentA", "up1", [pdf(5 * 1024 * 1024 + 1)]));
    await assertFails(reserve("studentA", "up1", manyFiles(13, 1000)));
    await assertFails(reserve("studentA", "up1", [pdf(0)]));
    await assertSucceeds(reserve("studentA", "up1", manyFiles(12, 1000)));
  });

  it("refuses large work once a budget is reached but still takes 500 KB or less (S11)", async () => {
    await seedDoc(schoolCounterPath(INST), counter(74_500_000));
    await assertFails(reserve("studentA", "up1", LARGE));
    await assertSucceeds(reserve("studentA", "up1", SMALL));
  });

  it("applies the budget for every school together too (S8)", async () => {
    await seedDoc(TOTAL_COUNTER_PATH, counter(299_500_000));
    await assertFails(reserve("studentA", "up1", LARGE));
    await assertSucceeds(reserve("studentA", "up1", SMALL));
  });

  it("refuses large work while the pause switch is on (S6)", async () => {
    await seedDoc(APP_CONFIG_PATH, {
      largePaused: true,
      updatedAt: Timestamp.now(),
    });
    await assertFails(reserve("studentA", "up1", LARGE));
    await assertSucceeds(reserve("studentA", "up1", SMALL));
  });

  it("lets school members read their counter and anyone signed in the total; only a super admin sets the switch (S35)", async () => {
    await seedDoc(schoolCounterPath(INST), counter(10));
    await seedDoc(TOTAL_COUNTER_PATH, counter(10));
    for (const uid of ["studentA", "teacherA", "parentA", "admin"]) {
      await assertSucceeds(getDoc(doc(as(uid), schoolCounterPath(INST))));
    }
    await assertFails(
      getDoc(doc(as("outsiderAdmin"), schoolCounterPath(INST))),
    );
    await assertSucceeds(getDoc(doc(as("outsiderAdmin"), TOTAL_COUNTER_PATH)));
    await assertSucceeds(getDoc(doc(as("studentA"), APP_CONFIG_PATH)));
    await assertFails(
      setDoc(doc(as("admin"), APP_CONFIG_PATH), {
        largePaused: true,
        updatedAt: serverTimestamp(),
      }),
    );
  });
});
