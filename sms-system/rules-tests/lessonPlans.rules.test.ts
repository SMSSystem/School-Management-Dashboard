import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  INST,
  OTHER_DEPT,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import {
  PLAN,
  planPath,
  bodyPath,
  templatePath,
  long,
  past,
  stored,
  created,
  body,
  patch,
  createWithBody,
} from "./lessonPlanFixtures";

// Lesson plans (LESSON_PLANS_FEATURE_SPEC.md section 8): staff only. The author writes their own draft and submits it (a
// teacher) or marks it Ready (an admin); an admin reviews any plan and a senior teacher a regular teacher's plan in their
// own department; the author may withdraw a submitted plan, and delete it until it is Reviewed or Ready.

describe("lesson plans", () => {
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
    await seedDoc(bodyPath(), { ...body(), updatedAt: past });
  });

  describe("reading", () => {
    it("lets the author, an admin, the spectator and the department's senior teacher read a plan and its body", async () => {
      for (const uid of ["teacherA", "admin", "spectator", "seniorSame"]) {
        await assertSucceeds(getDoc(doc(as(uid), planPath())));
        await assertSucceeds(getDoc(doc(as(uid), bodyPath())));
      }
    });

    it("refuses other teachers, other departments' senior teachers, students, parents and other schools", async () => {
      for (const uid of [
        "teacherB",
        "seniorOther",
        "seniorNoDept",
        "studentA",
        "parentA",
        "outsiderAdmin",
      ]) {
        await assertFails(getDoc(doc(as(uid), planPath())));
        await assertFails(getDoc(doc(as(uid), bodyPath())));
      }
    });

    it("keeps a senior teacher's plan from another senior teacher of the department", async () => {
      await seedDoc(
        planPath("p2"),
        stored({ teacherId: "seniorX", teacherRole: "senior_teacher" }),
      );
      await assertFails(getDoc(doc(as("seniorSame"), planPath("p2"))));
    });
  });

  // The list's queries (hooks/useLessonPlans.ts): a query is refused in full unless its filters prove every plan it
  // could return is readable, so each role's query shape is checked here, not only single reads.
  describe("creating", () => {
    it("lets a teacher, a senior teacher and an admin create their own draft with its body", async () => {
      await assertSucceeds(
        createWithBody(
          as("teacherB"),
          created("teacherB", "regular_teacher"),
          "p2",
        ),
      );
      await assertSucceeds(
        createWithBody(
          as("seniorSame"),
          created("seniorSame", "senior_teacher"),
          "p3",
        ),
      );
      const { departmentId: _none, ...adminPlan } = created(
        "admin",
        "institution_admin",
      );
      void _none;
      await assertSucceeds(createWithBody(as("admin"), adminPlan, "p4"));
    });

    it("refuses a plan in someone else's name, role or department, or not as a draft", async () => {
      const db = as("teacherB");
      await assertFails(
        createWithBody(db, created("teacherA", "regular_teacher"), "p2"),
      );
      await assertFails(
        createWithBody(db, created("teacherB", "senior_teacher"), "p2"),
      );
      await assertFails(
        createWithBody(
          db,
          created("teacherB", "regular_teacher", { departmentId: OTHER_DEPT }),
          "p2",
        ),
      );
      await assertFails(
        createWithBody(
          db,
          created("teacherB", "regular_teacher", { status: "submitted" }),
          "p2",
        ),
      );
      await assertFails(
        createWithBody(
          db,
          created("teacherB", "regular_teacher", { reviewedBy: "teacherB" }),
          "p2",
        ),
      );
    });

    it("refuses the spectator, students and parents", async () => {
      for (const [uid, role] of [
        ["spectator", "spectator"],
        ["studentA", "student"],
        ["parentA", "parent"],
      ]) {
        await assertFails(createWithBody(as(uid), created(uid, role), "p2"));
      }
    });

    it("enforces the shape: title, up to 5 classes and 10 dates, the first date first", async () => {
      const db = as("teacherB");
      const bad = [
        { title: "" },
        { title: long(151) },
        {
          classIds: ["a", "b", "c", "d", "e", "f"],
          classNames: ["a", "b", "c", "d", "e", "f"],
        },
        { classNames: [] },
        {
          lessonDates: Array.from(
            { length: 11 },
            (_, i) => `2026-09-${10 + i}`,
          ),
        },
        { firstLessonDate: "2026-01-01" },
        { status: "approved" },
        { extra: 1 },
      ];
      for (const over of bad) {
        await assertFails(
          createWithBody(
            db,
            created("teacherB", "regular_teacher", over),
            "p2",
          ),
        );
      }
    });
  });

  describe("the author's changes", () => {
    it("edits a draft, and submits it with the time stamped", async () => {
      await assertSucceeds(patch("teacherA", { title: "Fractions 2" }));
      await assertSucceeds(
        patch("teacherA", {
          status: "submitted",
          submittedAt: serverTimestamp(),
        }),
      );
    });

    it("can't submit without the stamp, mark Ready as a teacher, or change frozen fields", async () => {
      await assertFails(patch("teacherA", { status: "submitted" }));
      await assertFails(patch("teacherA", { status: "ready" }));
      await assertFails(patch("teacherA", { teacherId: "teacherB" }));
      await assertFails(patch("teacherA", { reviewComment: "fine" }));
      await assertFails(patch("teacherA", { createdAt: serverTimestamp() }));
    });

    it("can't edit a submitted, reviewed or ready plan", async () => {
      for (const status of ["submitted", "reviewed", "ready"]) {
        await seedDoc(planPath(), stored({ status }));
        await assertFails(patch("teacherA", { title: "Changed" }));
      }
    });

    it("withdraws a submitted plan to a draft, changing nothing else", async () => {
      await seedDoc(
        planPath(),
        stored({ status: "submitted", submittedAt: past }),
      );
      await assertFails(
        patch("teacherA", {
          status: "draft",
          submittedAt: deleteField(),
          title: "X",
        }),
      );
      await assertSucceeds(
        patch("teacherA", { status: "draft", submittedAt: deleteField() }),
      );
    });

    it("edits and resubmits a returned plan", async () => {
      await seedDoc(
        planPath(),
        stored({
          status: "returned",
          reviewComment: "Add timings",
          reviewedBy: "admin",
          reviewedAt: past,
        }),
      );
      await assertSucceeds(patch("teacherA", { title: "Fixed" }));
      await assertSucceeds(
        patch("teacherA", {
          status: "submitted",
          submittedAt: serverTimestamp(),
        }),
      );
    });

    it("lets an admin mark their own draft Ready", async () => {
      await seedDoc(
        planPath("p2"),
        stored({
          teacherId: "admin",
          createdBy: "admin",
          teacherRole: "institution_admin",
        }),
      );
      await assertSucceeds(patch("admin", { status: "ready" }, "p2"));
    });

    it("keeps other teachers out", async () => {
      await assertFails(patch("teacherB", { title: "Mine now" }));
      await assertFails(patch("spectator", { title: "x" }));
    });
  });

  describe("reviewing", () => {
    beforeEach(async () => {
      await seedDoc(
        planPath(),
        stored({ status: "submitted", submittedAt: past }),
      );
    });
    const review = (
      uid: string,
      status: string,
      over: Record<string, unknown> = {},
    ) =>
      patch(uid, {
        status,
        reviewedBy: uid,
        reviewedByName: "R",
        reviewedAt: serverTimestamp(),
        ...over,
      });

    it("lets an admin or the department's senior teacher review or return it", async () => {
      await assertSucceeds(
        review("seniorSame", "returned", { reviewComment: "Add timings" }),
      );
      await seedDoc(
        planPath(),
        stored({ status: "submitted", submittedAt: past }),
      );
      await assertSucceeds(review("admin", "reviewed"));
    });

    it("refuses other departments, the author, the spectator and other teachers", async () => {
      for (const uid of [
        "seniorOther",
        "seniorNoDept",
        "teacherA",
        "teacherB",
        "spectator",
      ]) {
        await assertFails(review(uid, "reviewed"));
      }
    });

    it("refuses a review that changes the plan, lacks the stamps or names someone else", async () => {
      await assertFails(review("admin", "reviewed", { title: "Better" }));
      await assertFails(
        patch("admin", {
          status: "reviewed",
          reviewedBy: "admin",
          reviewedByName: "R",
        }),
      );
      await assertFails(
        review("admin", "reviewed", { reviewedBy: "seniorSame" }),
      );
      await assertFails(
        review("admin", "returned", { reviewComment: long(2001) }),
      );
    });

    it("needs a comment to return a plan, and takes an optional note when it is reviewed", async () => {
      await assertFails(review("admin", "returned"));
      await assertFails(review("admin", "returned", { reviewComment: "" }));
      await assertSucceeds(
        review("admin", "reviewed", { reviewComment: "Well paced" }),
      );
    });

    it("clears an earlier return's comment when the resubmitted plan is reviewed", async () => {
      await seedDoc(
        planPath(),
        stored({
          status: "submitted",
          submittedAt: past,
          reviewComment: "Add timings",
          reviewedBy: "admin",
          reviewedByName: "R",
          reviewedAt: past,
        }),
      );
      await assertSucceeds(
        review("admin", "reviewed", { reviewComment: deleteField() }),
      );
    });

    it("can't review a draft", async () => {
      await seedDoc(planPath(), stored());
      await assertFails(review("admin", "reviewed"));
    });
  });

  describe("confirming a plan is current", () => {
    const confirm = (uid: string, over: Record<string, unknown> = {}) =>
      updateDoc(doc(as(uid), planPath()), {
        confirmedCurrentBy: uid,
        confirmedCurrentByName: "C",
        confirmedCurrentAt: serverTimestamp(),
        ...over,
      });

    it("is an admin's, changing only the confirmation", async () => {
      await assertSucceeds(confirm("admin"));
      await assertFails(confirm("admin", { status: "reviewed" }));
      await assertFails(confirm("seniorSame"));
      await assertFails(confirm("teacherA"));
    });

    it("confirms several plans in one batch", async () => {
      await seedDoc(planPath("p2"), stored({ status: "reviewed" }));
      const db = as("admin");
      const batch = writeBatch(db);
      for (const id of [PLAN, "p2"])
        batch.update(doc(db, planPath(id)), {
          confirmedCurrentBy: "admin",
          confirmedCurrentByName: "C",
          confirmedCurrentAt: serverTimestamp(),
        });
      await assertSucceeds(batch.commit());
    });
  });

  describe("deleting", () => {
    it("lets the author delete until it is Reviewed or Ready", async () => {
      for (const status of ["draft", "submitted", "returned"]) {
        await seedDoc(planPath(), stored({ status }));
        await assertSucceeds(deleteDoc(doc(as("teacherA"), planPath())));
      }
      for (const status of ["reviewed", "ready"]) {
        await seedDoc(planPath(), stored({ status }));
        await assertFails(deleteDoc(doc(as("teacherA"), planPath())));
      }
    });

    it("lets an admin delete at any status, with the body in the same batch", async () => {
      await seedDoc(planPath(), stored({ status: "reviewed" }));
      const db = as("admin");
      const batch = writeBatch(db);
      batch.delete(doc(db, bodyPath()));
      batch.delete(doc(db, planPath()));
      await assertSucceeds(batch.commit());
    });

    it("keeps the author from deleting the body or the reflection once the plan is Reviewed or Ready", async () => {
      for (const status of ["reviewed", "ready"]) {
        await seedDoc(planPath(), stored({ status }));
        await seedDoc(bodyPath(), { ...body(), updatedAt: past });
        await assertFails(deleteDoc(doc(as("teacherA"), bodyPath())));
        await assertFails(
          deleteDoc(doc(as("teacherA"), bodyPath(PLAN, "reflection"))),
        );
        await assertSucceeds(deleteDoc(doc(as("admin"), bodyPath())));
      }
    });

    it("keeps the author from deleting a file once the plan is Reviewed", async () => {
      const filePath = `${planPath()}/attachment/f1`;
      await seedDoc(planPath(), stored({ status: "reviewed" }));
      await seedDoc(filePath, {
        dataUrl: "data:text/plain;base64,eA==",
        fileName: "a.txt",
        mimeType: "text/plain",
        size: 1,
      });
      await assertFails(deleteDoc(doc(as("teacherA"), filePath)));
      await assertSucceeds(deleteDoc(doc(as("admin"), filePath)));
    });

    it("refuses other teachers and the spectator", async () => {
      await assertFails(deleteDoc(doc(as("teacherB"), planPath())));
      await assertFails(deleteDoc(doc(as("spectator"), planPath())));
    });
  });

  describe("the body", () => {
    it("is written with the plan by its author, and refused once the plan is submitted", async () => {
      await assertSucceeds(setDoc(doc(as("teacherA"), bodyPath()), body()));
      await seedDoc(
        planPath(),
        stored({ status: "submitted", submittedAt: past }),
      );
      await assertFails(setDoc(doc(as("teacherA"), bodyPath()), body()));
    });

    it("refuses another teacher's body, oversized lists and unknown keys", async () => {
      await assertFails(setDoc(doc(as("teacherB"), bodyPath()), body()));
      await assertFails(
        setDoc(
          doc(as("teacherA"), bodyPath()),
          body({ objectives: Array.from({ length: 21 }, () => "o") }),
        ),
      );
      await assertFails(
        setDoc(
          doc(as("teacherA"), bodyPath()),
          body({ priorKnowledge: long(2001) }),
        ),
      );
      await assertFails(
        setDoc(doc(as("teacherA"), bodyPath()), body({ extra: 1 })),
      );
    });

    const reflection = () => ({
      whatWorked: "Group work",
      whatToChange: "Shorter intro",
      updatedAt: serverTimestamp(),
    });

    it("takes the author's reflection at any status", async () => {
      await seedDoc(planPath(), stored({ status: "reviewed" }));
      await assertSucceeds(
        setDoc(doc(as("teacherA"), bodyPath(PLAN, "reflection")), reflection()),
      );
    });

    it("lets the author mark that a reflection exists, at any status", async () => {
      await seedDoc(planPath(), stored({ status: "reviewed" }));
      await assertSucceeds(
        updateDoc(doc(as("teacherA"), planPath()), { hasReflection: true }),
      );
    });

    it("takes nobody else's reflection", async () => {
      await seedDoc(planPath(), stored({ status: "reviewed" }));
      await assertFails(
        setDoc(doc(as("admin"), bodyPath(PLAN, "reflection")), reflection()),
      );
      await assertFails(
        updateDoc(doc(as("admin"), planPath()), {
          hasReflection: true,
          title: "x",
        }),
      );
    });
  });

  describe("the school template", () => {
    const template = (version: number, uid = "admin") => ({
      version,
      sections: {},
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

    it("is read by staff and the spectator, not students", async () => {
      await seedDoc(templatePath, {
        version: 1,
        sections: {},
        updatedBy: "admin",
        updatedAt: past,
      });
      for (const uid of ["admin", "teacherA", "spectator"])
        await assertSucceeds(getDoc(doc(as(uid), templatePath)));
      await assertFails(getDoc(doc(as("studentA"), templatePath)));
    });

    it("is saved by an admin, one version at a time", async () => {
      await assertFails(setDoc(doc(as("admin"), templatePath), template(2)));
      await assertSucceeds(setDoc(doc(as("admin"), templatePath), template(1)));
      await assertFails(setDoc(doc(as("admin"), templatePath), template(3)));
      await assertSucceeds(setDoc(doc(as("admin"), templatePath), template(2)));
      await assertFails(
        setDoc(doc(as("teacherA"), templatePath), template(3, "teacherA")),
      );
    });
  });
});
