import { describe, expect, it } from "vitest";
import {
  CHUNK_BYTES,
  chunkSlices,
  decodeDataUrl,
  filesDeleteAtMs,
  GRADED_KEEP_MS,
  isLegacySubmission,
  LARGE_OVER_BYTES,
  parseConvertArgs,
  planConversion,
  SCHOOL_BUDGET,
  schoolReport,
  totalConversion,
  writesFor,
} from "../../../scripts/convertLegacySubmissionFilesLogic.mjs";
import {
  INLINE_FILE_BYTES,
  SCHOOL_SUBMISSION_BUDGET,
  SUBMISSION_CHUNK_BYTES,
} from "../fileLimits";
import scriptRaw from "../../../scripts/convert-legacy-submission-files.mjs?raw";

// The conversion of old inline submissions to chunks (SUBMISSION_FILES_SPEC.md S32, PR C2).

const script = scriptRaw.split("\r\n").join("\n");
const DAY = 24 * 3600_000;
const pdfUrl = (bytes: number[]) =>
  `data:application/pdf;base64,${Buffer.from(bytes).toString("base64")}`;
const term = { termId: "term1", termEndAtMs: Date.UTC(2027, 6, 31) };

describe("the flags", () => {
  it("is a dry run of every institution by default", () => {
    expect(parseConvertArgs([])).toEqual({
      opts: { keyPath: null, institution: null, limit: null, live: false },
    });
  });

  it("reads each flag, and refuses a bad limit, a path as an institution or an unknown flag", () => {
    expect(
      parseConvertArgs([
        "--key=k.json",
        "--institution=abc",
        "--limit=50",
        "--live",
      ]).opts,
    ).toEqual({ keyPath: "k.json", institution: "abc", limit: 50, live: true });
    expect(parseConvertArgs(["--limit=0"]).error).toMatch(/--limit/);
    expect(parseConvertArgs(["--limit=2.5"]).error).toMatch(/--limit/);
    expect(parseConvertArgs(["--institution=a/b"]).error).toMatch(
      /--institution/,
    );
    expect(parseConvertArgs(["--dry"]).error).toMatch(/Unrecognized/);
    expect(parseConvertArgs(["--help"])).toEqual({ help: true });
  });
});

describe("old submissions", () => {
  it("knows the old shape by its size and missing upload", () => {
    expect(isLegacySubmission({ fileSize: 10 })).toBe(true);
    expect(isLegacySubmission({ fileSize: 10, uploadId: "u1" })).toBe(false);
    expect(isLegacySubmission({ uploadId: "u1", fileSizes: [10] })).toBe(false);
    expect(isLegacySubmission(undefined)).toBe(false);
  });

  it("decodes a base64 data URL and refuses anything else", () => {
    expect(decodeDataUrl(pdfUrl([1, 2, 3]))).toEqual({
      mimeType: "application/pdf",
      bytes: new Uint8Array([1, 2, 3]),
    });
    expect(decodeDataUrl("data:application/pdf,plain")).toBeNull();
    expect(decodeDataUrl("https://example.com/a.pdf")).toBeNull();
    expect(decodeDataUrl(undefined)).toBeNull();
  });

  it("splits a file into chunks named as the page names them", () => {
    expect(chunkSlices(10)).toEqual([{ id: "0_0", start: 0, end: 10 }]);
    expect(chunkSlices(CHUNK_BYTES + 1)).toEqual([
      { id: "0_0", start: 0, end: CHUNK_BYTES },
      { id: "0_1", start: CHUNK_BYTES, end: CHUNK_BYTES + 1 },
    ]);
  });

  it("keeps the app's limits", () => {
    expect(CHUNK_BYTES).toBe(SUBMISSION_CHUNK_BYTES);
    expect(LARGE_OVER_BYTES).toBe(INLINE_FILE_BYTES);
    expect(SCHOOL_BUDGET).toBe(SCHOOL_SUBMISSION_BUDGET);
    expect(GRADED_KEEP_MS).toBe(14 * DAY);
  });
});

describe("when the files go (S9, S13a, S18)", () => {
  const end = Date.UTC(2027, 6, 31);
  it("is the term's end for ungraded work", () => {
    expect(filesDeleteAtMs({ termEndAtMs: end })).toBe(end);
  });
  it("is 14 days after grading, or the term's end if sooner", () => {
    expect(
      filesDeleteAtMs({ gradedAtMs: end - 30 * DAY, termEndAtMs: end }),
    ).toBe(end - 16 * DAY);
    expect(
      filesDeleteAtMs({ gradedAtMs: end - 3 * DAY, termEndAtMs: end }),
    ).toBe(end);
  });
  it("is 14 days after grading with no term end, and unknown with neither", () => {
    expect(filesDeleteAtMs({ gradedAtMs: 1_000 })).toBe(1_000 + 14 * DAY);
    expect(filesDeleteAtMs({})).toBeNull();
  });
});

