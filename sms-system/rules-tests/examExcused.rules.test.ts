import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  INST,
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
import { excusedFields } from "../src/lib/examExcusedFields";

// Excused marks (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md EG16, 4.3, 7, PR EG-B2): made and removed by the
// exam's staff while the exam is in the Exams column, never for a student with a score, never changed; read by staff,
// the student and a linked parent. The fields are built with the function the results screen uses.

const path = (uid: string) => subPath(`excused/${uid}`);
const mark = (writer: string, over: Record<string, unknown> = {}) => ({
  ...excusedFields({
    institutionId: INST,
    studentId: "studentA",
    actor: { uid: writer, name: writer },
    reason: "Ill on the day",
    serverTime: serverTimestamp(),
  }),
  ...over,
});
const give = (writer: string, over: Record<string, unknown> = {}) =>
  setDoc(doc(as(writer), path("studentA")), mark(writer, over));

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seedExam({
    gradebookMode: "exams_average",
    gradebookColumnId: "exams_average",
    gradebookWeight: 20,
  });
});

describe("marking a student excused", () => {
  it("lets the exam's teacher, a senior teacher of its department and an administrator mark one", async () => {
    for (const uid of ["teacherA", "seniorSame", "admin"]) {
      await assertSucceeds(give(uid));
      await deleteDoc(doc(as("admin"), path("studentA")));
    }
  });

  it("refuses other teachers, students, parents and the spectator", async () => {
    for (const uid of [
      "teacherB",
      "seniorOther",
      "studentA",
      "parentA",
      "spectator",
      "outsiderAdmin",
    ])
      await assertFails(give(uid));
  });

  it("refuses an exam outside the Exams column", async () => {
    await seedExam({
      gradebookMode: "own_column",
      gradebookColumnId: "exam_exam1",
      gradebookWeight: 20,
    });
    await assertFails(give("teacherA"));
  });

  it("refuses a student who already has a score", async () => {
    await seedDoc(subPath("grades/studentA"), gradeDoc());
    await assertFails(give("teacherA"));
  });

  it("keeps the fields of 4.3, attributed to the writer at the server time", async () => {
    await assertFails(give("teacherA", { excusedBy: "teacherB" }));
    await assertFails(give("teacherA", { excusedAt: minutesFromNow(-1) }));
    await assertFails(give("teacherA", { studentId: "studentA2" }));
    await assertFails(give("teacherA", { reason: "x".repeat(201) }));
    await assertFails(give("teacherA", { score: 0 }));
    const noReason: Record<string, unknown> = { ...mark("teacherA") };
    delete noReason.reason;
    await assertSucceeds(
      setDoc(doc(as("teacherA"), path("studentA")), noReason),
    );
  });

  it("is never changed, only removed by the exam's staff", async () => {
    await assertSucceeds(give("teacherA"));
    await assertFails(
      updateDoc(doc(as("teacherA"), path("studentA")), { reason: "Changed" }),
    );
    for (const uid of ["teacherB", "studentA", "parentA", "spectator"])
      await assertFails(deleteDoc(doc(as(uid), path("studentA"))));
    await assertSucceeds(deleteDoc(doc(as("teacherA"), path("studentA"))));
  });
});

describe("reading excused marks", () => {
  beforeEach(async () => {
    await seedDoc(path("studentA"), {
      ...mark("teacherA"),
      excusedAt: minutesFromNow(-5),
    });
  });

  it("lets any staff, the spectator, the student and a linked parent read one", async () => {
    for (const uid of [
      "teacherA",
      "teacherB",
      "seniorOther",
      "admin",
      "spectator",
      "studentA",
      "parentA",
    ])
      await assertSucceeds(getDoc(doc(as(uid), path("studentA"))));
  });

  it("hides it from other students and parents, other schools and strangers", async () => {
    for (const uid of ["studentA2", "studentB", "parentB", "outsiderAdmin"])
      await assertFails(getDoc(doc(as(uid), path("studentA"))));
    await assertFails(getDoc(doc(anonymous(), path("studentA"))));
  });

  it("lets a teacher who isn't the exam's list them, as a recompute does", async () => {
    await assertSucceeds(
      getDocs(collection(as("teacherB"), subPath("excused"))),
    );
    await assertFails(getDocs(collection(as("studentA"), subPath("excused"))));
  });
});
