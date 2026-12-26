import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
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

// The system records in institutions (_placeholder, _platform, master; ISSUES_AND_GAPS item 101): a super admin can
// create no user, class or nested document inside one, and cannot create, change or delete the record itself. The
// platform audit log under _platform still takes entries, and a real school is unaffected.

const SYSTEM_IDS = ["_placeholder", "_platform", "master"];

beforeAll(startEnv);
afterAll(stopEnv);

beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    await setDoc(doc(db, "users", "superAdmin"), {
      status: "active",
      role: "super_admin",
      institutionId: "*",
    });
    await setDoc(doc(db, "institutions", INST), {
      name: "School",
      status: "active",
    });
    for (const id of SYSTEM_IDS)
      await setDoc(doc(db, "institutions", id), { _placeholder: true });
  });
});

const newUser = (institutionId: string) => ({
  role: "regular_teacher",
  institutionId,
  status: "active",
  firstName: "Ann",
  lastName: "Lee",
});

describe("a user", () => {
  it("is never created inside a system record", async () => {
    for (const id of SYSTEM_IDS)
      await assertFails(
        setDoc(doc(as("superAdmin"), "users", `new-${id}`), newUser(id)),
      );
  });

  it("is still created in a school, or as another super admin", async () => {
    await assertSucceeds(
      setDoc(doc(as("superAdmin"), "users", "newSchool"), newUser(INST)),
    );
    await assertSucceeds(
      setDoc(doc(as("superAdmin"), "users", "newSuper"), {
        role: "super_admin",
        institutionId: "*",
        status: "active",
      }),
    );
  });
});

describe("school data", () => {
  it("cannot be created in a system record (flat and nested)", async () => {
    for (const id of SYSTEM_IDS) {
      await assertFails(
        setDoc(doc(as("superAdmin"), "classes", `c-${id}`), {
          institutionId: id,
          name: "1A",
        }),
      );
      await assertFails(
        setDoc(doc(as("superAdmin"), `institutions/${id}/classes/c1`), {
          institutionId: id,
          name: "1A",
        }),
      );
    }
  });

  it("is still created in a school", async () => {
    await assertSucceeds(
      setDoc(doc(as("superAdmin"), "classes", "c1"), {
        institutionId: INST,
        name: "1A",
      }),
    );
    await assertSucceeds(
      setDoc(doc(as("superAdmin"), `institutions/${INST}/classes/c1`), {
        institutionId: INST,
        name: "1A",
      }),
    );
  });
});

describe("the system record itself", () => {
  it("cannot be created, changed or deleted from the app", async () => {
    await seed(async (db) => {
      await deleteDoc(doc(db, "institutions", "master"));
    });
    await assertFails(
      setDoc(doc(as("superAdmin"), "institutions", "master"), {
        name: "Master",
      }),
    );
    await assertFails(
      updateDoc(doc(as("superAdmin"), "institutions", "_placeholder"), {
        name: "X",
      }),
    );
    await assertFails(
      updateDoc(doc(as("superAdmin"), "institutions", "_platform"), {
        name: "X",
      }),
    );
    await assertFails(
      deleteDoc(doc(as("superAdmin"), "institutions", "_placeholder")),
    );
  });

  it("leaves a school's record editable", async () => {
    await assertSucceeds(
      updateDoc(doc(as("superAdmin"), "institutions", INST), { name: "New" }),
    );
    await assertSucceeds(
      updateDoc(doc(as("admin"), "institutions", INST), { name: "Newer" }),
    );
  });
});

describe("the platform audit log", () => {
  it("still takes the super admin's entries under _platform", async () => {
    await assertSucceeds(
      addDoc(
        collection(as("superAdmin"), "institutions/_platform/audit_log"),
        buildAuditEntry({
          eventType: "role_change",
          detail: "Changed a role",
          targetUid: "teacherA",
          targetName: "Teacher A",
          performedBy: "superAdmin",
          performedByName: "Super Admin",
          institutionId: "_platform",
        }),
      ),
    );
  });
});
