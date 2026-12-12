import { describe, expect, it } from "vitest";
import rules from "../../../firestore.rules?raw";
import writesRaw from "../submissionUpload/uploadWrites.ts?raw";
import downloadRaw from "../submissionUpload/submissionDownload.ts?raw";
import {
  SCHOOL_SUBMISSION_BUDGET,
  SUBMISSION_CHUNK_BYTES,
  SUBMISSION_FILE_BYTES,
  SUBMISSION_SMALL_BYTES,
  SUBMISSION_TOTAL_BYTES,
  TOTAL_SUBMISSION_BUDGET,
} from "../fileLimits";
import {
  chunkCountFor,
  cleanFileName,
  fileChunkIds,
  FILE_TOO_BIG_MESSAGE,
  filesProblem,
  hourlyGateStep,
  isLargeSubmission,
  LARGE_PAUSED_MESSAGE,
  planChunks,
  SPACE_FULL_MESSAGE,
  spaceProblem,
  submissionFileList,
  TOO_MANY_FILES_MESSAGE,
} from "../submissionUpload/uploadPlan";
import { flat } from "./sourceText";

// The pure half of a submission upload (SUBMISSION_FILES_SPEC.md PR C1): chunks, limits, the hourly gate, the space
// check, file names and reading both shapes of a submission.

const MB5 = 5 * 1024 * 1024;
const HOUR = 3_600_000;

describe("limits mirror the rules", () => {
  it("keeps the numbers firestore.rules checks", () => {
    expect([
      SUBMISSION_FILE_BYTES,
      SUBMISSION_TOTAL_BYTES,
      SUBMISSION_CHUNK_BYTES,
      SUBMISSION_SMALL_BYTES,
    ]).toEqual([5_242_880, 15_728_640, 921_600, 512_000]);
    expect([SCHOOL_SUBMISSION_BUDGET, TOTAL_SUBMISSION_BUDGET]).toEqual([
      75_000_000, 300_000_000,
    ]);
    for (const n of [
      "5242880",
      "15728640",
      "921600",
      "512000",
      "75000000",
      "300000000",
    ]) {
      expect(rules).toContain(n);
    }
  });
});

describe("chunks", () => {
  it("counts chunks at the 900 KiB boundaries", () => {
    expect([0, 1, 921_600, 921_601, MB5].map(chunkCountFor)).toEqual([
      1, 1, 1, 2, 6,
    ]);
  });

  it("fills every chunk but a file's last, file by file", () => {
    const plan = planChunks([{ size: 2_000_000 }, { size: 10 }]);
    expect(plan.map((c) => c.id)).toEqual(["0_0", "0_1", "0_2", "1_0"]);
    expect(plan.map((c) => c.end - c.start)).toEqual([
      921_600, 921_600, 156_800, 10,
    ]);
    expect(fileChunkIds(1, MB5)).toEqual([
      "1_0",
      "1_1",
      "1_2",
      "1_3",
      "1_4",
      "1_5",
    ]);
  });

  it("calls a submission large only over 512,000 bytes (S11)", () => {
    expect(isLargeSubmission(512_000)).toBe(false);
    expect(isLargeSubmission(512_001)).toBe(true);
  });
});

describe("checks before an upload starts", () => {
  it("refuses a file over 5 MB, more than 12 files, or over 15 MB in all", () => {
    expect(filesProblem([{ size: MB5 }])).toBeNull();
    expect(filesProblem([{ size: MB5 + 1 }])).toBe(FILE_TOO_BIG_MESSAGE);
    expect(filesProblem(Array.from({ length: 13 }, () => ({ size: 1 })))).toBe(
      TOO_MANY_FILES_MESSAGE,
    );
    expect(
      filesProblem([{ size: MB5 }, { size: MB5 }, { size: MB5 }, { size: 1 }]),
    ).toBe(TOO_MANY_FILES_MESSAGE);
  });

  it("refuses only large work when the space is full or paused, and lets small work through (S6, S11)", () => {
    const open = { school: 0, total: 0, paused: false };
    expect(spaceProblem(open, 600_000)).toBeNull();
    expect(spaceProblem({ ...open, paused: true }, 600_000)).toBe(
      LARGE_PAUSED_MESSAGE,
    );
    expect(spaceProblem({ ...open, school: 74_500_000 }, 600_000)).toBe(
      SPACE_FULL_MESSAGE,
    );
    expect(spaceProblem({ ...open, total: 299_500_000 }, 600_000)).toBe(
      SPACE_FULL_MESSAGE,
    );
    expect(
      spaceProblem(
        { school: 80_000_000, total: 400_000_000, paused: true },
        500_000,
      ),
    ).toBeNull();
  });

  it("counts upload starts per hour and starts a new hour only once it has clearly passed (S39)", () => {
    const now = 10 * HOUR;
    expect(hourlyGateStep(null, now)).toBe("create");
    expect(
      hourlyGateStep({ windowStartMs: now - HOUR / 2, startsInWindow: 9 }, now),
    ).toBe("increment");
    expect(
      hourlyGateStep(
        { windowStartMs: now - HOUR / 2, startsInWindow: 10 },
        now,
      ),
    ).toBe("full");
    expect(
      hourlyGateStep(
        { windowStartMs: now - HOUR - 30_000, startsInWindow: 10 },
        now,
      ),
    ).toBe("full");
    expect(
      hourlyGateStep(
        { windowStartMs: now - HOUR - 61_000, startsInWindow: 10 },
        now,
      ),
    ).toBe("reset");
  });
});

