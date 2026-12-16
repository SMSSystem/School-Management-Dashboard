import { describe, expect, it } from "vitest";
import {
  GATE_UNUSED_MS,
  PENDING_EXPIRES_MS,
  describeSweep,
  emptySweepTotals,
  institutionOfPath,
  isStaleUpload,
  isSubmissionChild,
  tombstoneCollectionOf,
  planOldRecords,
} from "../../../scripts/sweepSubmissionFilesLogic.mjs";
import cliRaw from "../../../scripts/sweep-submission-files.mjs?raw";
import scriptRaw from "../../../scripts/sweepSubmissionFilesRun.mjs?raw";
import helperRaw from "../../../scripts/submissionUploadAdmin.mjs?raw";
import indexesRaw from "../../../firestore.indexes.json?raw";
import { flat } from "./sourceText";

// scripts/sweep-submission-files.mjs (SUBMISSION_FILES_SPEC.md section 8, S9, S41; PR E3): the monthly sweep of due
// files, stale uploads, records past 182 days and unused hourly gates. Dry run by default; grades never touched.

const cli = flat(cliRaw);
const script = flat(scriptRaw);
const helper = flat(helperRaw);
const NOW = Date.UTC(2026, 11, 14, 12);
const SUB = "institutions/i1/assignments/a1/submissions/s1";

describe("isStaleUpload", () => {
  it("takes every superseded upload", () => {
    expect(isStaleUpload({ status: "superseded", createdAtMs: NOW }, NOW)).toBe(
      true,
    );
  });

  it("takes a pending upload only once its 24 hours have passed", () => {
    expect(PENDING_EXPIRES_MS).toBe(24 * 60 * 60 * 1000);
    const at = (ms: number) => ({ status: "pending", createdAtMs: NOW - ms });
    expect(isStaleUpload(at(PENDING_EXPIRES_MS - 1), NOW)).toBe(false);
    expect(isStaleUpload(at(PENDING_EXPIRES_MS), NOW)).toBe(true);
    expect(
      isStaleUpload({ status: "pending", createdAtMs: undefined }, NOW),
    ).toBe(false);
  });

  it("never takes a committed upload", () => {
    expect(isStaleUpload({ status: "committed", createdAtMs: 0 }, NOW)).toBe(
      false,
    );
  });
});

describe("institutionOfPath", () => {
  it("reads the school from a path under institutions", () => {
    expect(institutionOfPath(`${SUB}/uploads/u1`)).toBe("i1");
    expect(institutionOfPath("usage/submissionFiles")).toBeNull();
  });
});

describe("isSubmissionChild", () => {
  it("accepts only documents directly under a submission, never an exam's attempts", () => {
    expect(isSubmissionChild(`${SUB}/attempts/1`, "attempts")).toBe(true);
    expect(isSubmissionChild(`${SUB}/uploads/u1`, "uploads")).toBe(true);
    expect(isSubmissionChild(`${SUB}/uploads/u1`, "attempts")).toBe(false);
    expect(
      isSubmissionChild("institutions/i1/exams/e1/attempts/s1", "attempts"),
    ).toBe(false);
    expect(isSubmissionChild(`${SUB}/uploads/u1/chunks/0_0`, "uploads")).toBe(
      false,
    );
  });
});

describe("planOldRecords", () => {
  it("deletes a submission past its own deleteAt whole, once, whatever number of attempts found it", () => {
    const plan = planOldRecords(
      [
        { path: `${SUB}/attempts/1`, submissionPath: SUB },
        { path: `${SUB}/attempts/2`, submissionPath: SUB },
      ],
      new Map([[SUB, { exists: true, deleteAtMs: NOW - 1 }]]),
      NOW,
    );
    expect(plan).toEqual({ wholeSubmissions: [SUB], loneAttempts: [] });
  });

  it("keeps a submission handed in again later, deleting only its old attempts, and clears stray attempts", () => {
    const gone = "institutions/i1/assignments/a1/submissions/s2";
    const plan = planOldRecords(
      [
        { path: `${SUB}/attempts/1`, submissionPath: SUB },
        { path: `${gone}/attempts/1`, submissionPath: gone },
      ],
      new Map([
        [SUB, { exists: true, deleteAtMs: NOW + 1 }],
        [gone, { exists: false }],
      ]),
      NOW,
    );
    expect(plan).toEqual({
      wholeSubmissions: [],
      loneAttempts: [`${SUB}/attempts/1`, `${gone}/attempts/1`],
    });
  });
});

