import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  Bytes,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import { removeSubmissionUploads } from "../src/lib/submissionUpload/uploadCleanup";
import {
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";

// Deleting an assignment removes its students' submission files first (SUBMISSION_FILES_SPEC.md section 8, PR C2):
// every upload with its chunks, its bytes off both space counters, then the upload gate, exactly as
// src/lib/submissionUpload/uploadCleanup.ts sends it. Only administrators may. studentA has a committed upload of
// 1,000,000 bytes in two chunks and a pending one of 1,234 bytes that sent nothing; another school's 5,000 bytes are
// on the all-schools counter.

const AID = "assignDeleteFiles";
const assignment = `institutions/${INST}/assignments/${AID}`;
const submission = `${assignment}/submissions/studentA`;
const schoolCounter = `institutions/${INST}/usage/submissionFiles`;
const totalCounter = "usage/submissionFiles";
const base = { institutionId: INST, assignmentId: AID, studentId: "studentA" };
const OTHER_SCHOOL = 5_000;

async function seed(): Promise<void> {
  const now = Timestamp.now();
  await seedDoc(assignment, {
    institutionId: INST,
    title: "Essay",
    classId: "classA",
    teacherId: "teacherA",
    status: "published",
  });
  await seedDoc(submission, { studentId: "studentA", uploadId: "u1" });
  await seedDoc(`${submission}/uploads/u1`, {
    status: "committed",
    fileSizes: [1_000_000],
    totalBytes: 1_000_000,
    large: true,
    createdAt: now,
  });
  for (const [id, size] of [
    ["0_0", 921_600],
    ["0_1", 78_400],
  ] as const) {
    await seedDoc(`${submission}/uploads/u1/chunks/${id}`, {
      data: Bytes.fromUint8Array(new Uint8Array(size)),
    });
  }
  await seedDoc(`${submission}/uploads/u2`, {
    status: "pending",
    fileSizes: [1_234],
    totalBytes: 1_234,
    large: false,
    createdAt: now,
  });
  await seedDoc(`${submission}/uploadGate/state`, { pendingUploadId: "u2" });
  const counter = (bytes: number) => ({
    bytes,
    lastUploadPath: `${assignment}/submissions/studentA/uploads/u2`,
    updatedAt: now,
  });
  await seedDoc(schoolCounter, counter(1_001_234));
  await seedDoc(totalCounter, counter(1_001_234 + OTHER_SCHOOL));
}

describe("deleting an assignment's submission files", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seed();
  });

  it("lets an administrator remove every upload, its chunks and the gate, with the bytes off both counters", async () => {
    const db = as("admin");
    await assertSucceeds(removeSubmissionUploads(db, base));
    expect((await getDocs(collection(db, `${submission}/uploads`))).size).toBe(
      0,
    );
    expect(
      (await getDocs(collection(db, `${submission}/uploads/u1/chunks`))).size,
    ).toBe(0);
    // Only the student reads the gate.
    expect(
      (
        await getDoc(doc(as("studentA"), `${submission}/uploadGate/state`))
      ).exists(),
    ).toBe(false);
    expect((await getDoc(doc(db, schoolCounter))).data()?.bytes).toBe(0);
    expect((await getDoc(doc(db, totalCounter))).data()?.bytes).toBe(
      OTHER_SCHOOL,
    );
  });

  it("can run again once everything is gone", async () => {
    const db = as("admin");
    await assertSucceeds(removeSubmissionUploads(db, base));
    await assertSucceeds(removeSubmissionUploads(db, base));
  });

  it("finds the class's students and removes an unfinished first upload that has no submission yet", async () => {
    // studentBplusA has class A as an additional class, started an upload of 500 bytes and never committed it.
    const unsent = `${assignment}/submissions/studentBplusA`;
    await seedDoc(`${unsent}/uploads/u9`, {
      status: "pending",
      fileSizes: [500],
      totalBytes: 500,
      large: false,
      createdAt: Timestamp.now(),
    });
    await seedDoc(`${unsent}/uploadGate/state`, { pendingUploadId: "u9" });
    const counter = (bytes: number) => ({
      bytes,
      lastUploadPath: `${unsent}/uploads/u9`,
      updatedAt: Timestamp.now(),
    });
    await seedDoc(schoolCounter, counter(1_001_734));
    await seedDoc(totalCounter, counter(1_001_734 + OTHER_SCHOOL));

    const db = as("admin");
    // The roster query of src/lib/assignmentDelete.ts, which an administrator may run.
    const roster = await assertSucceeds(
      getDocs(
        query(
          collection(db, "users"),
          where("institutionId", "==", INST),
          where("role", "==", "student"),
          where("classIds", "array-contains", "classA"),
        ),
      ),
    );
    expect(roster.docs.map((d) => d.id)).toContain("studentBplusA");

    await assertSucceeds(removeSubmissionUploads(db, base));
    await assertSucceeds(
      removeSubmissionUploads(db, { ...base, studentId: "studentBplusA" }),
    );
    expect((await getDocs(collection(db, `${unsent}/uploads`))).size).toBe(0);
    expect((await getDoc(doc(db, schoolCounter))).data()?.bytes).toBe(0);
    expect((await getDoc(doc(db, totalCounter))).data()?.bytes).toBe(
      OTHER_SCHOOL,
    );
  });

  it("refuses the assignment's teacher, the student and another school's administrator", async () => {
    for (const uid of ["teacherA", "studentA", "outsiderAdmin"]) {
      await assertFails(removeSubmissionUploads(as(uid), base));
    }
  });
});
