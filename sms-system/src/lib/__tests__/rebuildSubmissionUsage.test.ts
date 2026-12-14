import { describe, expect, it } from "vitest";
import {
  counterChanges,
  parseRebuildArgs,
  sumUploads,
} from "../../../scripts/rebuildSubmissionUsageLogic.mjs";
import scriptRaw from "../../../scripts/rebuildSubmissionUsageRun.mjs?raw";
import { flat } from "./sourceText";

// scripts/rebuild-submission-file-usage.mjs (SUBMISSION_FILES_SPEC.md sections 4.5 and 8; PR E3): sets each space
// counter to the sum of its upload records. Dry run by default; --live writes only if nothing moved meanwhile.

const script = flat(scriptRaw);
const up = (school: string, totalBytes: number) => ({
  path: `institutions/${school}/assignments/a/submissions/s/uploads/u${totalBytes}`,
  totalBytes,
});

describe("parseRebuildArgs", () => {
  it("is a dry run by default, and refuses unknown flags", () => {
    expect(parseRebuildArgs([])).toEqual({
      opts: { keyPath: null, live: false },
    });
    expect(parseRebuildArgs(["--live", "--key=k.json"])).toEqual({
      opts: { keyPath: "k.json", live: true },
    });
    expect(parseRebuildArgs(["--institution=x"])).toEqual({
      error: "Unrecognized argument: --institution=x",
    });
    expect(parseRebuildArgs(["-h"])).toEqual({ help: true });
  });
});

describe("sumUploads", () => {
  it("adds each school's upload sizes, ignoring bad sizes and paths outside a school", () => {
    const sums = sumUploads([
      up("i1", 100),
      up("i1", 250),
      up("i2", 40),
      up("i2", Number.NaN),
      { path: "elsewhere/uploads/u", totalBytes: 9 },
      { path: "institutions/i1/exams/e/uploads/u", totalBytes: 9 },
    ]);
    expect([...sums]).toEqual([
      ["i1", 350],
      ["i2", 40],
    ]);
  });
});

describe("counterChanges", () => {
  it("compares each counter with its uploads, sets a school with no uploads to 0, and totals the global one", () => {
    const rows = counterChanges(
      new Map([
        ["i1", 350],
        ["i3", 70],
        ["*", 500],
      ]),
      new Map([
        ["i1", 350],
        ["i2", 40],
      ]),
    );
    expect(rows).toEqual([
      { id: "i1", before: 350, after: 350, diff: 0 },
      { id: "i2", before: 0, after: 40, diff: 40 },
      { id: "i3", before: 70, after: 0, diff: -70 },
      { id: "*", before: 500, after: 390, diff: -110 },
    ]);
  });
});

describe("the script", () => {
  it("writes only with --live, in a transaction that stops if a counter moved while counting", () => {
    expect(script).toContain(flat("if (live && off.length > 0)"));
    expect(script).toContain("await db.runTransaction(");
    expect(script).toContain("Uploads changed while counting");
    expect(script).toContain(flat('lastUploadPath: "rebuild"'));
  });

  it("reads only each upload's size, never the files", () => {
    expect(script).toContain(
      flat('db.collectionGroup("uploads").select("totalBytes").get()'),
    );
    expect(script).not.toContain("chunks");
  });
});
