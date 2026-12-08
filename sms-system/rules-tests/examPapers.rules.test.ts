import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  CLASS_A,
  INST,
  QUESTIONS,
  KEY,
  anonymous,
  as,
  assertFails,
  assertSucceeds,
  gradeDoc,
  minutesFromNow,
  resetAndSeedUsers,
  seedDoc,
  seedExam,
  startEnv,
  stopEnv,
  subPath,
} from "./helpers";
import { autoGradeFields } from "../src/lib/examGradingLogic";
import { paperFields } from "../src/lib/examPaperLogic";
import type { ExamQuestion } from "../src/types/exams";

// A student's paper (EXAM_PAPER_REVIEW_SPEC.md §4.1 and §7): read by the exam's staff and the spectator, never by a
// student (until the review of PR C) or a parent; written by the exam's staff while the exam is not finalized, as the
// app builds it (paperFields).

const paperPath = (uid: string) => subPath(`papers/${uid}`);
const questions = QUESTIONS.items as ExamQuestion[];

const paper = (
  writer: string,
  studentId = "studentA",
  over: Record<string, unknown> = {},
) => ({
  ...paperFields({
    institutionId: INST,
    student: {
      studentId,
      studentName: `Student ${studentId}`,
      classId: CLASS_A,
    },
    answers: { q1: ["a"], q2: ["a"] },
    questions,
    key: KEY.answers,
    scoringMode: "all_or_nothing",
    keyRevision: 1,
    writerUid: writer,
    serverTime: serverTimestamp(),
  }),
  ...over,
});

const write = (
  uid: string,
  data: Record<string, unknown>,
  studentId = "studentA",
) => setDoc(doc(as(uid), paperPath(studentId)), data);
const read = (uid: string) => getDoc(doc(as(uid), paperPath("studentA")));

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seedExam({
    status: "closed",
    opensAt: minutesFromNow(-90),
    closesAt: minutesFromNow(-30),
  });
  await seedDoc(paperPath("studentA"), {
    ...paper("teacherA"),
    writtenAt: minutesFromNow(-5),
  });
});

describe("reading a paper", () => {
  it("lets the exam’s staff, administrators and the spectator read it, one by one and as a list", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin", "spectator"]) {
      await assertSucceeds(read(uid));
      await assertSucceeds(getDocs(collection(as(uid), subPath("papers"))));
    }
    await assertSucceeds(
      getDocs(
        query(
          collection(as("teacherA"), subPath("papers")),
          where("keyRevision", "<", 2),
        ),
      ),
    );
  });

  it("refuses the student, a parent, other teachers, other institutions and anyone not signed in", async () => {
    for (const uid of [
      "studentA",
      "studentA2",
      "parentA",
      "parentB",
      "teacherB",
      "seniorOther",
      "outsiderAdmin",
    ])
      await assertFails(read(uid));
    await assertFails(getDoc(doc(anonymous(), paperPath("studentA"))));
  });
});

describe("writing a paper", () => {
  it("is allowed for the exam’s staff, as themselves, with the server time", async () => {
    await assertSucceeds(write("teacherA", paper("teacherA")));
    await assertSucceeds(write("seniorSame", paper("seniorSame")));
    await assertSucceeds(write("admin", paper("admin")));
  });

  it("is refused to everyone else", async () => {
    for (const uid of [
      "teacherB",
      "seniorOther",
      "studentA",
      "parentA",
      "spectator",
      "outsiderAdmin",
    ])
      await assertFails(write(uid, paper(uid)));
  });

  it("refuses a malformed paper", async () => {
    await assertFails(write("teacherA", paper("teacherB")));
    await assertFails(
      write(
        "teacherA",
        paper("teacherA", "studentA", { writtenAt: minutesFromNow(-1) }),
      ),
    );
    await assertFails(write("teacherA", paper("teacherA", "studentA2")));
    await assertFails(
      write(
        "teacherA",
        paper("teacherA", "studentA", { institutionId: "inst2" }),
      ),
    );
    await assertFails(
      write("teacherA", paper("teacherA", "studentA", { extra: true })),
    );
    await assertFails(
      write("teacherA", paper("teacherA", "studentA", { answers: ["a"] })),
    );
    await assertFails(
      write("teacherA", paper("teacherA", "studentA", { partialMarks: "no" })),
    );
    await assertFails(
      write("teacherA", paper("teacherA", "studentA", { keyRevision: 0 })),
    );
    const tooMany = Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [`q${i}`, "incorrect"]),
    );
    await assertFails(
      write("teacherA", paper("teacherA", "studentA", { results: tooMany })),
    );
  });

  it("is refused once the exam is finalized, and staff may still delete it", async () => {
    await seedExam({
      status: "finalized",
      finalizedAt: minutesFromNow(-5),
      questionStats: {},
      papersKept: true,
    });
    await assertFails(write("teacherA", paper("teacherA")));
    await assertFails(write("admin", paper("admin")));
  });

  it("fits a grading batch of 150 students: a grade and a paper each, and the audit entry", async () => {
    const batch = writeBatch(as("teacherA"));
    const db = as("teacherA");
    for (let i = 0; i < 150; i += 1) {
      const studentId = `student${i}`;
      const out = autoGradeFields({
        institutionId: INST,
        attempt: {
          studentId,
          studentName: studentId,
          classId: CLASS_A,
          status: "submitted",
          deadlineAtMs: Date.now(),
          answers: { q1: ["a"] },
        },
        questions,
        key: KEY.answers,
        exam: { releaseMode: "manual", keyRevision: 1 },
        grader: { uid: "teacherA", name: "Teacher A" },
        nowMs: Date.now(),
        markers: {
          serverTime: serverTimestamp(),
          timestampOf: (ms) => new Date(ms),
        },
      });
      batch.set(doc(db, subPath(`grades/${studentId}`)), out.fields);
      batch.set(doc(db, paperPath(studentId)), paper("teacherA", studentId));
    }
    await assertSucceeds(batch.commit());
  });
});

describe("deleting a paper", () => {
  it("is allowed for the exam’s staff, even after Finalize, and refused to the student and the spectator", async () => {
    await seedDoc(subPath("grades/studentA"), gradeDoc());
    const del = (uid: string) => {
      const b = writeBatch(as(uid));
      b.delete(doc(as(uid), paperPath("studentA")));
      return b.commit();
    };
    await assertFails(del("studentA"));
    await assertFails(del("spectator"));
    await seedExam({
      status: "finalized",
      finalizedAt: minutesFromNow(-5),
      questionStats: {},
      papersKept: true,
    });
    await assertSucceeds(del("teacherA"));
  });
});
