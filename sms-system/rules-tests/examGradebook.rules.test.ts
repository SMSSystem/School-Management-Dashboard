import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  Timestamp,
  deleteDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  where,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  EXAM,
  INST,
  as,
  assertFails,
  assertSucceeds,
  examPath,
  onlineExam,
  resetAndSeedUsers,
  seedDoc,
  seedExam,
  startEnv,
  stopEnv,
} from "./helpers";
import { resultFieldsFor } from "../src/lib/examGradingLogic";
import { ownColumnAtPublish } from "../src/lib/examGradebookChoice";
import { averageScoreFields, newAverageFields } from "../src/lib/examsAverage";

// Exams in the Gradebook, PR EG-A1 (docs/miscellaneous-specs/EXAMS_IN_GRADEBOOK_SPEC.md section 7): the exam's
// Gradebook fields, changing them after Finalize, and a co-teacher of the subject updating an exam's results entry
// (EG17). The entries are built with the function the results screen uses, so the screen and the rules can't drift.
// The exam (helpers.ts) belongs to teacherA, department dept1, class A, subject subj1; teacherB also teaches subj1
// unless a test says otherwise.

const resultPath = (uid: string) =>
  `institutions/${INST}/results/exam_${EXAM}_${uid}`;
const column = { id: "col1", maxScore: 50, columnWeight: 20 };

const examResult = (
  grader: string,
  update: boolean,
  withColumn: boolean,
  score = 18,
) =>
  resultFieldsFor({
    exam: {
      id: EXAM,
      institutionId: INST,
      termId: "term1",
      subjectId: "subj1",
      classId: "classA",
      className: "Class A",
      departmentId: "dept1",
      title: "Unit 3 Quiz",
      subjectName: "Maths",
      date: "2026-11-02",
    },
    student: { studentId: "studentA", studentName: "Student A" },
    score,
    maxScore: 20,
    grader: { uid: grader, name: grader },
    update,
    serverTime: serverTimestamp(),
    column: withColumn ? column : null,
  }).fields;

beforeAll(async () => {
  await startEnv();
});
afterAll(async () => {
  await stopEnv();
});
beforeEach(async () => {
  await resetAndSeedUsers();
  await seedDoc(`institutions/${INST}/subjects/subj1`, {
    name: "Maths",
    teacherIds: ["teacherA", "teacherB"],
    institutionId: INST,
  });
});

describe("the exam Gradebook fields", () => {
  let n = 0;
  // Each a new exam, so every write is a create.
  const create = (fields: Record<string, unknown>) =>
    setDoc(
      doc(as("teacherA"), examPath(`new-${++n}`)),
      onlineExam({
        teacherId: "teacherA",
        review: true,
        createdBy: "teacherA",
        ...fields,
      }),
    );

  it("allows no choice, none, and a mode with its column", async () => {
    await assertSucceeds(create({}));
    await assertSucceeds(create({ gradebookMode: "none" }));
    await assertSucceeds(
      create({ gradebookMode: "column", gradebookColumnId: "col1" }),
    );
    await assertSucceeds(
      create({
        gradebookMode: "own_column",
        gradebookColumnId: `exam_${EXAM}`,
      }),
    );
  });

  it("refuses an unknown mode, a mode without its column, and a column that is not a string", async () => {
    await assertFails(create({ gradebookMode: "somewhere" }));
    await assertFails(create({ gradebookMode: "column" }));
    await assertFails(
      create({ gradebookMode: "column", gradebookColumnId: "" }),
    );
    await assertFails(
      create({ gradebookMode: "column", gradebookColumnId: 7 }),
    );
  });

  it("lets a finalized exam change its Gradebook choice, and nothing else new", async () => {
    await seedExam({
      status: "finalized",
      finalizedAt: Timestamp.now(),
      questionStats: {},
      papersKept: true,
      review: true,
    });
    const ref = doc(as("teacherA"), examPath());
    await assertSucceeds(
      updateDoc(ref, { gradebookMode: "column", gradebookColumnId: "col1" }),
    );
    await assertFails(updateDoc(ref, { title: "Renamed" }));
  });
});

