// The pure half of a student's submission upload (SUBMISSION_FILES_SPEC.md sections 4, 5, 11.8 and 12, PR C1): how
// files split into chunks, when a submission is large, the hourly upload gate, the space check, file names and the
// messages. No Firebase, so it is unit-tested on its own; uploadBatches.ts builds the documents, uploadWrites.ts
// sends them. Times are milliseconds.

import {
  RECORD_FILES_MAX,
  SCHOOL_SUBMISSION_BUDGET,
  SUBMISSION_CHUNK_BYTES,
  SUBMISSION_FILE_BYTES,
  SUBMISSION_SMALL_BYTES,
  SUBMISSION_TOTAL_BYTES,
  TOTAL_SUBMISSION_BUDGET,
  formatLimit,
  limitMb,
} from "../fileLimits";
import { fitFileName } from "../submissionChecks";

/** A submitted file's metadata as the submission and its attempt keep it (section 4.2). PR D adds compressedFrom. */
export type SubmissionFileMeta = {
  name: string;
  mimeType: string;
  size: number;
};

/** The chunks a file of this many bytes takes: every chunk is full except the last. */
export const chunkCountFor = (size: number): number =>
  Math.max(1, Math.ceil(size / SUBMISSION_CHUNK_BYTES));

/** A chunk's document id, "{fileIndex}_{chunkIndex}" (section 4.4). */
const chunkId = (fileIndex: number, chunkIndex: number): string =>
  `${fileIndex}_${chunkIndex}`;

export type ChunkSlice = {
  id: string;
  fileIndex: number;
  chunkIndex: number;
  /** The byte range of the file this chunk holds: [start, end). */
  start: number;
  end: number;
};

/** Every chunk of the files, in sending order: file by file, then chunk by chunk. */
export function planChunks(files: readonly { size: number }[]): ChunkSlice[] {
  return files.flatMap((file, fileIndex) =>
    Array.from({ length: chunkCountFor(file.size) }, (_, chunkIndex) => {
      const start = chunkIndex * SUBMISSION_CHUNK_BYTES;
      return {
        id: chunkId(fileIndex, chunkIndex),
        fileIndex,
        chunkIndex,
        start,
        end: Math.min(file.size, start + SUBMISSION_CHUNK_BYTES),
      };
    }),
  );
}

/** The chunk ids of one file, in order, for a download. */
export const fileChunkIds = (fileIndex: number, size: number): string[] =>
  Array.from({ length: chunkCountFor(size) }, (_, i) => chunkId(fileIndex, i));

export const totalBytesOf = (files: readonly { size: number }[]): number =>
  files.reduce((sum, file) => sum + file.size, 0);

/** Over 512,000 bytes in all, a submission is large: refused once the space budget is reached (S11). */
export const isLargeSubmission = (totalBytes: number): boolean =>
  totalBytes > SUBMISSION_SMALL_BYTES;

// ── Reading a submission's files, either shape ──

/** One file of a submission, in chunks. Inline files (before v2.96.0) were all converted on 2026-12-13. */
export type SubmissionFile = {
  name: string;
  mimeType: string;
  size: number;
  index: number;
};

type FileFields = {
  fileNames?: string[];
  fileTypes?: string[];
  fileSizes?: number[];
};

/** The submission's files in order, from its lists. */
export function submissionFileList(sub: FileFields): SubmissionFile[] {
  if (!sub.fileNames || !sub.fileSizes) return [];
  return sub.fileNames.map((name, index) => ({
    name,
    mimeType: sub.fileTypes?.[index] ?? "",
    size: sub.fileSizes?.[index] ?? 0,
    index,
  }));
}

// ── Checks before an upload starts (section 5, step 1). Hints only: the rules decide. ──

export const FILE_TOO_BIG_MESSAGE = `This file is over ${limitMb(SUBMISSION_FILE_BYTES)} MB. Try a smaller file, or take the photo again at a lower size.`;
export const TOO_MANY_FILES_MESSAGE = `You can add up to ${RECORD_FILES_MAX} files, ${limitMb(SUBMISSION_TOTAL_BYTES)} MB in total.`;
const SMALL_STILL_ALLOWED = `You can still hand in files up to ${formatLimit(SUBMISSION_SMALL_BYTES)} in total. Ask your teacher.`;
export const SPACE_FULL_MESSAGE = `Your school's space for large files is full. ${SMALL_STILL_ALLOWED}`;
export const LARGE_PAUSED_MESSAGE = `Large submissions are paused for now. ${SMALL_STILL_ALLOWED}`;
export const TOO_MANY_UPLOADS_MESSAGE =
  "You've started a lot of uploads in the last hour. Please wait a few minutes and try again.";
export const UPLOAD_CANCELLED_MESSAGE =
  "Upload cancelled. Nothing was submitted.";
export const UPLOAD_FAILED_MESSAGE =
  "The upload didn't finish. Check your connection, then try again. Nothing was submitted.";
