import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  collection,
  collectionGroup,
  deleteDoc,
  getCountFromServer,
  doc,
  getDoc,
  getDocs,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import {
  removeDueFiles,
  removeSubmissionUploads,
} from "../src/lib/submissionUpload/uploadCleanup";
import {
  schoolCounterPath,
  submissionPath,
  tombstonePath,
} from "../src/lib/submissionUpload/uploadBatches";
import {
  INST,
  as,
  assertFails,
  assertSucceeds,
  resetAndSeedUsers,
  seedDoc,
  startEnv,
  stopEnv,
} from "./helpers";
import { AID, assignmentPath, pdf } from "./submissionUploadFixtures";
import {
  GROUP,
  gref,
  gsubmit,
  seedGroupAssignment,
} from "./groupSubmissionFixtures";

// Removing a group's files (GROUP_WORK_SPEC.md section 13, PR W2a): with the assignment, by an admin, as
// src/lib/assignmentDeleteGroups.ts sends it; past their removal date, by the assignment's teacher; and the admins'
// collection-group query behind Free space now and the ungraded count.

const sub = submissionPath(gref("studentA", "x"));
const groupBase = {
  institutionId: INST,
  assignmentId: AID,
  studentId: "",
  groupId: GROUP,
};

describe("removing a group's files (PR W2a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedGroupAssignment();
    await gsubmit("studentA", "up1", [pdf(1_000_000)]);
  });

  it("lets an admin remove every upload and the gate, then the submission, attempts and tombstone", async () => {
    await assertFails(removeSubmissionUploads(as("teacherA"), groupBase));
    await assertSucceeds(removeSubmissionUploads(as("admin"), groupBase));
    const admin = as("admin");
    expect((await getDocs(collection(admin, `${sub}/uploads`))).size).toBe(0);
    expect(
      (await getDoc(doc(admin, schoolCounterPath(INST)))).data()?.bytes,
    ).toBe(0);
    await assertSucceeds(deleteDoc(doc(admin, `${sub}/attempts/1`)));
    await assertSucceeds(deleteDoc(doc(admin, sub)));
    await assertSucceeds(deleteDoc(doc(admin, tombstonePath(groupBase))));
  });

  it("lets the teacher remove the group's current files once their date has passed, not before", async () => {
    const data = (await getDoc(doc(as("teacherA"), sub))).data() ?? {};
    const due = [
      {
        studentId: GROUP,
        groupId: GROUP,
        uploadId: "up1",
        fileSizes: [1_000_000],
        totalBytes: 1_000_000,
      },
    ];
    const base = { institutionId: INST, assignmentId: AID };
    expect(await removeDueFiles(as("teacherA"), base, due)).toBe(0);
    await seedDoc(sub, {
      ...data,
      filesDeleteAt: Timestamp.fromMillis(Date.now() - 60_000),
    });
    expect(await removeDueFiles(as("teacherA"), base, due)).toBe(1);
    expect((await getDoc(doc(as("teacherA"), sub))).data()?.filesRemoved).toBe(
      true,
    );
  });

  it("lets the assignment's teacher count the ungraded group work (GW22), not another teacher or a member", async () => {
    const count = (uid: string) =>
      getCountFromServer(
        query(
          collection(as(uid), `${assignmentPath}/groupSubmissions`),
          where("status", "in", ["submitted", "late"]),
        ),
      );
    expect((await count("teacherA")).data().count).toBe(1);
    await assertSucceeds(count("admin"));
    await assertFails(count("teacherB"));
    await assertFails(count("studentA"));
  });

  it("lets admins, and nobody else, query the school's group submissions", async () => {
    const q = (uid: string) =>
      getDocs(
        query(
          collectionGroup(as(uid), "groupSubmissions"),
          where("institutionId", "==", INST),
          where("filesRemoved", "==", false),
        ),
      );
    await assertSucceeds(q("admin"));
    await assertFails(q("teacherA"));
    await assertFails(q("studentA"));
  });
});
