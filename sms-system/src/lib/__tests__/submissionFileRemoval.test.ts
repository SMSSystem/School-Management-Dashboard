import { describe, expect, it } from "vitest";
import {
  dueForRemoval,
  FILES_KEPT_AFTER_GRADING_MS,
  filesStatus,
  gradeFilesDeleteAtMs,
} from "../submissionUpload/fileRemoval";
import {
  FILES_KEPT_AFTER_GRADING_MS as SCRIPT_KEPT_MS,
  fixedFilesDeleteAt,
  parseFixArgs,
} from "../../../scripts/fixGradedFilesDeleteAtLogic.mjs";
import gradingRaw from "../grading.ts?raw";
import returnRaw from "../returnSubmission.ts?raw";
import hookRaw from "../../hooks/useDueFileRemoval.ts?raw";
import pageRaw from "../../scenes/(dashboard)/list/assignments/[id]/index.tsx?raw";
import filesRaw from "../../scenes/(dashboard)/list/assignments/[id]/SubmissionFiles.tsx?raw";
import scriptRaw from "../../../scripts/fix-graded-files-delete-at.mjs?raw";
import uploadWritesRaw from "../submissionUpload/uploadWrites.ts?raw";
import { flat } from "./sourceText";

// Files removed on schedule (SUBMISSION_FILES_SPEC.md S9, S12, S13a, S18, section 8, PR E1).

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 14, 12);
const at = (ms: number) => ({ toMillis: () => ms });

describe("gradeFilesDeleteAtMs", () => {
  it("is 14 days after the grade when the term ends later", () => {
    expect(gradeFilesDeleteAtMs(NOW, NOW + 60 * DAY)).toBe(NOW + 14 * DAY);
  });

  it("is the term's end when that comes first", () => {
    expect(gradeFilesDeleteAtMs(NOW, NOW + 3 * DAY)).toBe(NOW + 3 * DAY);
  });

  it("is 14 days after the grade when there is no term end (S13a)", () => {
    expect(gradeFilesDeleteAtMs(NOW, null)).toBe(NOW + 14 * DAY);
  });
});

describe("filesStatus", () => {
  it("says kept until the date while it is ahead", () => {
    expect(
      filesStatus({ filesDeleteAt: at(NOW + DAY), filesRemoved: false }, NOW),
    ).toEqual({
      kind: "kept",
      untilMs: NOW + DAY,
    });
  });

  it("says removed once the date has passed, even before the clean-up has run", () => {
    expect(
      filesStatus({ filesDeleteAt: at(NOW - DAY), filesRemoved: false }, NOW),
    ).toEqual({
      kind: "removed",
      onMs: NOW - DAY,
    });
    expect(
      filesStatus({ filesDeleteAt: at(NOW - DAY), filesRemoved: true }, NOW)
        ?.kind,
    ).toBe("removed");
  });

  it("says nothing for work without a date", () => {
    expect(filesStatus({}, NOW)).toBeNull();
  });
});

describe("dueForRemoval", () => {
  const sub = (over: Record<string, unknown>) => ({
    uploadId: "u1",
    fileSizes: [10, 20],
    totalBytes: 30,
    filesDeleteAt: at(NOW - 1),
    filesRemoved: false,
    ...over,
  });

  it("picks the submissions past their date, with what the clean-up needs", () => {
    expect(
      dueForRemoval(
        {
          due: sub({}),
          later: sub({ filesDeleteAt: at(NOW + 1) }),
          removed: sub({ filesRemoved: true }),
          noFlag: sub({ filesRemoved: undefined }),
          noUpload: sub({ uploadId: undefined }),
          noDate: sub({ filesDeleteAt: undefined }),
        },
        NOW,
      ),
    ).toEqual([
      { studentId: "due", uploadId: "u1", fileSizes: [10, 20], totalBytes: 30 },
    ]);
  });
});