describe("an own column's weight, and making it at publish (EG-A2)", () => {
  let n = 0;
  const create = (fields: Record<string, unknown>) =>
    setDoc(
      doc(as("teacherA"), examPath(`weight-${++n}`)),
      onlineExam({
        teacherId: "teacherA",
        review: true,
        createdBy: "teacherA",
        ...fields,
      }),
    );
  const own = {
    gradebookMode: "own_column",
    gradebookColumnId: `exam_${EXAM}`,
  };

  it("allows a whole-number weight from 0 to 100, and refuses anything else", async () => {
    await assertSucceeds(create({ ...own, gradebookWeight: 0 }));
    await assertSucceeds(create({ ...own, gradebookWeight: 100 }));
    await assertFails(create({ ...own, gradebookWeight: 101 }));
    await assertFails(create({ ...own, gradebookWeight: -1 }));
    await assertFails(create({ ...own, gradebookWeight: 12.5 }));
    await assertFails(create({ ...own, gradebookWeight: "20" }));
  });

  it("lets the teacher publish the exam and make its column in one batch", async () => {
    await seedExam({
      status: "draft",
      review: true,
      ...own,
      gradebookWeight: 20,
    });
    const plan = ownColumnAtPublish(
      {
        id: EXAM,
        institutionId: INST,
        subjectId: "subj1",
        title: "Unit 3 Quiz",
        totalPoints: 2,
        gradebookMode: "own_column",
        gradebookWeight: 20,
      },
      [],
      "teacherA",
    );
    const db = as("teacherA");
    const batch = writeBatch(db);
    batch.update(doc(db, examPath()), { status: "published" });
    batch.set(
      doc(
        db,
        `institutions/${INST}/gradebooks/classA_subj1_term1/columns/${plan!.columnId}`,
      ),
      {
        ...plan!.create,
        createdAt: serverTimestamp(),
      },
    );
    await assertSucceeds(batch.commit());
  });
});

describe("freeing a deleted exam's column (EG11, EG12)", () => {
  const colPath = `institutions/${INST}/gradebooks/classA_subj1_term1/columns/col1`;
  beforeEach(async () => {
    await seedDoc(colPath, {
      label: "Quiz",
      assessmentType: "exam",
      maxScore: 10,
      columnWeight: 10,
      order: 1,
      institutionId: INST,
      subjectId: "subj1",
      createdBy: "teacherB",
      examId: EXAM,
    });
  });

  it("lets a teacher unmark a picked column, or mark it exam deleted", async () => {
    const db = as("teacherA");
    await assertSucceeds(updateDoc(doc(db, colPath), { examDeleted: true }));
    await assertSucceeds(
      updateDoc(doc(db, colPath), { examId: deleteField() }),
    );
  });
});

describe("changing the Gradebook choice (EG5, EG11, PR EG-C1)", () => {
  const colPath = (id: string) =>
    `institutions/${INST}/gradebooks/classA_subj1_term1/columns/${id}`;
  const columnOf = (createdBy: string) => ({
    label: "Unit 3 Quiz",
    assessmentType: "exam",
    maxScore: 20,
    columnWeight: 20,
    order: 1,
    institutionId: INST,
    subjectId: "subj1",
    createdBy,
    examId: EXAM,
  });
  beforeEach(async () => {
    await seedExam({
      status: "published",
      gradebookMode: "own_column",
      gradebookColumnId: `exam_${EXAM}`,
      gradebookWeight: 20,
    });
    // Made at publish by another of the exam's staff, so teacherA is not its maker.
    await seedDoc(colPath(`exam_${EXAM}`), columnOf("seniorSame"));
  });

  it("lets the exam's staff delete its own column, though another made it", async () => {
    await assertSucceeds(
      deleteDoc(doc(as("teacherA"), colPath(`exam_${EXAM}`))),
    );
  });

  it("refuses a teacher who doesn't run the exam", async () => {
    await assertFails(deleteDoc(doc(as("teacherB"), colPath(`exam_${EXAM}`))));
    await assertFails(
      deleteDoc(doc(as("seniorOther"), colPath(`exam_${EXAM}`))),
    );
  });

  it("refuses a column that isn't the exam's own, even marked with it", async () => {
    await seedDoc(colPath("col1"), columnOf("seniorSame"));
    await seedDoc(colPath("exam_other"), columnOf("seniorSame"));
    await assertFails(deleteDoc(doc(as("teacherA"), colPath("col1"))));
    await assertFails(deleteDoc(doc(as("teacherA"), colPath("exam_other"))));
  });

  it("lets a teacher of the subject list the exam's results entries", async () => {
    await seedDoc(resultPath("studentA"), {
      ...examResult("teacherA", false, true),
      createdAt: Timestamp.now(),
    });
    await assertSucceeds(
      getDocs(
        query(
          collection(as("teacherB"), `institutions/${INST}/results`),
          where("examId", "==", EXAM),
        ),
      ),
    );
  });
});

