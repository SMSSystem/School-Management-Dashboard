import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  Bytes,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { removeDueFiles } from "../src/lib/submissionUpload/uploadCleanup";
import { FILES_KEPT_AFTER_GRADING_MS } from "../src/lib/submissionUpload/fileRemoval";
import { GRADE_FIELDS } from "../src/lib/submissionChecks";
import {
  CLASS_A,
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed as seedWith,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  assignmentPath,
  commit,
  pdf,
  reserve,
  sendChunks,
  seedAssignment,
  submitFiles,
} from "./submissionUploadFixtures";

// Files removed on schedule (SUBMISSION_FILES_SPEC.md S9, S12, S13a, section 8, PR E1). A grade brings the removal
// date forward to 14 days after the server's time, or the term's end if sooner; a Return puts it back to the term's
// end; once the date has passed, the assignment's teacher or a senior teacher who may act on it removes the upload,
// its chunks and its bytes, and marks the submission filesRemoved, exactly as uploadCleanup.ts sends it. studentA's
// submission holds upload u1, 1,000,000 bytes in two chunks; another school's 5,000 bytes are on the total counter.

const AID = "assignRemoval";
const DAY = 24 * 3600_000;
const assignment = `institutions/${INST}/assignments/${AID}`;
const submission = `${assignment}/submissions/studentA`;
const schoolCounter = `institutions/${INST}/usage/submissionFiles`;
const totalCounter = "usage/submissionFiles";
const OTHER_SCHOOL = 5_000;
const BYTES = 1_000_000;
const termEndIn = (days: number) =>
  Timestamp.fromMillis(Date.now() + days * DAY);

async function seed(
  over: { termEndAt?: Timestamp; submission?: Record<string, unknown> } = {},
): Promise<void> {
  const termEndAt = over.termEndAt ?? termEndIn(60);
  await seedDoc(assignment, {
    institutionId: INST,
    title: "Essay",
    status: "published",
    classId: CLASS_A,
    teacherId: "teacherA",
    teacherRole: "regular_teacher",
    departmentId: "dept1",
    termId: "term1",
    termEndAt,
    submissionsCloseAt: termEndIn(14),
    gradingMode: "standalone",
  });
  await seedDoc(submission, {
    studentId: "studentA",
    status: "submitted",
    currentAttemptNumber: 1,
    uploadId: "u1",
    fileNames: ["essay.pdf"],
    fileTypes: ["application/pdf"],
    fileSizes: [BYTES],
    totalBytes: BYTES,
    large: true,
    filesDeleteAt: termEndAt,
    filesRemoved: false,
    ...over.submission,
  });
  await seedDoc(`${submission}/uploads/u1`, {
    status: "committed",
    fileSizes: [BYTES],
    totalBytes: BYTES,
    large: true,
    createdAt: Timestamp.now(),
  });
  for (const [id, size] of [
    ["0_0", 921_600],
    ["0_1", 78_400],
  ] as const)
    await seedDoc(`${submission}/uploads/u1/chunks/${id}`, {
      data: Bytes.fromUint8Array(new Uint8Array(size)),
    });
  const counter = (bytes: number) => ({
    bytes,
    lastUploadPath: `${submission}/uploads/u1`,
    updatedAt: Timestamp.now(),
  });
  await seedDoc(schoolCounter, counter(BYTES));
  await seedDoc(totalCounter, counter(BYTES + OTHER_SCHOOL));
}

const gradeFields = (filesDeleteAt?: Timestamp) => ({
  grade: 7,
  maxGrade: 10,
  gradedBy: "teacherA",
  gradedByName: "A",
  gradedAt: Timestamp.now(),
  status: "graded",
  ...(filesDeleteAt && { filesDeleteAt }),
});
const grade = (by: string, filesDeleteAt?: Timestamp) =>
  updateDoc(doc(as(by), submission), gradeFields(filesDeleteAt));
const inFortnight = (lessMs = 5_000) =>
  Timestamp.fromMillis(Date.now() + FILES_KEPT_AFTER_GRADING_MS - lessMs);
const due = { filesDeleteAt: Timestamp.fromMillis(Date.now() - 60_000) };
const read = async (path: string) =>
  (await getDoc(doc(as("admin"), path))).data();
const removeAs = (uid: string) =>
  removeDueFiles(as(uid), { institutionId: INST, assignmentId: AID }, [
    {
      studentId: "studentA",
      uploadId: "u1",
      fileSizes: [BYTES],
      totalBytes: BYTES,
    },
  ]);

describe("the files' removal date at a grade and a Return (PR E1)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(resetAndSeedUsers);

  it("accepts 14 days after the server's time, less the client's margin", async () => {
    await seed();
    await assertSucceeds(grade("teacherA", inFortnight()));
  });

  it("refuses a date more than 2 minutes early, or later than 14 days", async () => {
    await seed();
    await assertFails(grade("teacherA", inFortnight(3 * 60_000)));
    await assertFails(grade("teacherA", inFortnight(-60_000)));
  });

  it("requires the term's end when that comes first, and nothing past it", async () => {
    const termEndAt = termEndIn(3);
    await seed({ termEndAt });
    await assertFails(grade("teacherA", inFortnight()));
    await assertSucceeds(grade("teacherA", termEndAt));
  });

  it("still accepts a grade that leaves the date alone (a build before E1)", async () => {
    await seed();
    await assertSucceeds(grade("teacherA"));
  });

  it("never moves the date of files already removed", async () => {
    await seed({ submission: { ...due, filesRemoved: true } });
    await assertFails(grade("teacherA", inFortnight()));
    await assertSucceeds(grade("teacherA"));
  });

  it("lets a Return put the date back to the term's end, and nothing else", async () => {
    const termEndAt = termEndIn(60);
    const graded = {
      ...gradeFields(inFortnight()),
      gradedAt: Timestamp.fromMillis(Date.now() - 60_000),
    };
    await seed({ termEndAt, submission: graded });
    const returned = (filesDeleteAt: Timestamp) =>
      updateDoc(doc(as("teacherA"), submission), {
        ...Object.fromEntries(GRADE_FIELDS.map((key) => [key, deleteField()])),
        status: "returned",
        returnedAt: serverTimestamp(),
        returnedBy: "teacherA",
        filesDeleteAt,
      });
    await assertFails(returned(inFortnight()));
    await assertSucceeds(returned(termEndAt));
  });
});

