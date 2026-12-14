import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { freeSpaceNow } from "../src/lib/submissionUpload/spaceUsage";
import {
  APP_CONFIG_PATH,
  TOTAL_COUNTER_PATH,
  schoolCounterPath,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  assignmentPath,
  pdf,
  seedAssignment,
  submitFiles,
} from "./submissionUploadFixtures";

// The space meters, Free space now and the pause switch (SUBMISSION_FILES_SPEC.md S6, S35, sections 4.7 and 8, PR E2).
// Only a school's admins (and the super_admin) may run the collection-group query that finds its due submissions, and
// only when it filters on their institution; Free space now then removes the files with the batches E1 already allows.

const sub = `${assignmentPath}/submissions/studentA`;

const dueQuery = (uid: string, institutionId = INST) =>
  getDocs(
    query(
      collectionGroup(as(uid), "submissions"),
      where("institutionId", "==", institutionId),
      where("filesRemoved", "==", false),
      where("filesDeleteAt", "<=", Timestamp.now()),
      limit(51),
    ),
  );

const read = async (path: string) =>
  (await getDoc(doc(as("admin"), path))).data();

describe("Free space now and the pause switch (PR E2)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedDoc("users/superA", {
      role: "super_admin",
      institutionId: "*",
      status: "active",
    });
    await seedAssignment();
    await submitFiles("studentA", "u1", [pdf(1_000)]);
    await seed((db) =>
      updateDoc(doc(db, sub), {
        status: "graded",
        filesDeleteAt: Timestamp.fromMillis(Date.now() - 60_000),
      }),
    );
  });

  it("lets the school's admins and the super_admin find due submissions across the school", async () => {
    expect((await assertSucceeds(dueQuery("admin"))).size).toBe(1);
    expect((await assertSucceeds(dueQuery("superA"))).size).toBe(1);
  });

  it("refuses the query to another school's admin, teachers, senior teachers, students and parents", async () => {
    await assertFails(dueQuery("outsiderAdmin"));
    for (const uid of [
      "teacherA",
      "seniorSame",
      "studentA",
      "parentA",
      "spectator",
    ]) {
      await assertFails(dueQuery(uid));
    }
  });

  it("refuses a collection-group query that doesn't filter on the admin's own school", async () => {
    await assertFails(
      getDocs(query(collectionGroup(as("admin"), "submissions"), limit(5))),
    );
    await assertFails(dueQuery("admin", "otherInst"));
  });

  it("removes the due files as the admin, with both counters lowered", async () => {
    const result = await freeSpaceNow(as("admin"), INST);
    expect(result).toEqual({ removed: 1, failed: 0, more: false });
    expect((await read(sub))?.filesRemoved).toBe(true);
    expect((await read(schoolCounterPath(INST)))?.bytes).toBe(0);
    expect((await read(TOTAL_COUNTER_PATH))?.bytes).toBe(0);
    expect(await freeSpaceNow(as("admin"), INST)).toEqual({
      removed: 0,
      failed: 0,
      more: false,
    });
  });

  it("marks a due submission with no upload, so it stops coming back to the query", async () => {
    const bare = `${assignmentPath}/submissions/studentA2`;
    await seedDoc(bare, {
      institutionId: INST,
      assignmentId: "assignChunks",
      studentId: "studentA2",
      status: "graded",
      filesRemoved: false,
      filesDeleteAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
    expect(await freeSpaceNow(as("admin"), INST)).toEqual({
      removed: 2,
      failed: 0,
      more: false,
    });
    expect((await read(bare))?.filesRemoved).toBe(true);
    expect((await assertSucceeds(dueQuery("admin"))).size).toBe(0);
  });

  it("lets only the super_admin turn the pause switch on and off", async () => {
    const write = (uid: string, largePaused: boolean) =>
      setDoc(doc(as(uid), APP_CONFIG_PATH), {
        largePaused,
        updatedAt: serverTimestamp(),
      });
    await assertSucceeds(write("superA", true));
    await assertSucceeds(write("superA", false));
    await assertFails(write("admin", true));
    await assertFails(
      setDoc(doc(as("superA"), APP_CONFIG_PATH), {
        largePaused: "yes",
        updatedAt: serverTimestamp(),
      }),
    );
  });
});
