import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  Bytes,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { addChunk, fileLists } from "../src/lib/submissionUpload/uploadBatches";
import {
  chunkPath,
  schoolCounterPath,
  submissionPath,
  TOTAL_COUNTER_PATH,
  uploadPath,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  commit,
  justNow,
  manyFiles,
  pdf,
  ref,
  removeUpload,
  reserve,
  seedAssignment,
  sendChunks,
  submitFiles,
} from "./submissionUploadFixtures";

// Submissions whose files are in Firestore chunks (SUBMISSION_FILES_SPEC.md section 9, PR C1): the whole flow, who
// reads the chunks, the chunk checks, the commit, the tidy-up, and the rule-call limit on the biggest commit.

const FIVE_MB = 5 * 1024 * 1024;
const r = (uploadId: string) => ref("studentA", uploadId);

describe("submission uploads in chunks (PR C1)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedAssignment();
  });

  it("accepts a 5 MB submission sent as the page sends it, and counts its bytes", async () => {
    const files = [pdf(FIVE_MB)];
    await assertSucceeds(submitFiles("studentA", "up1", files));
    const db = as("studentA");
    const sub = (await getDoc(doc(db, submissionPath(r("up1"))))).data();
    expect(sub).toMatchObject({
      uploadId: "up1",
      totalBytes: FIVE_MB,
      large: true,
      termId: "term1",
      filesRemoved: false,
    });
    expect(sub && "fileDataUrl" in sub).toBe(false);
    expect(
      (await getDoc(doc(db, schoolCounterPath(r("up1").institutionId)))).data()
        ?.bytes,
    ).toBe(FIVE_MB);
    expect((await getDoc(doc(db, TOTAL_COUNTER_PATH))).data()?.bytes).toBe(
      FIVE_MB,
    );
  });

  it("commits a 12-file resubmission that replaces an earlier upload within the rule-call limit, then tidies up", async () => {
    const first = [pdf(400_000)];
    await submitFiles("studentA", "up1", first);
    const twelve = manyFiles(12, 1_000_000);
    await reserve("studentA", "up2", twelve, "increment");
    await sendChunks("studentA", "up2", twelve);
    await assertSucceeds(
      commit("studentA", "up2", twelve, {
        attemptNumber: 2,
        previousUploadId: "up1",
      }),
    );
    await assertSucceeds(removeUpload("studentA", "up1", first, false));
    const db = as("studentA");
    expect(
      (await getDoc(doc(db, schoolCounterPath(r("up1").institutionId)))).data()
        ?.bytes,
    ).toBe(12_000_000);
  });

  it("lets the student, the teacher, admins and the linked parent read chunks, never the spectator (S26)", async () => {
    await submitFiles("studentA", "up1", [pdf(1000)]);
    const chunk = chunkPath(r("up1"), "0_0");
    for (const uid of [
      "studentA",
      "teacherA",
      "seniorSame",
      "admin",
      "parentA",
    ]) {
      await assertSucceeds(getDoc(doc(as(uid), chunk)));
    }
    for (const uid of [
      "spectator",
      "teacherB",
      "seniorOther",
      "studentA2",
      "parentB",
      "outsiderAdmin",
    ]) {
      await assertFails(getDoc(doc(as(uid), chunk)));
    }
    await assertFails(getDoc(doc(as("parentA"), uploadPath(r("up1")))));
    await assertSucceeds(getDoc(doc(as("teacherA"), uploadPath(r("up1")))));
  });

  it("refuses chunks of the wrong size, out of range, not bytes, or for another student", async () => {
    const files = [pdf(2_000_000)]; // chunks of 921,600, 921,600 and 156,800 bytes
    await reserve("studentA", "up1", files);
    const db = as("studentA");
    const send = (id: string, size: number) => {
      const batch = writeBatch(db);
      addChunk(batch, db, r("up1"), id, new Uint8Array(size));
      return batch.commit();
    };
    await assertFails(send("0_0", 900_000));
    await assertFails(send("0_2", 921_600));
    await assertFails(send("0_3", 1));
    await assertFails(send("1_0", 1));
    await assertFails(send("00_0", 921_600));
    await assertFails(
      setDoc(doc(db, chunkPath(r("up1"), "0_0")), { data: "not bytes" }),
    );
    await assertFails(
      setDoc(doc(as("studentA2"), chunkPath(r("up1"), "0_0")), {
        data: Bytes.fromUint8Array(new Uint8Array(921_600)),
      }),
    );
    await assertSucceeds(send("0_0", 921_600));
    await assertSucceeds(send("0_0", 921_600)); // a retry after a timeout that did land
    await assertSucceeds(send("0_2", 156_800));
  });

  it("refuses chunks once the upload is committed, and keeps the current files from the student", async () => {
    const files = [pdf(1000)];
    await submitFiles("studentA", "up1", files);
    const db = as("studentA");
    await assertFails(
      setDoc(doc(db, chunkPath(r("up1"), "0_0")), {
        data: Bytes.fromUint8Array(new Uint8Array(1000)),
      }),
    );
    await assertFails(deleteDoc(doc(db, chunkPath(r("up1"), "0_0"))));
    await assertFails(
      updateDoc(doc(db, uploadPath(r("up1"))), { status: "superseded" }),
    );
    await assertFails(removeUpload("studentA", "up1", files, false));
  });

  it("refuses a commit whose upload is still pending elsewhere, or whose term or file list is wrong", async () => {
    const files = [pdf(1000)];
    await reserve("studentA", "up1", files);
    await sendChunks("studentA", "up1", files);
    await assertFails(commit("studentA", "up1", files, { termId: "term2" }));
    await assertFails(commit("studentA", "up1", [pdf(999)]));
    await assertFails(
      commit("studentA", "up1", [{ ...pdf(1000), mimeType: "text/html" }]),
    );
    await assertSucceeds(commit("studentA", "up1", files));
  });

  it("refuses a submission that names an upload not committed in the batch", async () => {
    const files = [pdf(1000)];
    await reserve("studentA", "up1", files);
    const db = as("studentA");
    await assertFails(
      setDoc(doc(db, submissionPath(r("up1"))), {
        institutionId: "inst1",
        assignmentId: r("up1").assignmentId,
        studentId: "studentA",
        studentName: "A",
        classId: "classA",
        currentAttemptNumber: 1,
        uploadId: "up1",
        ...fileLists(files),
        totalBytes: 1000,
        large: false,
        termId: "term1",
        filesRemoved: false,
        submittedAt: justNow(),
      }),
    );
  });

  it("refuses an old-style inline resubmission over work kept in chunks", async () => {
    await submitFiles("studentA", "up1", [pdf(1000)]);
    const db = as("studentA");
    const batch = writeBatch(db);
    batch.update(doc(db, submissionPath(r("up1"))), {
      currentAttemptNumber: 2,
      fileDataUrl: "data:application/pdf;base64,JVBERi0xLjQK",
      fileName: "essay.pdf",
      mimeType: "application/pdf",
      fileSize: 1234,
      submittedAt: justNow(),
    });
    await assertFails(batch.commit());
  });

  it("lets the student remove an abandoned pending upload, then start again", async () => {
    const files = [pdf(2_000_000)];
    await reserve("studentA", "up1", files);
    await sendChunks("studentA", "up1", files);
    await assertFails(reserve("studentA", "up2", files, "increment"));
    await assertSucceeds(removeUpload("studentA", "up1", files, true));
    await assertSucceeds(reserve("studentA", "up2", files, "increment"));
    const db = as("studentA");
    expect(
      (await getDoc(doc(db, schoolCounterPath(r("up1").institutionId)))).data()
        ?.bytes,
    ).toBe(2_000_000);
  });

  it("refuses a teacher's or another student's removal, and lets an admin remove any upload", async () => {
    const files = [pdf(1000)];
    await submitFiles("studentA", "up1", files);
    await assertFails(
      deleteDoc(doc(as("teacherA"), chunkPath(r("up1"), "0_0"))),
    );
    await assertFails(
      deleteDoc(doc(as("studentA2"), chunkPath(r("up1"), "0_0"))),
    );
    await assertSucceeds(
      removeUpload("studentA", "up1", files, false, "admin"),
    );
  });

  it("refuses an upload start on closed, graded, draft or other-class work", async () => {
    const files = [pdf(1000)];
    await assertFails(reserve("studentB", "up1", files));
    await seedAssignment({ status: "draft" });
    await assertFails(reserve("studentA", "up1", files));
    await seedAssignment({ submissionsCloseAt: justNow() });
    await assertFails(reserve("studentA", "up1", files));
    await seedAssignment();
    await seedDoc(submissionPath(r("up1")), {
      studentId: "studentA",
      status: "graded",
      currentAttemptNumber: 1,
    });
    await assertFails(reserve("studentA", "up1", files));
  });
});
