import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import {
  chunkPath,
  schoolCounterPath,
  submissionPath,
  tombstonePath,
  uploadGatePath,
  uploadPath,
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
import { manyFiles, pdf } from "./submissionUploadFixtures";
import {
  gcommit,
  gref,
  gremove,
  greserve,
  gsendChunks,
  gsubmit,
  seedGroupAssignment,
  view,
  viewPath,
} from "./groupSubmissionFixtures";

// A group's submission (GROUP_WORK_SPEC.md sections 5, 9 and 18, PR W2a): who may hand it in, frozen members, who
// reads it and its files, the group's gate, racing commits and the rule-call limit on the biggest commit.

const sub = submissionPath(gref("studentA", "x"));
const one = [pdf(1000)];

describe("group submissions (PR W2a)", () => {
  beforeAll(startEnv);
  afterAll(stopEnv);
  beforeEach(async () => {
    await resetAndSeedUsers();
    await seedGroupAssignment();
  });

  it("lets a member hand in the group's work, freezing its members and naming who sent it", async () => {
    await assertSucceeds(gsubmit("studentA", "up1", one));
    const data = (await getDoc(doc(as("studentA2"), sub))).data();
    expect(data).toMatchObject({
      groupId: "g1",
      setId: "set1",
      groupName: "Group 1",
      memberIds: view.memberIds,
      parentIds: view.parentIds,
      submittedBy: "studentA",
      currentAttemptNumber: 1,
    });
    const attempt = (
      await getDoc(doc(as("studentA2"), `${sub}/attempts/1`))
    ).data();
    expect(attempt?.submittedBy).toBe("studentA");
    const tomb = (
      await getDoc(doc(as("teacherA"), tombstonePath(gref("studentA", "x"))))
    ).data();
    expect(tomb).toMatchObject({ groupId: "g1", attemptCount: 1 });
  });

  it("refuses a student who isn't in the group, at the reserve and at the commit", async () => {
    await assertFails(greserve("studentBplusA", "up1", one));
    await greserve("studentA", "up1", one);
    await gsendChunks("studentA", "up1", one);
    await assertFails(gcommit("studentBplusA", "up1", one));
  });

  it("refuses members or parents that differ from the group view", async () => {
    await greserve("studentA", "up1", one);
    await gsendChunks("studentA", "up1", one);
    await assertFails(
      gcommit("studentA", "up1", one, {
        memberIds: ["studentA", "studentA2", "studentBplusA"],
      }),
    );
    await assertFails(gcommit("studentA", "up1", one, { parentIds: [] }));
    await assertSucceeds(gcommit("studentA", "up1", one));
  });

  it("lets a frozen member resubmit after leaving the group view, and refuses a newcomer to it", async () => {
    await gsubmit("studentA", "up1", one);
    await seedDoc(viewPath, {
      ...view,
      memberIds: ["studentA", "studentBplusA"],
      memberNames: ["Student A", "Student B+A"],
    });
    await assertFails(greserve("studentBplusA", "up2", one, "create"));
    await assertSucceeds(
      gsubmit("studentA2", "up2", one, {
        attemptNumber: 2,
        previousUploadId: "up1",
      }),
    );
    expect((await getDoc(doc(as("studentA"), sub))).data()?.submittedBy).toBe(
      "studentA2",
    );
  });

  it("refuses reading the group's work to a student who joined after it submitted (PR W2b2)", async () => {
    // The student page reads this refusal as "joined after": that student hands in alone (spec section 5).
    await gsubmit("studentA", "up1", one);
    await seedDoc(viewPath, {
      ...view,
      memberIds: ["studentA", "studentA2", "studentBplusA"],
      memberNames: ["Student A", "Student A2", "Student B+A"],
    });
    await assertFails(getDoc(doc(as("studentBplusA"), sub)));
    await assertSucceeds(getDoc(doc(as("studentA2"), sub)));
  });

  it("refuses a change to the frozen members, by a member or by staff", async () => {
    await gsubmit("studentA", "up1", one);
    await assertFails(
      updateDoc(doc(as("studentA"), sub), { memberIds: ["studentA"] }),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), sub), { memberIds: ["studentA"] }),
    );
  });

  it("lets staff refresh the parents to the group view's, never to another list, and never a student", async () => {
    await gsubmit("studentA", "up1", one);
    await seedDoc(viewPath, { ...view, parentIds: ["parentA", "parentB"] });
    await assertFails(
      updateDoc(doc(as("studentA"), sub), {
        parentIds: ["parentA", "parentB"],
      }),
    );
    await assertFails(
      updateDoc(doc(as("teacherA"), sub), { parentIds: ["parentB"] }),
    );
    await assertSucceeds(
      updateDoc(doc(as("teacherA"), sub), {
        parentIds: ["parentA", "parentB"],
      }),
    );
  });

  it("refuses the second of two commits made from the same attempt number", async () => {
    await gsubmit("studentA", "up1", one);
    await gsubmit(
      "studentA",
      "up2",
      one,
      {
        attemptNumber: 2,
        previousUploadId: "up1",
      },
      "increment",
    );
    // studentA2 read attempt 1 before studentA's second commit landed.
    await greserve("studentA2", "up3", one);
    await gsendChunks("studentA2", "up3", one);
    await assertFails(
      gcommit("studentA2", "up3", one, {
        attemptNumber: 2,
        previousUploadId: "up1",
      }),
    );
  });

  it("holds one unfinished upload per group: another member waits, or clears it after an hour", async () => {
    await greserve("studentA", "up1", one);
    await assertFails(greserve("studentA2", "up2", one));
    // studentA2 can't remove studentA's fresh upload ...
    await assertFails(gremove("studentA2", "up1", one, true));
    // ... but can once it has been left for over an hour.
    await seedDoc(uploadPath(gref("studentA", "up1")), {
      status: "pending",
      fileSizes: [1000],
      totalBytes: 1000,
      large: false,
      createdAt: new Date(Date.now() - 2 * 3600_000),
      createdBy: "studentA",
    });
    await assertSucceeds(gremove("studentA2", "up1", one, true));
    await assertSucceeds(greserve("studentA2", "up2", one));
  });

  it("lets only the member who made an upload send its chunks", async () => {
    await greserve("studentA", "up1", one);
    await assertFails(gsendChunks("studentA2", "up1", one));
    await assertSucceeds(gsendChunks("studentA", "up1", one));
  });

  it("lets members, their parents and staff read the work and its chunks; the spectator only the submission", async () => {
    await gsubmit("studentA", "up1", one);
    const chunk = chunkPath(gref("studentA", "up1"), "0_0");
    for (const uid of [
      "studentA",
      "studentA2",
      "parentA",
      "teacherA",
      "admin",
      "seniorSame",
    ]) {
      await assertSucceeds(getDoc(doc(as(uid), sub)));
      await assertSucceeds(getDoc(doc(as(uid), chunk)));
    }
    await assertSucceeds(getDoc(doc(as("spectator"), sub)));
    await assertFails(getDoc(doc(as("spectator"), chunk)));
    for (const uid of ["studentBplusA", "parentB", "teacherB"]) {
      await assertFails(getDoc(doc(as(uid), sub)));
      await assertFails(getDoc(doc(as(uid), chunk)));
    }
  });

  it("lets a member find out the group hasn't submitted yet", async () => {
    await assertSucceeds(getDoc(doc(as("studentA"), sub)));
    await assertSucceeds(
      getDoc(doc(as("studentA"), tombstonePath(gref("studentA", "x")))),
    );
    await assertSucceeds(
      getDoc(doc(as("studentA"), uploadGatePath(gref("studentA", "x")))),
    );
  });

  it("refuses a group upload on an assignment that isn't a group assignment", async () => {
    await seedGroupAssignment({ groupWork: null });
    await assertFails(greserve("studentA", "up1", one));
  });

  it("refuses resubmitting graded work", async () => {
    await gsubmit("studentA", "up1", one);
    await seedDoc(sub, {
      ...(await getDoc(doc(as("teacherA"), sub))).data(),
      status: "graded",
    });
    await assertFails(greserve("studentA2", "up2", one));
  });

  it("refuses a member forging another member as the sender", async () => {
    await greserve("studentA", "up1", one);
    await gsendChunks("studentA", "up1", one);
    const db = as("studentA2");
    await assertFails(
      setDoc(doc(db, `${sub}/attempts/1`), {
        attemptNumber: 1,
        submittedBy: "studentA",
      }),
    );
  });

  it("commits a 12-file resubmission that replaces an earlier upload within the rule-call limit, then tidies up", async () => {
    await gsubmit("studentA", "up1", [pdf(400_000)]);
    const twelve = manyFiles(12, 1_000_000);
    await greserve("studentA2", "up2", twelve);
    await gsendChunks("studentA2", "up2", twelve);
    await assertSucceeds(
      gcommit("studentA2", "up2", twelve, {
        attemptNumber: 2,
        previousUploadId: "up1",
      }),
    );
    await assertSucceeds(gremove("studentA2", "up1", [pdf(400_000)], false));
    expect(
      (await getDoc(doc(as("studentA"), schoolCounterPath(INST)))).data()
        ?.bytes,
    ).toBe(12_000_000);
  });

  it("makes a large first upload within the rule-call limit (the group view is read too)", async () => {
    const big = manyFiles(12, 1_000_000);
    await assertSucceeds(gsubmit("studentA", "up1", big));
  });
});