describe("an online exam's class, subject and term while in the Gradebook (EG20, PR EG-C2b)", () => {
  const inColumn = { gradebookMode: "column", gradebookColumnId: "col1" };
  const edit = (fields: Record<string, unknown>) =>
    updateDoc(doc(as("teacherA"), examPath()), fields);

  it("refuses a change on a published or closed exam in a column, the Exams column or its own column", async () => {
    for (const status of ["published", "closed"]) {
      await seedExam({ status, ...inColumn });
      await assertFails(edit({ classId: "classB" }));
      await assertFails(edit({ subjectId: "subj2" }));
      await assertFails(edit({ termId: "term2" }));
    }
    await seedExam({
      gradebookMode: "exams_average",
      gradebookColumnId: "exams_average",
    });
    await assertFails(edit({ classId: "classB" }));
    await seedExam({
      gradebookMode: "own_column",
      gradebookColumnId: `exam_${EXAM}`,
    });
    await assertFails(edit({ termId: "term2" }));
  });

  it("still lets it change its title and its Gradebook choice", async () => {
    await seedExam(inColumn);
    await assertSucceeds(edit({ title: "Renamed" }));
    await assertSucceeds(
      edit({
        gradebookMode: "none",
        gradebookColumnId: deleteField(),
      }),
    );
  });

  it("allows the change once it is Not in the Gradebook, on a draft, and on a schedule-only exam", async () => {
    await seedExam({ gradebookMode: "none" });
    await assertSucceeds(edit({ classId: "classB" }));
    await seedExam({ status: "draft", ...inColumn });
    await assertSucceeds(edit({ classId: "classB" }));
    await seedExam({ status: "published" });
    await assertSucceeds(edit({ classId: "classB" }));
    await seedExam({ online: false, ...inColumn });
    await assertSucceeds(edit({ classId: "classB" }));
  });
});

describe("the exam form's assignments query (EG14)", () => {
  // useExamGradebookOptions.ts: the class, subject and term's Gradebook-graded assignments; a teacher adds teacherId.
  const assignmentsOf = (uid: string, owner?: string) =>
    query(
      collection(as(uid), `institutions/${INST}/assignments`),
      where("classId", "==", "classA"),
      where("subjectId", "==", "subj1"),
      where("termId", "==", "term1"),
      where("gradingMode", "==", "gradebook"),
      ...(owner ? [where("teacherId", "==", owner)] : []),
    );

  beforeEach(async () => {
    for (const [id, teacherId] of [
      ["asgA", "teacherA"],
      ["asgB", "teacherB"],
    ]) {
      await seedDoc(`institutions/${INST}/assignments/${id}`, {
        institutionId: INST,
        classId: "classA",
        subjectId: "subj1",
        termId: "term1",
        departmentId: "dept1",
        teacherId,
        teacherRole: "regular_teacher",
        gradingMode: "gradebook",
        gradebookColumnId: `col_${id}`,
        status: "published",
      });
    }
  });

  it("a teacher may list their own assignments", async () => {
    await assertSucceeds(getDocs(assignmentsOf("teacherA", "teacherA")));
  });

  it("a teacher may not list the class's assignments without saying whose", async () => {
    await assertFails(getDocs(assignmentsOf("teacherA")));
  });

  it("an administrator may list the class's assignments", async () => {
    await assertSucceeds(getDocs(assignmentsOf("admin")));
  });
});

describe("an Exams average entry (EG8, EG17, PR EG-B1)", () => {
  const avgPath = `institutions/${INST}/results/examsavg_classA_subj1_term1_studentA`;
  const fields = (teacher: string, score: number) =>
    newAverageFields({
      institutionId: INST,
      classId: "classA",
      className: "Class A",
      subjectId: "subj1",
      termId: "term1",
      departmentId: "dept1",
      studentId: "studentA",
      studentName: "Student A",
      score,
      columnWeight: 20,
      teacher: { uid: teacher, name: teacher },
      serverTime: serverTimestamp(),
    });

  it("a teacher of the subject may make a student's average", async () => {
    await assertSucceeds(
      setDoc(doc(as("teacherA"), avgPath), fields("teacherA", 72.5)),
    );
  });

  it("another teacher of the subject may update it, keeping its owner", async () => {
    await seedDoc(avgPath, {
      ...fields("teacherA", 72.5),
      createdAt: Timestamp.now(),
    });
    await assertSucceeds(
      updateDoc(doc(as("teacherB"), avgPath), averageScoreFields(80, 25)),
    );
    await assertFails(
      updateDoc(doc(as("teacherB"), avgPath), { teacherId: "teacherB" }),
    );
  });

  it("a teacher may delete an average that no exam counts toward any more", async () => {
    await seedDoc(avgPath, {
      ...fields("teacherA", 72.5),
      createdAt: Timestamp.now(),
    });
    await assertSucceeds(deleteDoc(doc(as("teacherB"), avgPath)));
  });
});

