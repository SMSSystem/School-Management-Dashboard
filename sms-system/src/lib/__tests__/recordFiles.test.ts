import { beforeEach, describe, expect, it, vi } from "vitest";
import indexes from "../../../firestore.indexes.json";
import {
  recordFileMeterLabel,
  recordFileMeterPercent,
  saveRemovalFirstHint,
  validateRecordFile,
  type RecordFileLimits,
} from "../recordFiles/recordFileLimits";
import {
  LESSON_NOTE_FILE_LIMITS,
  SAVE_REMOVAL_FIRST_HINT,
  validateAddedFile as validateNoteFile,
} from "../lessonNoteFiles";

// The shared file rules (src/lib/recordFiles/, LESSON_PLANS_FEATURE_SPEC.md clean-up C1): the limits and wording are
// passed in, so lesson notes keep theirs and lesson plans can use the same code. Lesson notes' own behaviour is tested
// in lessonNoteFiles.test.ts, lessonNoteFile.test.ts and lessonNoteAttachment.test.ts through their wrappers.

const MB = 1024 * 1024;
const PLAN: RecordFileLimits = {
  maxFiles: 12,
  maxTotalBytes: 15 * MB,
  noun: "plan",
};

vi.mock("../paths", () => ({
  institutionSubcollection: (...parts: string[]) => ({ path: parts.join("/") }),
  institutionSubdoc: (...parts: string[]) => ({ path: parts.join("/") }),
}));
const getDocs = vi.fn();
const getDoc = vi.fn();
vi.mock("firebase/firestore", () => ({
  getDocs: (ref: unknown) => getDocs(ref),
  getDoc: (ref: unknown) => getDoc(ref),
}));

describe("the limits are passed in", () => {
  it("words a refusal with the record's own noun and limits", () => {
    const full = Array.from({ length: 12 }, () => ({ size: 1 }));
    expect(validateRecordFile(full, { size: 1 }, PLAN)).toBe(
      "A plan can have at most 12 files.",
    );
    expect(
      validateRecordFile([{ size: 10 * MB }], { size: 6 * MB }, PLAN),
    ).toBe("A plan's files can total at most 15MB.");
    expect(validateRecordFile([{ size: 1 }], { size: 1 }, PLAN)).toBeNull();
    const small: RecordFileLimits = {
      maxFiles: 2,
      maxTotalBytes: 5 * MB,
      noun: "plan",
    };
    expect(
      validateRecordFile([{ size: 1 }, { size: 1 }], { size: 1 }, small),
    ).toBe("A plan can have at most 2 files.");
  });

  it("measures the meter against the record's own total", () => {
    expect(recordFileMeterPercent(7.5 * MB, PLAN)).toBe(50);
    expect(recordFileMeterLabel(3, 7.5 * MB, PLAN)).toBe(
      "3 of 12 files · 7.5 MB of 15 MB (50% used)",
    );
    expect(saveRemovalFirstHint("plan")).toContain("until the plan is saved");
  });

  it("keeps the lesson-note wording through the wrapper", () => {
    expect(LESSON_NOTE_FILE_LIMITS).toEqual({
      maxFiles: 12,
      maxTotalBytes: 15 * MB,
      noun: "note",
    });
    const full = Array.from({ length: 12 }, () => ({ size: 1 }));
    expect(validateNoteFile(full, { size: 1 })).toBe(
      "A note can have at most 12 files.",
    );
    expect(SAVE_REMOVAL_FIRST_HINT).toBe(
      "Files you removed are not freed until the note is saved: save the removal first, then add the new files.",
    );
  });
});

describe("the collection is passed in", () => {
  beforeEach(() => {
    getDocs.mockReset();
    getDoc.mockReset();
  });

  it("lists a record's file documents under its own collection", async () => {
    const { recordFileDocs } = await import("../recordFiles/recordFileDocs");
    getDocs.mockResolvedValue({
      docs: [
        { id: "f1", data: () => ({ blobKey: "k1" }) },
        { id: "f2", data: () => ({}) },
      ],
    });
    await expect(recordFileDocs("inst1", "lessonNotes", "n1")).resolves.toEqual(
      [
        { id: "f1", blobKey: "k1" },
        { id: "f2", blobKey: null },
      ],
    );
    expect(getDocs.mock.calls[0][0]).toEqual({
      path: "inst1/lessonNotes/n1/attachment",
    });
  });

  it("falls back to the ids it is given when the list can't be read, or to none", async () => {
    const { recordFileDocs } = await import("../recordFiles/recordFileDocs");
    getDocs.mockRejectedValue(new Error("offline"));
    await expect(
      recordFileDocs("inst1", "lessonNotes", "n1", ["data"]),
    ).resolves.toEqual([{ id: "data", blobKey: null }]);
    await expect(recordFileDocs("inst1", "lessonNotes", "n1")).resolves.toEqual(
      [],
    );
  });

  it("looks up keys by file under its own collection", async () => {
    const { existingRecordBlobKeys } =
      await import("../recordFiles/recordFileDocs");
    getDoc.mockImplementation(async (ref: { path: string }) => ({
      data: () => (ref.path.endsWith("/big") ? { blobKey: "k9" } : {}),
    }));
    await expect(
      existingRecordBlobKeys("inst1", "lessonNotes", "n1", ["big", "small"]),
    ).resolves.toEqual({ big: "k9" });
    expect(
      getDoc.mock.calls.map(([ref]) => (ref as { path: string }).path),
    ).toEqual([
      "inst1/lessonNotes/n1/attachment/big",
      "inst1/lessonNotes/n1/attachment/small",
    ]);
  });
});

describe("firestore.indexes.json: file bodies are not indexed", () => {
  it("exempts every attachment sub-collection's dataUrl, as rubric files' dataUrl is", () => {
    const overrides = indexes.fieldOverrides as {
      collectionGroup: string;
      fieldPath: string;
      indexes: unknown[];
    }[];
    for (const group of ["attachment", "file"]) {
      const found = overrides.filter(
        (o) => o.collectionGroup === group && o.fieldPath === "dataUrl",
      );
      expect(found, group).toHaveLength(1);
      expect(found[0].indexes).toEqual([]);
    }
  });
});