describe("describeSweep", () => {
  it("says what would go in a dry run, and how to make it happen", () => {
    const t = {
      ...emptySweepTotals(),
      dueSubmissions: 2,
      dueBytes: 300,
      staleBytes: 50,
    };
    expect(describeSweep(t, false)).toContain(
      "2 submission(s) with files past their removal date",
    );
    expect(describeSweep(t, false)).toContain(
      "350 byte(s) would come off the counters. Add --live",
    );
    expect(describeSweep(t, true)).toContain("taken off the counters. Done.");
  });
});

describe("the script", () => {
  it("is a dry run unless --live, and gates every write behind it", () => {
    expect(cli).toContain(
      flat(
        "const opts = optsOrExit(parseOrphanArgs(process.argv.slice(2)), printUsageAndExit);",
      ),
    );
    expect(script.match(/if \(!live\) (continue|return);/g)).toHaveLength(3);
    expect(script).toContain("if (live) await deleteAll(");
  });

  it("finds due files with the Free space now query, paged past the last one seen", () => {
    expect(script).toContain(
      flat('.where("institutionId", "==", institutionId)'),
    );
    expect(script).toContain(flat('.where("filesRemoved", "==", false)'));
    expect(script).toContain(flat('.where("filesDeleteAt", "<=", now)'));
    expect(script).toContain("if (last) q = q.startAfter(last);");
    expect(script).toContain(
      flat("batch.update(sub.ref, { filesRemoved: true })"),
    );
  });

  it("finds stale uploads through the uploads.status index, and frees the gate that names one", () => {
    expect(script).toContain(
      flat('.where("status", "in", ["superseded", "pending"])'),
    );
    expect(script).toContain(flat('gate.get("pendingUploadId") === doc.id'));
    expect(script).toContain(
      flat("batch.update(gateRef, { pendingUploadId: null })"),
    );
    const index = JSON.parse(indexesRaw).fieldOverrides.find(
      (f: { collectionGroup: string; fieldPath: string }) =>
        f.collectionGroup === "uploads" && f.fieldPath === "status",
    );
    expect(index.indexes).toContainEqual({
      order: "ASCENDING",
      queryScope: "COLLECTION_GROUP",
    });
  });

  it("releases an old submission's uploads before deleting it whole, with its tombstone", () => {
    const release = script.indexOf("for (const u of uploads.docs)");
    expect(release).toBeGreaterThan(-1);
    expect(script.indexOf("await db.recursiveDelete(subRef);")).toBeGreaterThan(
      release,
    );
    expect(script).toContain(
      flat(".collection(tombstoneCollectionOf(subRef.parent.id))"),
    );
  });

  it("sweeps groups' submissions as well as students' (PR W2a)", () => {
    expect(script).toContain(
      flat('for (const collectionId of ["submissions", "groupSubmissions"])'),
    );
    expect(tombstoneCollectionOf("submissions")).toBe("submissionTombstones");
    expect(tombstoneCollectionOf("groupSubmissions")).toBe(
      "groupSubmissionTombstones",
    );
    expect(
      isSubmissionChild(
        "institutions/i/assignments/a/groupSubmissions/g1/uploads/u1",
        "uploads",
      ),
    ).toBe(true);
    expect(
      isSubmissionChild("institutions/i/exams/e/attempts/s/x/y", "attempts"),
    ).toBe(false);
  });

  it("removes chunks before the record, with the bytes off both counters in the record's batch", () => {
    expect(helper.indexOf('collection("chunks")')).toBeLessThan(
      helper.indexOf("batch.delete(upload.ref,"),
    );
    expect(helper).toContain("bytes: FieldValue.increment(-upload.totalBytes)");
    expect(helper).toContain(flat('db.doc("usage/submissionFiles")'));
    expect(helper).toContain("alsoInBatch?.(batch);");
  });

  it("never takes bytes off twice: the record is deleted only if it still exists, or nothing is written", () => {
    expect(helper).toContain(
      flat("batch.delete(upload.ref, { exists: true });"),
    );
    expect(helper).toContain(
      "if (err?.code === 5 || err?.code === 9) return false;",
    );
    expect(script).toContain(
      flat('skip(t, log, doc.ref.path, "already removed")'),
    );
  });

  it("skips anything outside a submission that the collection-group queries find", () => {
    expect(script).toContain(
      flat('isSubmissionChild(doc.ref.path, "uploads")'),
    );
    expect(script).toContain(
      flat('.filter((d) => isSubmissionChild(d.ref.path, "attempts"))'),
    );
  });

  it("deletes hourly gates unused for 182 days, and never touches grades or file data", () => {
    expect(GATE_UNUSED_MS).toBe(182 * 24 * 60 * 60 * 1000);
    expect(script).toContain(flat('.where("lastStartAt", "<=", cutoff)'));
    expect(script).not.toMatch(/collection\("results|\/results/);
    expect(script).not.toContain("fileDataUrl");
    expect(script).not.toMatch(/select\([^)]*"data"/);
  });
});
