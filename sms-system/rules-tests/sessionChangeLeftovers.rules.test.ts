import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  CLASS_A,
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { buildAuditEntry } from "../src/lib/auditEntry";

// SC-D2 (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5.3): the Academic Calendar's Session changes list
// deletes a leftover change whose class was taken off a class-scoped subject. Only an admin may, even with a saved
// register on the original date; a class still on the subject, or a school-wide subject, keeps the register check.

const base = `institutions/${INST}`;
const ORIGINAL = "2026-12-01";
const changePath = `${base}/sessionChanges/sc_s1_${CLASS_A}_${ORIGINAL}`;
const subjectPath = `${base}/subjects/s1`;

beforeAll(async () => {
  await startEnv();
});
afterAll(stopEnv);
beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, base), { name: "School", calendarMode: "custom" });
    await setDoc(doc(db, `${base}/terms/t1`), {
      institutionId: INST,
      name: "t1",
      startDate: "2026-10-05",
      endDate: "2026-12-18",
      status: "active",
    });
    await setDoc(doc(db, `${base}/classes/${CLASS_A}`), {
      institutionId: INST,
      name: "Class A",
      termId: "t1",
    });
    await setDoc(doc(db, subjectPath), {
      institutionId: INST,
      name: "Maths",
      teacherIds: ["teacherA"],
    });
    await setDoc(doc(db, changePath), {
      institutionId: INST,
      subjectId: "s1",
      classId: CLASS_A,
      termId: "t1",
      kind: "cancelled",
      originalDate: ORIGINAL,
      newDate: null,
      reason: "School trip",
      createdBy: "teacherA",
      createdByName: "teacherA",
      createdAt: new Date("2026-12-02T12:00:00Z"),
      updatedBy: "teacherA",
      updatedAt: new Date("2026-12-02T12:00:00Z"),
    });
    await setDoc(
      doc(db, `${base}/subjectAttendance/sa_s1_${CLASS_A}_${ORIGINAL}`),
      {
        institutionId: INST,
        subjectId: "s1",
        classId: CLASS_A,
        sessionDate: ORIGINAL,
      },
    );
  });
});

const scope = (classScope: string, classIds: string[]) =>
  seed(async (db) => {
    await setDoc(
      doc(db, subjectPath),
      { classScope, classIds },
      { merge: true },
    );
  });

describe("leftover deletes from the block's list (SC-D2)", () => {
  it("lets an admin delete a change whose class left the subject, despite a saved register", async () => {
    await scope("class", ["otherClass"]);
    await assertFails(deleteDoc(doc(as("teacherA"), changePath)));
    await assertSucceeds(deleteDoc(doc(as("admin"), changePath)));
  });

  it("keeps the register check while the class is on the subject", async () => {
    await scope("class", [CLASS_A]);
    await assertFails(deleteDoc(doc(as("admin"), changePath)));
  });

  it("keeps it for a school-wide subject and one without class fields", async () => {
    await assertFails(deleteDoc(doc(as("admin"), changePath)));
    await scope("institution", []);
    await assertFails(deleteDoc(doc(as("admin"), changePath)));
  });

  it("lets an admin send the list's whole batch: the change, its subject end and the audit entry", async () => {
    const endPath = `${base}/sessionChanges/se_s1_${CLASS_A}_t1`;
    await seed(async (db) => {
      await setDoc(doc(db, endPath), {
        institutionId: INST,
        kind: "end",
        subjectId: "s1",
        classId: CLASS_A,
        termId: "t1",
        endDate: "2027-01-12",
        changeId: `sc_s1_${CLASS_A}_${ORIGINAL}`,
        updatedBy: "teacherA",
        updatedAt: new Date("2026-12-02T12:00:00Z"),
      });
    });
    await scope("class", ["otherClass"]);
    const send = (uid: string) => {
      const db = as(uid);
      const batch = writeBatch(db);
      batch.delete(doc(db, changePath));
      batch.delete(doc(db, endPath));
      batch.set(
        doc(collection(db, `${base}/audit_log`)),
        buildAuditEntry({
          institutionId: INST,
          eventType: "session_change",
          detail:
            "Maths: 1 Dec 2026 cancelled. Deleted: its class was taken off the subject.",
          targetUid: CLASS_A,
          targetName: "Class A",
          performedBy: uid,
          performedByName: uid,
        }),
      );
      return batch.commit();
    };
    await assertFails(send("teacherA"));
    await assertSucceeds(send("admin"));
  });
});

// SMS-157: the list's "Saved after this session was changed" flag reads registers by query, and spectators see it too.
describe("the saved-after query (SMS-157)", () => {
  const savedQuery = (uid: string) =>
    getDocs(
      query(
        collection(as(uid), `${base}/subjectAttendance`),
        where("subjectId", "==", "s1"),
        where("classId", "==", CLASS_A),
        where("sessionDate", "in", [ORIGINAL]),
      ),
    );

  it("lets a spectator and an admin read it", async () => {
    await assertSucceeds(savedQuery("spectator"));
    await assertSucceeds(savedQuery("admin"));
  });
});
