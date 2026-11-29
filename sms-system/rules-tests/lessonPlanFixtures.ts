import {
  doc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { DEPT, INST, as } from "./helpers";

// Shared fixtures for the lesson plan rules tests (lessonPlans.rules.test.ts and lessonPlansListing.rules.test.ts): the
// paths, a stored plan, what an author sends, a body, and a few write helpers.

export const PLAN = "plan1";
export const planPath = (id = PLAN) => `institutions/${INST}/lessonPlans/${id}`;
export const bodyPath = (id = PLAN, docId = "current") =>
  `${planPath(id)}/body/${docId}`;
export const plansPath = `institutions/${INST}/lessonPlans`;
export const templatePath = `institutions/${INST}/lessonPlanSettings/template`;
export const long = (n: number) => "x".repeat(n);
export const past = Timestamp.fromMillis(Date.now() - 60_000);

export const stored = (over: Record<string, unknown> = {}) => ({
  institutionId: INST,
  title: "Fractions",
  subjectId: "s1",
  subjectName: "Maths",
  classIds: ["classA"],
  classNames: ["5A"],
  termId: "t1",
  termName: "Term 1",
  lessonDates: ["2026-09-14"],
  firstLessonDate: "2026-09-14",
  week: 2,
  status: "draft",
  templateVersion: 0,
  teacherId: "teacherA",
  teacherName: "A",
  teacherRole: "regular_teacher",
  departmentId: DEPT,
  attachments: [],
  attachmentIds: [],
  hasReflection: false,
  createdBy: "teacherA",
  createdByRole: "regular_teacher",
  createdAt: past,
  updatedAt: past,
  ...over,
});

// What an author sends when creating: the stored shape with server times.
export const created = (
  uid: string,
  role: string,
  over: Record<string, unknown> = {},
) => {
  const base = stored({
    teacherId: uid,
    createdBy: uid,
    teacherRole: role,
    createdByRole: role,
    ...over,
  });
  return {
    ...base,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
};

export const body = (over: Record<string, unknown> = {}) => ({
  objectives: ["Add fractions"],
  keyConcepts: [],
  priorKnowledge: "",
  activities: [],
  materials: [],
  links: [],
  linked: [],
  assessment: [],
  successCriteria: "",
  differentiation: { ready: "", nearReady: "", notReady: "" },
  homework: { text: "" },
  notes: "",
  updatedAt: serverTimestamp(),
  ...over,
});

export const patch = (uid: string, data: Record<string, unknown>, id = PLAN) =>
  updateDoc(doc(as(uid), planPath(id)), {
    updatedAt: serverTimestamp(),
    ...data,
  });

export function createWithBody(
  db: Firestore,
  plan: Record<string, unknown>,
  id = PLAN,
) {
  const batch = writeBatch(db);
  batch.set(doc(db, planPath(id)), plan);
  batch.set(doc(db, bodyPath(id)), body());
  return batch.commit();
}