describe("file names (section 12)", () => {
  it("removes path separators, control and bidirectional characters", () => {
    expect(cleanFileName("my/essay\\final\u0007.pdf", "application/pdf")).toBe(
      "myessayfinal.pdf",
    );
    expect(cleanFileName("cod‮gpj.exe", "image/jpeg")).toBe("codgpj.jpg");
  });

  it("sets the extension from the detected type, keeping .jpeg for a JPEG", () => {
    expect(cleanFileName("photo.jpeg", "image/jpeg")).toBe("photo.jpeg");
    expect(cleanFileName("report.docx", "application/pdf")).toBe("report.pdf");
    expect(cleanFileName("notes", "application/pdf")).toBe("notes.pdf");
    expect(cleanFileName("  ", "image/png")).toBe("file.png");
  });

  it("keeps names to 200 characters with their extension", () => {
    const name = cleanFileName(`${"a".repeat(300)}.pdf`, "application/pdf");
    expect(Array.from(name)).toHaveLength(200);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});

describe("reading a submission's files", () => {
  it("reads files in chunks from the three lists", () => {
    expect(
      submissionFileList({
        fileNames: ["a.pdf", "b.png"],
        fileTypes: ["application/pdf", "image/png"],
        fileSizes: [10, 20],
      }),
    ).toEqual([
      { name: "a.pdf", mimeType: "application/pdf", size: 10, index: 0 },
      { name: "b.png", mimeType: "image/png", size: 20, index: 1 },
    ]);
  });

  it("reads work handed in before v2.96.0 from its inline file", () => {
    expect(
      submissionFileList({
        fileDataUrl: "data:x",
        fileName: "a.pdf",
        mimeType: "application/pdf",
        fileSize: 5,
      }),
    ).toEqual([
      {
        name: "a.pdf",
        mimeType: "application/pdf",
        size: 5,
        index: 0,
        dataUrl: "data:x",
      },
    ]);
    expect(submissionFileList({})).toEqual([]);
  });
});

describe("upload order (section 5)", () => {
  const writes = flat(writesRaw);
  it("removes the previous upload only after the commit, and the unfinished one on Cancel or failure", () => {
    const commit = writes.indexOf(flat("addCommit(batch, db, r, {"));
    const previous = writes.indexOf(
      flat("removeUpload({ ...base, uploadId: previousUploadId }"),
    );
    const unfinished = writes.indexOf(
      flat(
        "queueRemoval(r, meta);\n    if (error instanceof UploadCancelledError) throw error;",
      ),
    );
    expect(commit).toBeGreaterThan(-1);
    expect(previous).toBeGreaterThan(commit);
    expect(unfinished).toBeGreaterThan(previous);
  });

  it("lets Cancel stop the wait for the reserve, and removes a reserve that may have landed", () => {
    expect(writes).toContain(
      flat(
        "await send((batch) => addReserve(batch, db, r, meta, prepared.step), p.signal);",
      ),
    );
    expect(writes).toContain(
      flat(
        'if (reserveSent && errorCode(error) !== "permission-denied") queueRemoval(r, meta);',
      ),
    );
    expect(writes).toContain(
      flat(
        "removalInFlight = removalInFlight.then(() => removeUpload(r, sizes, true));",
      ),
    );
  });

  it("gives up a download after the download time limit", () => {
    expect(downloadRaw).toMatch(
      /withTimeout\(\s*Promise\.all\([\s\S]*?getDoc[\s\S]*?\),\s*BLOB_DOWNLOAD_TIMEOUT_MS,?\s*\)/,
    );
  });

  it("checks Cancel between chunks", () => {
    expect(writes).toContain(
      flat(
        "await send((batch) => addChunk(batch, db, r, chunk.id, bytes), p.signal);",
      ),
    );
  });
});
