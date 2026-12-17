import { describe, expect, it } from "vitest";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  Timestamp,
  type DocumentReference,
  type WriteBatch,
} from "firebase/firestore";
import {
  addCommit,
  addReserve,
  submissionPath,
  tombstonePath,
  uploadGatePath,
  uploadPath,
  type UploadRef,
} from "../submissionUpload/uploadBatches";
import {
  GROUP_UPLOADING_MESSAGE,
  groupUpdatedMessage,
  otherMemberUploading,
} from "../submissionUpload/uploadPlan";
import { groupDue } from "../submissionUpload/spaceUsage";
import writesRaw from "../submissionUpload/uploadWrites.ts?raw";
import indexesRaw from "../../../firestore.indexes.json?raw";
import { flat } from "./sourceText";

// A group's submission on the client (GROUP_WORK_SPEC.md sections 4.4, 5 and 11.7, PR W2a): where its documents sit,
// what the reserve and commit write, the group's gate and the message when another member's commit landed first.
// The same batches against the rules are in rules-tests/groupSubmissions.rules.test.ts.

const db = getFirestore(
  initializeApp({ projectId: "demo-group-unit" }, "group-unit"),
);
const writes = flat(writesRaw);

type Write = { op: string; path: string; data?: Record<string, unknown> };

/** A batch that records what is written, in order. */
function recorder(): { batch: WriteBatch; log: Write[] } {
  const log: Write[] = [];
  const add =
    (op: string) =>
    (ref: DocumentReference, data?: Record<string, unknown>) => {
      log.push({ op, path: ref.path, data });
      return batch;
    };
  const batch = {
    set: add("set"),
    update: add("update"),
    delete: add("delete"),
  } as unknown as WriteBatch;
  return { batch, log };
}

const student: UploadRef = {
  institutionId: "i1",
  assignmentId: "a1",
  studentId: "s1",
  uploadId: "u1",
};
const group: UploadRef = { ...student, groupId: "g1" };
const file = { name: "work.pdf", mimeType: "application/pdf", size: 1000 };
const groupInfo = {
  setId: "set1",
  groupName: "Group 1",
  memberIds: ["s1", "s2"],
  parentIds: ["p1"],
};

function commitArgs(attemptNumber: number) {
  const now = Timestamp.fromMillis(Date.UTC(2026, 11, 16));
  return {
    files: [file],
    studentName: "Student One",
    classId: "c1",
    termId: "t1",
    termEndAt: now,
    assignmentDueDate: "2026-12-20",
    dueDateTimestamp: now,
    submittedAt: now,
    attemptNumber,
    previousUploadId: attemptNumber > 1 ? "u0" : undefined,
    tombstoneAttempts: attemptNumber > 1 ? attemptNumber - 1 : null,
    group: groupInfo,
  };
}

describe("where a group's work sits", () => {
  it("keeps a student's paths, and puts a group's under groupSubmissions and groupSubmissionTombstones", () => {
    expect(submissionPath(student)).toBe(
      "institutions/i1/assignments/a1/submissions/s1",
    );
    expect(submissionPath(group)).toBe(
      "institutions/i1/assignments/a1/groupSubmissions/g1",
    );
    expect(uploadPath(group)).toBe(
      "institutions/i1/assignments/a1/groupSubmissions/g1/uploads/u1",
    );
    expect(uploadGatePath(group)).toBe(
      "institutions/i1/assignments/a1/groupSubmissions/g1/uploadGate/state",
    );
    expect(tombstonePath(student)).toBe(
      "institutions/i1/assignments/a1/submissionTombstones/s1",
    );
    expect(tombstonePath(group)).toBe(
      "institutions/i1/assignments/a1/groupSubmissionTombstones/g1",
    );
  });
});

describe("the reserve", () => {
  it("names the member who made a group's upload, and keeps their own hourly gate", () => {
    const { batch, log } = recorder();
    addReserve(batch, db, group, [file], "create");
    expect(log[0].data).toMatchObject({ status: "pending", createdBy: "s1" });
    expect(log.map((w) => w.path)).toContain(
      "institutions/i1/submissionUploadGates/s1",
    );
  });

  it("leaves a student's own upload record as it was", () => {
    const { batch, log } = recorder();
    addReserve(batch, db, student, [file], "create");
    expect(log[0].data).not.toHaveProperty("createdBy");
  });
});

