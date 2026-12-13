import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import indexRaw from "../../scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import sectionRaw from "../../scenes/(dashboard)/list/assignments/[id]/upload/StudentSubmissionSection.tsx?raw";
import pickerRaw from "../../scenes/(dashboard)/list/assignments/[id]/upload/FilePicker.tsx?raw";
import listRaw from "../../scenes/(dashboard)/list/assignments/[id]/upload/PickedFileList.tsx?raw";
import statusRaw from "../../scenes/(dashboard)/list/assignments/[id]/upload/UploadStatus.tsx?raw";
import pickedHookRaw from "../../hooks/usePickedSubmissionFiles.ts?raw";
import writesRaw from "../submissionUpload/uploadWrites.ts?raw";
import {
  CHOOSE_FILES_ACCEPT,
  TAKE_PHOTO_ACCEPT,
} from "../../scenes/(dashboard)/list/assignments/[id]/upload/FilePicker";

// SUBMISSION_FILES_SPEC.md sections 5.1, 11 and 13, PR D1. There is no component test harness, so these read the
// student's upload page as text and pin what the design depends on.

const has = (src: string, text: string) =>
  expect(flat(src)).toContain(flat(text));

describe("the student's upload controls", () => {
  it("are their own chunk, loaded for students only", () => {
    has(
      indexRaw,
      'const StudentSubmissionSection = lazy(() => import("./upload/StudentSubmissionSection"));',
    );
    expect(indexRaw).not.toMatch(/import \{ StudentSubmissionSection \}/);
  });

  it("let a student pick several files, and take a photo on a touch device", () => {
    has(pickerRaw, "input={{ accept: CHOOSE_FILES_ACCEPT, multiple: true }}");
    has(
      pickerRaw,
      'input={{ accept: TAKE_PHOTO_ACCEPT, capture: "environment" }}',
    );
    has(pickerRaw, '<span className="hidden pointer-coarse:contents">');
  });

  it("show the drop zone only with a mouse or trackpad", () => {
    has(pickerRaw, "hidden [@media(hover:hover)_and_(pointer:fine)]:flex");
  });

  it("list JPEG first and never HEIC (section 5.1)", () => {
    expect(CHOOSE_FILES_ACCEPT.split(",")[0]).toBe("image/jpeg");
    expect(TAKE_PHOTO_ACCEPT.split(",")[0]).toBe("image/jpeg");
    expect(`${CHOOSE_FILES_ACCEPT},${TAKE_PHOTO_ACCEPT}`).not.toMatch(
      /heic|heif/i,
    );
  });

  it("load the compression code only when a photo is added", () => {
    has(
      pickedHookRaw,
      'await import("@/lib/submissionUpload/photoCompression")',
    );
    for (const src of [
      sectionRaw,
      pickerRaw,
      listRaw,
      statusRaw,
      pickedHookRaw,
    ]) {
      expect(src).not.toMatch(/^import .*photoCompression/m);
    }
  });

  it("send the whole list with one Submit", () => {
    has(
      sectionRaw,
      "void upload.start(picked.list.map((f) => f.file)).then(handedIn);",
    );
    has(
      sectionRaw,
      'label={`${mySubmission ? "Resubmit" : "Submit"} ${plural(count, "file")}`}',
    );
  });

  it("let the student download their own files", () => {
    has(
      sectionRaw,
      "<SubmissionFiles submission={mySubmission} canDownload />",
    );
  });

  it("give each row a Remove button named for its file, with its problem tied to it", () => {
    has(listRaw, "aria-label={`Remove ${picked.file.name}`}");
    has(listRaw, "aria-describedby={picked.problem ? problemId : undefined}");
  });

  it("read the bar as files and percent, and announce each file as it finishes", () => {
    has(
      statusRaw,
      'aria-valuetext={progress ? progressText(sizes, progress.sentBytes, progress.totalBytes) : "Preparing"}',
    );
    has(statusRaw, "fileMilestone(sent, sizes.length)");
  });

  it("keep motion short and still it under reduced motion", () => {
    for (const src of [listRaw, statusRaw])
      has(src, "duration-150 motion-reduce:transition-none");
  });
});

describe("the upload refuses a HEIC photo with a message that says how to fix it", () => {
  it("when the file is added and when it is sent", () => {
    has(
      pickedHookRaw,
      "isHeicPhoto(head) ? HEIC_MESSAGE : wrongTypeMessage(file.name)",
    );
    has(
      writesRaw,
      "isHeicPhoto(bytes) ? HEIC_MESSAGE : wrongTypeMessage(file.name)",
    );
  });
});