describe("an exam results entry in a column (EG17)", () => {
  beforeEach(async () => {
    await seedExam();
    await seedDoc(resultPath("studentA"), examResult("teacherA", false, false));
  });

  it("lets a co-teacher of the subject move it into a column and update its score", async () => {
    await assertSucceeds(
      updateDoc(
        doc(as("teacherB"), resultPath("studentA")),
        examResult("teacherB", true, true),
      ),
    );
    await assertSucceeds(
      updateDoc(
        doc(as("teacherB"), resultPath("studentA")),
        examResult("teacherB", true, true, 20),
      ),
    );
  });

  it("refuses a co-teacher changing the entry's owner or its other fields", async () => {
    const ref = doc(as("teacherB"), resultPath("studentA"));
    await assertFails(
      updateDoc(ref, {
        ...examResult("teacherB", true, true),
        teacherId: "teacherB",
      }),
    );
    await assertFails(
      updateDoc(ref, {
        ...examResult("teacherB", true, true),
        assessmentName: "Renamed",
      }),
    );
  });

  it("refuses a teacher who does not teach the subject", async () => {
    await seedDoc(`institutions/${INST}/subjects/subj1`, {
      name: "Maths",
      teacherIds: ["teacherA"],
      institutionId: INST,
    });
    await assertFails(
      updateDoc(
        doc(as("teacherB"), resultPath("studentA")),
        examResult("teacherB", true, true),
      ),
    );
  });

  it("still refuses a co-teacher updating another teacher's typed result", async () => {
    const typed = `institutions/${INST}/results/typed1`;
    await seedDoc(typed, {
      studentId: "studentA",
      studentName: "Student A",
      teacherId: "teacherA",
      teacherName: "A",
      classId: "classA",
      className: "Class A",
      termId: "term1",
      institutionId: INST,
      departmentId: "dept1",
      subjectId: "subj1",
      assessmentName: "col2",
      assessmentType: "coursework",
      score: 5,
      maxScore: 10,
      gradebookColumnId: "col2",
      columnWeight: 10,
      source: "gradebook",
    });
    await assertFails(updateDoc(doc(as("teacherB"), typed), { score: 6 }));
  });

  it("lets a co-teacher change the column's weight on it, as the Gradebook's save does", async () => {
    const ref = doc(as("teacherB"), resultPath("studentA"));
    await assertSucceeds(updateDoc(ref, examResult("teacherB", true, true)));
    await assertSucceeds(updateDoc(ref, { columnWeight: 30, weight: 30 }));
  });
});

describe("deleting an exam's results entry", () => {
  const typed = `institutions/${INST}/results/typed1`;
  beforeEach(async () => {
    await seedExam();
    await seedDoc(resultPath("studentA"), examResult("teacherA", false, true));
    await seedDoc(typed, {
      studentId: "studentA",
      teacherId: "teacherA",
      institutionId: INST,
      subjectId: "subj1",
      score: 5,
      maxScore: 10,
      gradebookColumnId: "col2",
      source: "gradebook",
    });
  });

  it("is refused to a teacher, even its writer, though it is in a Gradebook column", async () => {
    await assertFails(deleteDoc(doc(as("teacherA"), resultPath("studentA"))));
    await assertFails(deleteDoc(doc(as("teacherB"), resultPath("studentA"))));
  });

  it("is still allowed to an administrator", async () => {
    await assertSucceeds(deleteDoc(doc(as("admin"), resultPath("studentA"))));
  });

  it("leaves a typed Gradebook result deletable by a teacher, as before", async () => {
    await assertSucceeds(deleteDoc(doc(as("teacherB"), typed)));
  });
});