describe("the plan for one submission", () => {
  const sub = {
    fileDataUrl: pdfUrl([1, 2, 3, 4]),
    fileName: "essay.pdf",
    mimeType: "application/pdf",
    fileSize: 4,
    currentAttemptNumber: 3,
  };

  it("writes one chunk, a committed upload named by the attempt, and the submission's lists", () => {
    const plan = planConversion(sub, term);
    if (!("uploadId" in plan)) throw new Error(plan.skip);
    expect(plan.uploadId).toBe("legacy-3");
    expect(plan.chunks).toEqual([{ id: "0_0", start: 0, end: 4 }]);
    expect(plan.upload).toEqual({
      status: "committed",
      fileSizes: [4],
      totalBytes: 4,
      large: false,
    });
    expect(plan.fields).toEqual({
      fileNames: ["essay.pdf"],
      fileTypes: ["application/pdf"],
      fileSizes: [4],
      totalBytes: 4,
      large: false,
      termId: "term1",
      filesDeleteAtMs: term.termEndAtMs,
      filesRemoved: false,
    });
  });

  it("leaves a submission with no file, a size that doesn't match, or an assignment with no term", () => {
    expect(
      planConversion({ ...sub, fileDataUrl: undefined }, term).skip,
    ).toMatch(/no file/);
    expect(planConversion({ ...sub, fileSize: 5 }, term).skip).toMatch(
      /fileSize/,
    );
    expect(planConversion(sub, { termId: "term1" }).skip).toMatch(/term/);
    expect(planConversion(sub, null).skip).toMatch(/term/);
  });
});

describe("the totals", () => {
  it("reports a school's counter after converting against its 75 MB", () => {
    expect(
      schoolReport({ counterBytes: 70_000_000, addBytes: 4_000_000 }),
    ).toEqual({
      after: 74_000_000,
      overBudget: false,
    });
    expect(
      schoolReport({ counterBytes: undefined, addBytes: 75_000_001 })
        .overBudget,
    ).toBe(true);
  });

  it("adds up the schools and estimates the writes", () => {
    const row = {
      submissions: 2,
      attempts: 3,
      bytes: 1_000,
      skipped: 1,
      overBudget: true,
    };
    expect(totalConversion([row, { ...row, overBudget: false }])).toEqual({
      submissions: 4,
      attempts: 6,
      bytes: 2_000,
      skipped: 2,
      schoolsOverBudget: 1,
    });
    expect(writesFor({ submissions: 2, attempts: 3, bytes: 1_000 })).toBe(13);
  });
});

describe("the script", () => {
  it("writes only with --live, and reads only sizes in the dry run", () => {
    expect(script).toContain("if (live) {");
    expect(script).toContain(
      "runSchool(db, institutionId, items, opts.live, skipped)",
    );
    expect(script).toContain('.select("fileSize", "uploadId")');
    expect(script).toContain('.select("termId", "termEndAt")');
  });

  it("strips the attempts first, and writes the record, submission and both counters in one batch", () => {
    const one = script.slice(script.indexOf("async function convertOne("));
    const attempts = one.indexOf("await stripAttempts(db, item.ref);");
    const chunks = one.indexOf('.collection("chunks")');
    const last = one.indexOf("await commitConversion(");
    expect(script).toContain("fileDataUrl: FieldValue.delete() });");
    expect(script).toMatch(/batch\.set\(upload, \{/);
    expect(attempts).toBeGreaterThan(0);
    expect(chunks).toBeGreaterThan(attempts);
    expect(last).toBeGreaterThan(chunks);
    expect(script).toContain(
      "bytes: FieldValue.increment(plan.upload.totalBytes)",
    );
    expect(script).toContain(
      "institutions/${institutionId}/usage/submissionFiles",
    );
    expect(script).toContain('db.doc("usage/submissionFiles")');
  });

  it("writes the submission only if it hasn't changed since it was read, and skips it if it has", () => {
    expect(script).toContain("{ lastUpdateTime: snap.updateTime }");
    expect(script).toContain("const FAILED_PRECONDITION = 9;");
    expect(script).toContain(
      'return { skip: "changed while converting (resubmitted); left as it is" };',
    );
    expect(script).toContain(
      'batch.delete(upload.collection("chunks").doc(c.id));',
    );
  });

  it("never touches the grades", () => {
    expect(script).not.toMatch(/collection\(["'`]results|\/results/);
  });
});
