import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import {
  DEPT,
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import { planPath, plansPath, stored } from "./lessonPlanFixtures";

// The lesson plan list queries (hooks/useLessonPlans.ts, lib/lessonPlanQueries.ts, LESSON_PLANS_FEATURE_SPEC.md section
// 9): a query is refused in full unless its filters prove every plan it could return is readable, so each role's query
// shapes are checked here, with the review counts and the admin's one-term outdated check.

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seedDoc("users/seniorNoDept", {
    role: "senior_teacher",
    institutionId: INST,
    status: "active",
  });
  await seedDoc(planPath(), stored());
});

describe("listing", () => {
  const newest = [orderBy("firstLessonDate", "desc"), limit(100)];
  const list = (uid: string, ...filters: QueryConstraint[]) =>
    getDocs(query(collection(as(uid), plansPath), ...filters, ...newest));

  beforeEach(async () => {
    await seedDoc(
      planPath("p2"),
      stored({
        teacherId: "seniorSame",
        teacherRole: "senior_teacher",
        createdBy: "seniorSame",
      }),
    );
  });

  it("lets an admin and the spectator list every plan", async () => {
    await assertSucceeds(list("admin"));
    await assertSucceeds(list("spectator"));
  });

  it("lets a teacher list their own plans only", async () => {
    await assertSucceeds(
      list("teacherA", where("teacherId", "==", "teacherA")),
    );
    await assertFails(list("teacherA"));
    await assertFails(list("teacherA", where("teacherId", "==", "teacherB")));
  });

  it("lets a senior teacher list their own and their department's regular teachers' plans", async () => {
    await assertSucceeds(
      list("seniorSame", where("teacherId", "==", "seniorSame")),
    );
    await assertSucceeds(
      list(
        "seniorSame",
        where("departmentId", "==", DEPT),
        where("teacherRole", "==", "regular_teacher"),
      ),
    );
  });

  it("refuses a department list without the role filter, for another department, or with no department", async () => {
    await assertFails(list("seniorSame", where("departmentId", "==", DEPT)));
    await assertFails(
      list(
        "seniorOther",
        where("departmentId", "==", DEPT),
        where("teacherRole", "==", "regular_teacher"),
      ),
    );
    await assertFails(
      list(
        "seniorNoDept",
        where("departmentId", "==", DEPT),
        where("teacherRole", "==", "regular_teacher"),
      ),
    );
  });

  it("lets reviewers list and count the plans waiting for review", async () => {
    const waiting = where("status", "==", "submitted");
    const dept = [
      waiting,
      where("departmentId", "==", DEPT),
      where("teacherRole", "==", "regular_teacher"),
    ];
    await assertSucceeds(list("admin", waiting));
    await assertSucceeds(list("seniorSame", ...dept));
    const count = (uid: string, ...filters: QueryConstraint[]) =>
      getCountFromServer(query(collection(as(uid), plansPath), ...filters));
    await assertSucceeds(count("admin", waiting));
    await assertSucceeds(count("seniorSame", ...dept));
    await assertFails(count("seniorSame", waiting));
    await assertFails(count("seniorNoDept", ...dept));
    await assertFails(count("teacherA", waiting));
  });

  it("lets an admin list one term's plans for the outdated check", async () => {
    await assertSucceeds(list("admin", where("termId", "==", "t1")));
    await assertFails(list("teacherA", where("termId", "==", "t1")));
  });

  it("refuses students and parents", async () => {
    await assertFails(list("studentA"));
    await assertFails(list("parentA"));
  });
});
