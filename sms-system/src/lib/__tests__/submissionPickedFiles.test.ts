import { describe, expect, it } from "vitest";
import {
  activeFiles,
  compressedNote,
  fileMilestone,
  filesSent,
  fileSendStates,
  fileSizeProblem,
  focusTargetAfterRemove,
  listProblem,
  progressText,
  REMOVE_PROBLEM_FILES_MESSAGE,
  roomFor,
  rowLabel,
  rowStateText,
  sameFiles,
  WAIT_FOR_FILES_MESSAGE,
  type PickedFile,
} from "../submissionUpload/pickedFiles";
import {
  compressedName,
  keepCompressed,
  needsCompression,
  PHOTO_MAX_PX,
  targetSize,
} from "../submissionUpload/photoCompression";
import { HEIC_MESSAGE, isHeicPhoto } from "../documentUpload";
import {
  FILE_TOO_BIG_MESSAGE,
  TOO_MANY_FILES_MESSAGE,
} from "../submissionUpload/uploadPlan";

// SUBMISSION_FILES_SPEC.md S5, S7, sections 5.1 and 11.3, PR D1: the list a student builds before Submit, the photo
// decisions and the HEIC check. The canvas drawing needs a browser and is checked by hand.

const MB = 1024 * 1024;
const fileOf = (name: string, size: number, type = "application/pdf"): File => {
  const f = new File([], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
let n = 0;
const picked = (
  size: number,
  extra: Partial<PickedFile> = {},
  name = `f${++n}.pdf`,
): PickedFile => ({
  id: `id-${n}`,
  file: fileOf(name, size),
  preparing: false,
  ...extra,
});

describe("the list's limits (S7)", () => {
  it("takes every file while there is room for 12", () => {
    expect(roomFor(0, 12)).toEqual({ take: 12, problem: null });
    expect(roomFor(10, 2)).toEqual({ take: 2, problem: null });
  });

  it("takes only what fits past 12, and says why", () => {
    expect(roomFor(10, 5)).toEqual({
      take: 2,
      problem: TOO_MANY_FILES_MESSAGE,
    });
    expect(roomFor(12, 1)).toEqual({
      take: 0,
      problem: TOO_MANY_FILES_MESSAGE,
    });
  });

  it("refuses one file over 5 MB", () => {
    expect(fileSizeProblem(5 * MB)).toBeNull();
    expect(fileSizeProblem(5 * MB + 1)).toBe(FILE_TOO_BIG_MESSAGE);
  });

  it("is ready when every file is checked and the total is 15 MB or less", () => {
    expect(listProblem([])).toBeNull();
    expect(
      listProblem([picked(5 * MB), picked(5 * MB), picked(5 * MB)]),
    ).toBeNull();
  });

  it("is not ready past 15 MB in total", () => {
    expect(
      listProblem([picked(5 * MB), picked(5 * MB), picked(5 * MB), picked(1)]),
    ).toBe(TOO_MANY_FILES_MESSAGE);
  });

  it("waits for files still being checked, then for problem files to be removed", () => {
    expect(
      listProblem([
        picked(1, { preparing: true }),
        picked(1, { problem: HEIC_MESSAGE }),
      ]),
    ).toBe(WAIT_FOR_FILES_MESSAGE);
    expect(listProblem([picked(1), picked(1, { problem: HEIC_MESSAGE })])).toBe(
      REMOVE_PROBLEM_FILES_MESSAGE,
    );
  });
});

describe("a row fading out after Remove (section 11.4)", () => {
  it("no longer counts toward the list or its problems", () => {
    const kept = picked(1);
    const leaving = picked(16 * MB, { leaving: true, problem: HEIC_MESSAGE });
    expect(activeFiles([kept, leaving])).toEqual([kept]);
    expect(listProblem([kept, leaving])).toBeNull();
  });
});

describe("focus after Remove (section 11.3)", () => {
  it("goes to the next file, else the previous one, else nowhere (Choose files)", () => {
    const [a, b, c] = [picked(1), picked(2), picked(3)];
    expect(focusTargetAfterRemove([a, b, c], b.id)).toBe(c.id);
    expect(focusTargetAfterRemove([a, b, c], c.id)).toBe(b.id);
    expect(focusTargetAfterRemove([a], a.id)).toBeNull();
  });

  it("skips a row already fading out", () => {
    const [a, b] = [picked(1), picked(2)];
    const leaving = picked(3, { leaving: true });
    expect(focusTargetAfterRemove([a, leaving, b], a.id)).toBe(b.id);
    expect(focusTargetAfterRemove([a, leaving], a.id)).toBeNull();
  });
});

describe("Retry resends the failed files only while the list still holds them", () => {
  it("matches the same files in the same order, ignoring a row fading out", () => {
    const a = picked(1);
    const b = picked(2);
    expect(sameFiles([a, b], [a.file, b.file])).toBe(true);
    expect(
      sameFiles([a, b, picked(3, { leaving: true })], [a.file, b.file]),
    ).toBe(true);
  });

  it("does not match once a file is removed, added or reordered, or with nothing to retry", () => {
    const a = picked(1);
    const b = picked(2);
    expect(sameFiles([a], [a.file, b.file])).toBe(false);
    expect(sameFiles([a, b, picked(3)], [a.file, b.file])).toBe(false);
    expect(sameFiles([b, a], [a.file, b.file])).toBe(false);
    expect(sameFiles([a], null)).toBe(false);
  });
});

describe("each file's place in the upload", () => {
  const sizes = [100, 200, 300];

  it("waits, uploads, then is done, in the list's order", () => {
    expect(fileSendStates(sizes, 0).map((s) => s.state)).toEqual([
      "waiting",
      "waiting",
      "waiting",
    ]);
    expect(fileSendStates(sizes, 150)).toEqual([
      { state: "done", percent: 100 },
      { state: "uploading", percent: 25 },
      { state: "waiting", percent: 0 },
    ]);
    expect(fileSendStates(sizes, 600).every((s) => s.state === "done")).toBe(
      true,
    );
  });

  it("counts the files sent and reads the bar as files and percent", () => {
    expect(filesSent(sizes, 300)).toBe(2);
    expect(progressText(sizes, 300, 600)).toBe("2 of 3 files, 50%");
    expect(progressText([], 0, 0)).toBe("0 of 0 files, 0%");
    expect(fileMilestone(3, 7)).toBe("File 3 of 7 uploaded");
  });
});

describe("what a row says (section 11.3)", () => {
  it("reads name, size and state", () => {
    const row = picked(2 * MB, {}, "essay.pdf");
    expect(rowLabel(row, null)).toBe("essay.pdf, 2.0 MB, ready");
    expect(rowLabel(row, { state: "uploading", percent: 40 })).toBe(
      "essay.pdf, 2.0 MB, uploading, 40%",
    );
    expect(rowStateText(row, { state: "done", percent: 100 })).toBe("uploaded");
  });

  it("says a photo is being made smaller, another file that it is being checked", () => {
    const photo: PickedFile = {
      id: "p",
      file: fileOf("a.jpg", 1, "image/jpeg"),
      preparing: true,
    };
    expect(rowStateText(photo, null)).toBe("making the photo smaller");
    expect(rowStateText(picked(1, { preparing: true }), null)).toBe("checking");
    expect(rowStateText(picked(1, { problem: "x" }), null)).toBe(
      "can't be handed in",
    );
  });

  it("shows the size before compression", () => {
    expect(compressedNote(4.2 * MB)).toMatch(/^compressed from 4\.2 MB$/);
  });
});

describe("photo compression decisions (S5, section 5.1)", () => {
  it("compresses over 1 MB or past 2,400 px on the long side", () => {
    expect(needsCompression({ size: MB, width: 2400, height: 1800 })).toBe(
      false,
    );
    expect(needsCompression({ size: MB + 1, width: 800, height: 600 })).toBe(
      true,
    );
    expect(needsCompression({ size: 1000, width: 1800, height: 2401 })).toBe(
      true,
    );
  });

  it("draws at most 2,400 px long, keeping the shape and never enlarging", () => {
    expect(targetSize(4032, 3024)).toEqual({
      width: PHOTO_MAX_PX,
      height: 1800,
    });
    expect(targetSize(3024, 4032)).toEqual({
      width: 1800,
      height: PHOTO_MAX_PX,
    });
    expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("keeps the copy only when it is smaller", () => {
    expect(keepCompressed(2 * MB, MB)).toBe(true);
    expect(keepCompressed(MB, MB)).toBe(false);
    expect(keepCompressed(MB, 2 * MB)).toBe(false);
    expect(keepCompressed(MB, 0)).toBe(false);
  });

  it("names the copy .jpg", () => {
    expect(compressedName("IMG_0042.PNG")).toBe("IMG_0042.jpg");
    expect(compressedName("scan.page1.webp")).toBe("scan.page1.jpg");
    expect(compressedName("noextension")).toBe("noextension.jpg");
    expect(compressedName(".png")).toBe("photo.jpg");
  });
});

describe("HEIC photos", () => {
  const head = (box: string, brand: string) =>
    new Uint8Array([
      0,
      0,
      0,
      0x18,
      ...[...box, ...brand].map((c) => c.charCodeAt(0)),
      0,
      0,
      0,
      0,
    ]);

  it("knows HEIC and HEIF by their ftyp brand", () => {
    for (const brand of ["heic", "heix", "mif1", "msf1"])
      expect(isHeicPhoto(head("ftyp", brand))).toBe(true);
  });

  it("leaves other files alone", () => {
    expect(isHeicPhoto(head("ftyp", "isom"))).toBe(false); // an MP4
    expect(isHeicPhoto(head("abcd", "heic"))).toBe(false);
    expect(isHeicPhoto(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(false);
  });

  it("says how to fix it", () => {
    expect(HEIC_MESSAGE).toBe(
      "This photo is in HEIC format. Save it as JPEG and try again.",
    );
  });
});