describe("fix-graded-files-delete-at (one-off script)", () => {
  const graded = {
    gradedAtMs: NOW - 20 * DAY,
    filesDeleteAtMs: NOW + 60 * DAY,
    termEndAtMs: NOW + 60 * DAY,
    filesRemoved: false,
  };

  it("keeps the same 14 days as the app", () => {
    expect(SCRIPT_KEPT_MS).toBe(FILES_KEPT_AFTER_GRADING_MS);
  });

  it("brings the date forward to 14 days after the grade, or the term's end if sooner", () => {
    expect(fixedFilesDeleteAt(graded)).toBe(NOW - 6 * DAY);
    expect(fixedFilesDeleteAt({ ...graded, termEndAtMs: NOW - 10 * DAY })).toBe(
      NOW - 10 * DAY,
    );
    expect(fixedFilesDeleteAt({ ...graded, termEndAtMs: undefined })).toBe(
      NOW - 6 * DAY,
    );
  });

  it("changes nothing already as early, removed, or missing a date, so a second run is a no-op", () => {
    expect(
      fixedFilesDeleteAt({ ...graded, filesDeleteAtMs: NOW - 6 * DAY }),
    ).toBeNull();
    expect(fixedFilesDeleteAt({ ...graded, filesRemoved: true })).toBeNull();
    expect(
      fixedFilesDeleteAt({ ...graded, filesRemoved: undefined }),
    ).toBeNull();
    expect(fixedFilesDeleteAt({ ...graded, gradedAtMs: undefined })).toBeNull();
    expect(
      fixedFilesDeleteAt({ ...graded, filesDeleteAtMs: undefined }),
    ).toBeNull();
  });

  it("is a dry run unless --live, and writes only filesDeleteAt", () => {
    expect(parseFixArgs([])).toEqual({
      opts: { keyPath: null, institution: null, live: false },
    });
    expect(parseFixArgs(["--live"]).opts?.live).toBe(true);
    expect(flat(scriptRaw)).toContain(
      flat(
        "batch.update(c.ref, { filesDeleteAt: Timestamp.fromMillis(c.next) });",
      ),
    );
    expect(scriptRaw).toContain('writeRunLog("fix-graded-files-delete-at"');
  });
});

describe("wiring", () => {
  it("grading writes the date from the server's corrected clock, and retries without it if refused", () => {
    expect(flat(gradingRaw)).toContain(
      flat(
        "Timestamp.fromMillis(gradeFilesDeleteAtMs(submittedAtMs(Date.now(), offset), termEndAtMs))",
      ),
    );
    expect(flat(gradingRaw)).toContain(
      flat("if (errorCode(err) !== 'permission-denied') throw err;"),
    );
    expect(flat(gradingRaw)).toContain(
      flat("await (filesRemoved ? save(false) : saveGradeKeepingDate(save));"),
    );
  });

  it("a Return puts the date back to the term's end, unless the files are gone", () => {
    expect(flat(returnRaw)).toContain(
      flat(
        "...(assignment.termEndAt && !p.filesRemoved && { filesDeleteAt: assignment.termEndAt })",
      ),
    );
  });

  it("the page runs the clean-up from the submissions it already has", () => {
    expect(flat(pageRaw)).toContain(
      flat("useDueFileRemoval(id, assignment, submissionsByStudent);"),
    );
    expect(flat(hookRaw)).toContain(
      flat("void removeDueFiles(db, { institutionId, assignmentId }, due);"),
    );
    expect(hookRaw).not.toMatch(/getDocs?\(|onSnapshot\(/);
  });

  it("a resubmission after removal names no previous upload, since it is gone", () => {
    expect(flat(uploadWritesRaw)).toContain(
      flat(
        "const previousUploadId = submission?.filesRemoved ? undefined : (submission?.uploadId as string | undefined);",
      ),
    );
  });

  it("the file list hides Download once the files are due, and says when they go", () => {
    expect(flat(filesRaw)).toContain(
      flat('const mayDownload = canDownload && status?.kind !== "removed";'),
    );
    expect(filesRaw).toContain(
      "Files kept until ${closingDayLabel(status.untilMs)}.",
    );
  });
});
