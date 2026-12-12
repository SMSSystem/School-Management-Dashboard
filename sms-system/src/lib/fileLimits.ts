// One home for the app's file-size limits and how a size is shown (SUBMISSION_FILES_SPEC.md section 13, PR A).
// Each limit says what it is for, so one name never means two sizes. Where a limit is enforced by the Firestore or
// Realtime Database rules as well, the comment names the rule that mirrors it. Pure, no Firebase.

const KIB = 1024;
const MIB = 1024 * 1024;

/** A file embedded in a Firestore document as base64 (student submissions, rubrics, small attachments). */
export const INLINE_FILE_BYTES = 500 * KIB;
/** A teacher's or admin's file kept in the Realtime Database; mirrors database.rules.json (size <= 5242880). */
export const LARGE_FILE_BYTES = 5 * MIB;
/** A photo before it is resized for a profile picture (imageUpload.ts). */
export const PHOTO_SOURCE_BYTES = 5 * MIB;

/** A record that holds several files (lesson notes, lesson plans): at most this many files... */
export const RECORD_FILES_MAX = 12;
/** ...and this many bytes in all. Enforced in the page only: rules cannot sum a list. */
export const RECORD_TOTAL_BYTES = 15 * MIB;

/** An institution logo chosen in the brand form or the setup wizard. */
export const LOGO_MAX_BYTES = 2 * MIB;
/** A principal's signature image in the setup wizard. */
export const SIGNATURE_MAX_BYTES = 1 * MIB;

/** A student may submit one piece of work at most this many times; mirrors firestore.rules (submissions). */
export const SUBMISSION_MAX_ATTEMPTS = 20;
/** The longest file name a submission stores; mirrors firestore.rules' validSubmissionFile() and validFileEntry(). */
export const SUBMISSION_NAME_MAX = 200;

// Submission files in Firestore chunks (SUBMISSION_FILES_SPEC.md sections 2.1, 2.3 and 4, PR C1). Each mirrors
// firestore.rules (validFileEntry, validFileList, validChunk, countersChangedFor).
/** One file a student hands in (S1). */
export const SUBMISSION_FILE_BYTES = 5 * MIB;
/** A submission's files together (S7), at most RECORD_FILES_MAX of them. */
export const SUBMISSION_TOTAL_BYTES = RECORD_TOTAL_BYTES;
/** The raw bytes in one chunk document (S10): 900 KiB, under Firestore's 1 MiB document limit. */
export const SUBMISSION_CHUNK_BYTES = 900 * KIB;
/** Over this many bytes in all, a submission is "large" and refused once the space budget is reached (S11). */
export const SUBMISSION_SMALL_BYTES = 512_000;
/** The space budget for submission files, in decimal bytes like the RTDB budgets (S8): per school... */
export const SCHOOL_SUBMISSION_BUDGET = 75_000_000;
/** ...and for every school together. */
export const TOTAL_SUBMISSION_BUDGET = 300_000_000;

/** A file size for display: "812 B", "340 KB", "4.8 MB". Empty for a size that is not a number. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < KIB) return `${Math.round(bytes)} B`;
  if (bytes < MIB) return `${Math.round(bytes / KIB)} KB`;
  return `${(bytes / MIB).toFixed(1)} MB`;
}

/** A limit as the forms show it, in whole units with no space: "500KB", "5MB", "15MB". */
export function formatLimit(bytes: number): string {
  return bytes >= MIB && bytes % MIB === 0
    ? `${bytes / MIB}MB`
    : `${Math.round(bytes / KIB)}KB`;
}

/** The whole megabytes in a limit, for wording such as "15 MB in total". */
export const limitMb = (bytes: number): number => bytes / MIB;
