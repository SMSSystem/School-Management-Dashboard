import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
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
  PLAN,
  body,
  bodyPath,
  created,
  past,
  planPath,
  stored,
} from "./lessonPlanFixtures";

// Lesson plan resources (LESSON_PLANS_FEATURE_SPEC.md sections 3, 7.2 and 7.4, LP3): files written in the plan's own
// batch while it is new, a draft or returned, never rewritten once it is reviewed or ready; the slot labels; and the
// homework's linked assignment.

const filePath = (id: string, plan = PLAN) =>
  `${planPath(plan)}/attachment/${id}`;
const file = {
  fileName: "plan.pdf",
  mimeType: "application/pdf",
  size: 10,
  dataUrl: "data:application/pdf;base64,AA==",
};
const meta = {
  id: "f1",
  fileName: "plan.pdf",
  mimeType: "application/pdf",
  size: 10,
};

beforeAll(startEnv);
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seedDoc(planPath(), stored());
  await seedDoc(bodyPath(), { ...body(), updatedAt: past });
});

describe("lesson plan files", () => {
  it("are created with a new plan, in the same batch", async () => {
    const db = as("teacherA");
    const batch = writeBatch(db);
    batch.set(
      doc(db, planPath("p2")),
      created("teacherA", "regular_teacher", {
        attachments: [meta],
        attachmentIds: ["f1"],
      }),
    );
    batch.set(doc(db, bodyPath("p2")), body());
    batch.set(doc(db, filePath("f1", "p2")), file);
    await assertSucceeds(batch.commit());
  });

  it("are added to a draft with the plan's own update", async () => {
    const db = as("teacherA");
    const batch = writeBatch(db);
    batch.update(doc(db, planPath()), {
      attachments: [meta],
      attachmentIds: ["f1"],
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, filePath("f1")), file);
    await assertSucceeds(batch.commit());
  });

  it("can't be rewritten once the plan is reviewed or ready", async () => {
    for (const status of ["reviewed", "ready", "submitted"]) {
      await seedDoc(
        planPath(),
        stored({ status, attachments: [meta], attachmentIds: ["f1"] }),
      );
      await assertFails(setDoc(doc(as("teacherA"), filePath("f1")), file));
    }
  });

  it("refuses a file whose id isn't in the plan's list, or another teacher's", async () => {
    await assertFails(setDoc(doc(as("teacherA"), filePath("f9")), file));
    await seedDoc(
      planPath(),
      stored({ attachments: [meta], attachmentIds: ["f1"] }),
    );
    await assertFails(setDoc(doc(as("teacherB"), filePath("f1")), file));
  });
});

describe("lesson plan slots and homework", () => {
  it("keeps up to 10 slot labels with the slots", async () => {
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), planPath()), {
        slotIds: ["s1"],
        slotLabels: ["Mon 09:00–09:45 · 5A"],
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), planPath()), {
        slotIds: Array.from({ length: 11 }, (_, i) => `s${i}`),
        slotLabels: Array.from({ length: 11 }, (_, i) => `Slot ${i}`),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("refuses slot labels that don't match the slots", async () => {
    await assertFails(
      updateDoc(doc(as("teacherA"), planPath()), {
        slotIds: ["s1"],
        slotLabels: ["Mon 09:00–09:45 · 5A", "Tue 10:00–10:45 · 5A"],
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), planPath()), {
        slotIds: [],
        slotLabels: ["Mon 09:00–09:45 · 5A"],
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("takes a homework assignment in the body", async () => {
    await assertSucceeds(
      setDoc(
        doc(as("teacherA"), bodyPath()),
        body({
          homework: {
            text: "Finish the worksheet",
            assignmentId: "a1",
            assignmentTitle: "Fractions worksheet",
          },
        }),
      ),
    );
  });

  it("is checked against the institution", async () => {
    await assertFails(
      setDoc(
        doc(
          as("teacherA"),
          `institutions/other/lessonPlans/${PLAN}/attachment/f1`,
        ),
        file,
      ),
    );
  });
});
