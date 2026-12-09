import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  updateDoc,
} from "firebase/firestore";
import {
  CLASS_A,
  INST,
  KEY,
  QUESTIONS,
  as,
  assertFails,
  assertSucceeds,
  attemptDoc,
  examPath,
  gradeDoc,
  minutesFromNow,
  resetAndSeedUsers,
  seedDoc,
  seedExam,
  startEnv,
  stopEnv,
  subPath,
} from "./helpers";

// A student's review of their own paper (EXAM_PAPER_REVIEW_SPEC.md §6, §7, R11–R16, D8): the student reads their own
// paper, the questions and the picture packs once the exam has review on, the close plus 120 minutes has passed and their
// own score is released; never a parent, another student or the answer key. Review turns on (never off), and staff can't
// stretch a running attempt past the close plus 120 minutes.

const PAPER = (uid: string) => subPath(`papers/${uid}`);
const QUESTIONS_PATH = subPath("content/questions");
const PACK = subPath("content/images_1");
const KEY_PATH = subPath("private/key");
const read = (uid: string, path: string) => getDoc(doc(as(uid), path));

const paperDoc = (studentId: string) => ({
  institutionId: INST,
  studentId,
  studentName: `Student ${studentId}`,
  classId: CLASS_A,
  answers: { q1: ["a"] },
  results: { q1: "correct", q2: "unanswered" },
  partialMarks: false,
  keyRevision: 1,
  writtenBy: "teacherA",
  writtenAt: minutesFromNow(-200),
});

/** A closed exam whose review window has passed (closed 121 minutes ago). */
const closedLongAgo = {
  status: "closed",
  opensAt: minutesFromNow(-300),
  closesAt: minutesFromNow(-121),
};

async function seedReview(
  exam: Record<string, unknown>,
  grade: Record<string, unknown> | null = {},
  withPaper = true,
) {
  await seedExam(exam);
  await seedDoc(QUESTIONS_PATH, QUESTIONS);
  await seedDoc(KEY_PATH, KEY);
  await seedDoc(PACK, {
    revision: 1,
    updatedAt: minutesFromNow(-300),
    images: {},
  });
  if (withPaper) await seedDoc(PAPER("studentA"), paperDoc("studentA"));
  await seedDoc(PAPER("studentA2"), paperDoc("studentA2"));
  if (grade) await seedDoc(subPath("grades/studentA"), gradeDoc(grade));
}

const reviewReads = (uid: string) => [
  read(uid, PAPER("studentA")),
  read(uid, QUESTIONS_PATH),
  read(uid, PACK),
];

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(resetAndSeedUsers);

describe("the student review", () => {
  it("lets the student read their own paper, the questions and a picture pack once it is open", async () => {
    await seedReview({ ...closedLongAgo, review: true });
    for (const r of reviewReads("studentA")) await assertSucceeds(r);
  });

  it("also opens on a finalized exam", async () => {
    await seedReview({
      ...closedLongAgo,
      status: "finalized",
      papersKept: true,
      review: true,
    });
    for (const r of reviewReads("studentA")) await assertSucceeds(r);
  });

  it("opens even when the score was entered by hand and there is no paper (R10)", async () => {
    await seedReview(
      { ...closedLongAgo, review: true },
      { method: "manual" },
      false,
    );
    await assertSucceeds(read("studentA", QUESTIONS_PATH));
    await assertSucceeds(read("studentA", PAPER("studentA"))); // no paper: the read is allowed and finds nothing
  });

  it("stays shut before the close plus 120 minutes", async () => {
    await seedReview({
      status: "closed",
      opensAt: minutesFromNow(-300),
      closesAt: minutesFromNow(-119),
      review: true,
    });
    for (const r of reviewReads("studentA")) await assertFails(r);
  });

  it("stays shut with review off, and on an exam from before the review (no field)", async () => {
    await seedReview({ ...closedLongAgo, review: false });
    for (const r of reviewReads("studentA")) await assertFails(r);
    await seedReview({ ...closedLongAgo });
    for (const r of reviewReads("studentA")) await assertFails(r);
  });

  it("stays shut while the score is not released, or with no score at all", async () => {
    await seedReview({ ...closedLongAgo, review: true }, { releaseAt: null });
    for (const r of reviewReads("studentA")) await assertFails(r);
    await seedReview(
      { ...closedLongAgo, review: true },
      { releaseAt: minutesFromNow(30) },
    );
    for (const r of reviewReads("studentA")) await assertFails(r);
    await seedReview({ ...closedLongAgo, review: true }, null);
    for (const r of reviewReads("studentA")) await assertFails(r);
  });

  it("never shows another student’s paper, the key, or the list of packs", async () => {
    await seedReview({ ...closedLongAgo, review: true });
    await assertFails(read("studentA", PAPER("studentA2")));
    await assertFails(read("studentA", KEY_PATH));
    await assertFails(getDocs(collection(as("studentA"), subPath("content"))));
    await assertFails(getDocs(collection(as("studentA"), subPath("papers"))));
  });

  it("is never open to a parent or to a student without a released score of their own", async () => {
    await seedReview({ ...closedLongAgo, review: true });
    for (const uid of ["parentA", "studentA2", "studentB"]) {
      for (const r of reviewReads(uid)) await assertFails(r);
    }
  });
});

describe("the review setting", () => {
  const patch = (uid: string, data: Record<string, unknown>) =>
    updateDoc(doc(as(uid), examPath()), data);

  it("turns on at any status, by the exam’s staff only, and never off (R12, R14)", async () => {
    await seedExam({ status: "closed" });
    await assertFails(patch("studentA", { review: true }));
    await assertFails(patch("teacherB", { review: true }));
    await assertSucceeds(patch("teacherA", { review: true }));
    await assertFails(patch("teacherA", { review: false }));
    await assertFails(patch("admin", { review: deleteField() }));
    await assertFails(patch("teacherA", { review: "on" }));
  });

  it("turns on after Finalize only when the papers were kept (R16)", async () => {
    const finalized = {
      ...closedLongAgo,
      status: "finalized",
      finalizedAt: minutesFromNow(-60),
      questionStats: {},
    };
    await seedExam({ ...finalized, papersKept: true });
    await assertSucceeds(patch("teacherA", { review: true }));
    await seedExam(finalized);
    await assertFails(patch("teacherA", { review: true }));
    await assertSucceeds(patch("teacherA", { releaseAt: minutesFromNow(5) }));
    await assertFails(patch("teacherA", { title: "Renamed" }));
  });
});

describe("extra time near the close (D8)", () => {
  const extend = (deadlineMinutes: number, extra: number) =>
    updateDoc(doc(as("teacherA"), subPath("attempts/studentA")), {
      deadlineAt: minutesFromNow(deadlineMinutes),
      extraMinutes: extra,
    });

  it("never moves a running attempt past the close plus 120 minutes", async () => {
    await seedExam({
      opensAt: minutesFromNow(-100),
      closesAt: minutesFromNow(-10),
    });
    await seedDoc(
      subPath("attempts/studentA"),
      attemptDoc({ deadlineAt: minutesFromNow(5) }),
    );
    await assertFails(extend(115, 110)); // the close plus 125 minutes
    await assertSucceeds(extend(105, 100)); // the close plus 115 minutes
  });
});