// A group's work (GROUP_WORK_SPEC.md sections 5 and 11.7, PR W2a).
export const GROUP_UPLOADING_MESSAGE =
  "Another member of your group is uploading. Try again when they've finished.";
export const groupUpdatedMessage = (name: string): string =>
  `Your group's work was just updated by ${name}. Check it before submitting again.`;
/** Another member's unfinished upload stops blocking the group after this long (firestore.rules groupUploadRemovable). */
const GROUP_UPLOAD_ABANDONED_MS = 60 * 60 * 1000;

/** True while the group's gate holds another member's unfinished upload made within the last hour. */
export function otherMemberUploading(
  upload: { status?: unknown; createdBy?: unknown; createdAtMs?: number },
  studentId: string,
  nowMs: number,
): boolean {
  return (
    upload.status === "pending" &&
    upload.createdBy !== studentId &&
    nowMs - (upload.createdAtMs ?? 0) <= GROUP_UPLOAD_ABANDONED_MS
  );
}

/** A file whose first bytes are not one of the six allowed types. */
export const wrongTypeMessage = (name: string): string =>
  `"${name}" must be a PDF, Word (.docx), PowerPoint (.pptx), JPEG, PNG or WEBP file.`;

/** Why these files can't be handed in, or null. Sizes only; the type is checked from the file's first bytes. */
export function filesProblem(
  files: readonly { size: number }[],
): string | null {
  if (files.length === 0) return null;
  if (files.length > RECORD_FILES_MAX) return TOO_MANY_FILES_MESSAGE;
  if (files.some((file) => file.size > SUBMISSION_FILE_BYTES))
    return FILE_TOO_BIG_MESSAGE;
  if (totalBytesOf(files) > SUBMISSION_TOTAL_BYTES)
    return TOO_MANY_FILES_MESSAGE;
  return null;
}

/** The space counters and the pause switch as the page read them (section 4.5); a missing counter is 0. */
export type SpaceState = { school: number; total: number; paused: boolean };

/** A large submission is refused while large uploads are paused or when it would pass a budget (S6, S8, S11). */
export function spaceProblem(
  space: SpaceState,
  uploadBytes: number,
): string | null {
  if (!isLargeSubmission(uploadBytes)) return null;
  if (space.paused) return LARGE_PAUSED_MESSAGE;
  if (
    space.school + uploadBytes > SCHOOL_SUBMISSION_BUDGET ||
    space.total + uploadBytes > TOTAL_SUBMISSION_BUDGET
  )
    return SPACE_FULL_MESSAGE;
  return null;
}

// ── The student's hourly upload gate (S39) ──

const HOUR_MS = 60 * 60 * 1000;
/** At most this many upload starts an hour, across all of a student's assignments; mirrors firestore.rules. */
const UPLOAD_STARTS_PER_HOUR = 10;
/** A new window is started only this long after the hour, so a slow clock can't start one the rules refuse. */
const WINDOW_RESET_MARGIN_MS = 60_000;

export type HourlyGate = {
  windowStartMs: number;
  startsInWindow: number;
} | null;

/**
 * How this start counts on the gate: the first ever ("create"), one more in the current hour ("increment"), the
 * first of a new hour ("reset"), or none left ("full").
 */
export function hourlyGateStep(
  gate: HourlyGate,
  nowMs: number,
): "create" | "increment" | "reset" | "full" {
  if (!gate) return "create";
  if (nowMs >= gate.windowStartMs + HOUR_MS + WINDOW_RESET_MARGIN_MS)
    return "reset";
  return gate.startsInWindow < UPLOAD_STARTS_PER_HOUR ? "increment" : "full";
}

// ── File names (section 12) ──

const EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    ".pptx",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

// Path separators, control characters, and the bidirectional marks that can make "cod.exe" look like "exe.doc".
const BIDI_MARKS = new Set([
  0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066,
  0x2067, 0x2068, 0x2069,
]);
const isSafeNameChar = (ch: string): boolean => {
  const code = ch.codePointAt(0) ?? 0;
  return (
    code >= 0x20 &&
    code !== 0x7f &&
    ch !== "/" &&
    ch !== "\\" &&
    !BIDI_MARKS.has(code)
  );
};

/**
 * A file name safe to store and to save: unsafe characters removed, the extension set from the detected type
 * (".jpeg" stays for a JPEG), and at most 200 characters. Used before a name is stored and again before a download.
 */
export function cleanFileName(name: string, mimeType: string): string {
  const ext = EXTENSIONS[mimeType] ?? "";
  let base = Array.from(name).filter(isSafeNameChar).join("").trim();
  const dot = base.lastIndexOf(".");
  const current = dot > 0 ? base.slice(dot).toLowerCase() : "";
  const keeps = current === ext || (ext === ".jpg" && current === ".jpeg");
  if (!keeps && dot > 0 && /^\.[a-z0-9]{1,5}$/.test(current))
    base = base.slice(0, dot).trim();
  const named = (keeps ? base : `${base || "file"}${ext}`) || `file${ext}`;
  return fitFileName(named);
}