describe("the commit", () => {
  it("makes the group's submission with its frozen members, parents and who sent it", () => {
    const { batch, log } = recorder();
    addCommit(batch, db, group, commitArgs(1));
    const sub = log.find(
      (w) => w.path === submissionPath(group) && w.op === "set",
    );
    expect(sub?.data).toMatchObject({
      setId: "set1",
      groupId: "g1",
      groupName: "Group 1",
      memberIds: ["s1", "s2"],
      parentIds: ["p1"],
      submittedBy: "s1",
      currentAttemptNumber: 1,
    });
    expect(sub?.data).not.toHaveProperty("studentId");
    const attempt = log.find((w) => w.path.endsWith("/attempts/1"));
    expect(attempt?.data?.submittedBy).toBe("s1");
    const tomb = log.find((w) => w.path === tombstonePath(group));
    expect(tomb?.data).toMatchObject({ groupId: "g1", attemptCount: 1 });
  });

  it("on a later commit changes only the current files and who sent them, never the members", () => {
    const { batch, log } = recorder();
    addCommit(batch, db, { ...group, studentId: "s2" }, commitArgs(2));
    const sub = log.find(
      (w) => w.path === submissionPath(group) && w.op === "update",
    );
    expect(sub?.data).toMatchObject({
      submittedBy: "s2",
      currentAttemptNumber: 2,
    });
    expect(sub?.data).not.toHaveProperty("memberIds");
    expect(sub?.data).not.toHaveProperty("fileDataUrl");
  });
});

describe("the group's gate", () => {
  const nowMs = Date.UTC(2026, 11, 16, 12);
  it("waits for another member's upload of the last hour, not their own or an older one", () => {
    const pending = { status: "pending", createdBy: "s2" };
    expect(
      otherMemberUploading(
        { ...pending, createdAtMs: nowMs - 60_000 },
        "s1",
        nowMs,
      ),
    ).toBe(true);
    expect(
      otherMemberUploading(
        { ...pending, createdAtMs: nowMs - 60_000 },
        "s2",
        nowMs,
      ),
    ).toBe(false);
    expect(
      otherMemberUploading(
        { ...pending, createdAtMs: nowMs - 2 * 3600_000 },
        "s1",
        nowMs,
      ),
    ).toBe(false);
    expect(
      otherMemberUploading(
        { status: "committed", createdBy: "s2", createdAtMs: nowMs },
        "s1",
        nowMs,
      ),
    ).toBe(false);
  });

  it("says so in plain words, and who updated the work when their commit landed first", () => {
    expect(GROUP_UPLOADING_MESSAGE).toBe(
      "Another member of your group is uploading. Try again when they've finished.",
    );
    expect(groupUpdatedMessage("Sam")).toBe(
      "Your group's work was just updated by Sam. Check it before submitting again.",
    );
    expect(writes).toContain(
      flat("throw new DocumentValidationError(GROUP_UPLOADING_MESSAGE);"),
    );
    expect(writes).toContain(
      flat(
        "const race = refused ? await groupRaceMessage(p, base, prepared) : null;",
      ),
    );
  });
});

describe("Free space now", () => {
  it("has the index for groups' due files", () => {
    const index = (
      JSON.parse(indexesRaw).indexes as {
        collectionGroup: string;
        queryScope: string;
        fields: { fieldPath: string }[];
      }[]
    ).find(
      (i) =>
        i.collectionGroup === "groupSubmissions" &&
        i.queryScope === "COLLECTION_GROUP" &&
        i.fields[1]?.fieldPath === "filesRemoved",
    );
    expect(index?.fields.map((f) => f.fieldPath)).toEqual([
      "institutionId",
      "filesRemoved",
      "filesDeleteAt",
    ]);
  });

  it("marks a group's due files with its group id, so they are removed from groupSubmissions", () => {
    const at = (ms: number) => ({ toMillis: () => ms });
    const doc = {
      id: "g1",
      ref: { parent: { id: "groupSubmissions", parent: { id: "a1" } } },
      data: () => ({
        uploadId: "u1",
        fileSizes: [10],
        totalBytes: 10,
        filesRemoved: false,
        filesDeleteAt: at(1),
      }),
    } as unknown as Parameters<typeof groupDue>[0][number];
    expect(groupDue([doc], 2).due.a1).toEqual([
      {
        studentId: "g1",
        groupId: "g1",
        uploadId: "u1",
        fileSizes: [10],
        totalBytes: 10,
      },
    ]);
  });
});