describe("removing files past their date when the page opens (PR E1)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(resetAndSeedUsers);

  it("lets the assignment's teacher remove the chunks and the upload, with the bytes off both counters", async () => {
    await seed({ submission: due });
    expect(await removeAs("teacherA")).toBe(1);
    expect(await read(`${submission}/uploads/u1/chunks/0_0`)).toBeUndefined();
    expect(await read(`${submission}/uploads/u1`)).toBeUndefined();
    expect((await read(schoolCounter))?.bytes).toBe(0);
    expect((await read(totalCounter))?.bytes).toBe(OTHER_SCHOOL);
    expect((await read(submission))?.filesRemoved).toBe(true);
  });

  it("lets a senior teacher who may act on the assignment remove them", async () => {
    await seed({ submission: due });
    expect(await removeAs("seniorSame")).toBe(1);
  });

  it("refuses files not yet due, another teacher, a senior teacher of another department and the student", async () => {
    await seed();
    expect(await removeAs("teacherA")).toBe(0);
    await seed({ submission: due });
    for (const uid of ["teacherB", "seniorOther", "studentA", "parentA"])
      expect(await removeAs(uid)).toBe(0);
    expect(await read(`${submission}/uploads/u1`)).toBeDefined();
    expect(await read(`${submission}/uploads/u1/chunks/0_0`)).toBeDefined();
  });

  it("marks files removed only once their date has passed, and only that flag", async () => {
    await seed();
    await assertFails(
      updateDoc(doc(as("teacherA"), submission), { filesRemoved: true }),
    );
    await seed({ submission: due });
    await assertFails(
      updateDoc(doc(as("teacherA"), submission), {
        filesRemoved: true,
        grade: 1,
      }),
    );
    await assertFails(
      updateDoc(doc(as("studentA"), submission), { filesRemoved: true }),
    );
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), submission), { filesRemoved: true }),
    );
  });
});

// A whole 5 MB file (6 chunks) graded, past its date and removed by the teacher, so a full batch of 5 chunk deletes
// runs against the 20-call limit; then the teacher returns the work and the student resubmits. The removed upload is
// gone, so the page commits with no previous upload (uploadWrites.ts); naming it would fail the batch.
describe("removing a whole file, then a Return and a resubmission (PR E1)", () => {
  const FIVE_MB = 5_242_880;
  const sub = `${assignmentPath}/submissions/studentA`;
  const counters = async () => [
    (await read(`institutions/${INST}/usage/submissionFiles`))?.bytes,
    (await read("usage/submissionFiles"))?.bytes,
  ];

  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedAssignment();
    await submitFiles("studentA", "u1", [pdf(FIVE_MB)]);
    await seedWith((db) =>
      updateDoc(doc(db, sub), {
        ...gradeFields(),
        gradedAt: Timestamp.fromMillis(Date.now() - 20 * DAY),
        filesDeleteAt: Timestamp.fromMillis(Date.now() - 60_000),
      }),
    );
  });

  it("lets the teacher remove all 6 chunks, 5 in one batch, within the rule-call limit", async () => {
    const removed = await removeDueFiles(
      as("teacherA"),
      { institutionId: INST, assignmentId: "assignChunks" },
      [
        {
          studentId: "studentA",
          uploadId: "u1",
          fileSizes: [FIVE_MB],
          totalBytes: FIVE_MB,
        },
      ],
    );
    expect(removed).toBe(1);
    expect(await read(`${sub}/uploads/u1/chunks/0_5`)).toBeUndefined();
    expect(await counters()).toEqual([0, 0]);
  });

  it("lets the student resubmit after a Return, with no previous upload to supersede", async () => {
    await removeDueFiles(
      as("teacherA"),
      { institutionId: INST, assignmentId: "assignChunks" },
      [
        {
          studentId: "studentA",
          uploadId: "u1",
          fileSizes: [FIVE_MB],
          totalBytes: FIVE_MB,
        },
      ],
    );
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), sub), {
        ...Object.fromEntries(GRADE_FIELDS.map((key) => [key, deleteField()])),
        status: "returned",
        returnedAt: serverTimestamp(),
        returnedBy: "teacherA",
      }),
    );
    const files = [pdf(1_000)];
    await reserve("studentA", "u2", files, "increment");
    await sendChunks("studentA", "u2", files);
    await assertFails(
      commit("studentA", "u2", files, {
        attemptNumber: 2,
        previousUploadId: "u1",
      }),
    );
    await assertSucceeds(commit("studentA", "u2", files, { attemptNumber: 2 }));
    const after = await read(sub);
    expect(after?.filesRemoved).toBe(false);
    expect(after?.uploadId).toBe("u2");
    expect(await counters()).toEqual([1_000, 1_000]);
  });
});
