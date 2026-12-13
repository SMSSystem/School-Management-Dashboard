import {
  doc,
  Timestamp,
  type Firestore,
  type WriteBatch,
} from "firebase/firestore";
import { seedDoc } from "./helpers";

// A student's submission in the only shape the rules accept since PR C2 (SUBMISSION_FILES_SPEC.md 4.2–4.4): its file
// in chunks under an upload record, the submission holding the names, types and sizes. For tests about the submission
// itself (times, attempts, closing, grading), the upload record is seeded as reserved, so each test needs only the
// commit batch; submissionChunks.rules.test.ts covers the reserve and the chunks.

export const FILE = {
  name: "essay.pdf",
  mimeType: "application/pdf",
  size: 1234,
};

/** The inline file of builds before v2.96.0: seeded as an unconverted document, and refused as a write. */
export const INLINE_FILE = {
  fileDataUrl: "data:application/pdf;base64,JVBERi0xLjQK",
  fileName: FILE.name,
  mimeType: FILE.mimeType,
  fileSize: FILE.size,
};

const uploadPath = (assignmentPath: string, uid: string, uploadId: string) =>
  `${assignmentPath}/submissions/${uid}/uploads/${uploadId}`;

/** A reserved upload of FILE, as the reserve batch leaves it, seeded with the rules off. */
export function seedPendingUpload(
  assignmentPath: string,
  uid: string,
  uploadId: string,
) {
  return seedDoc(uploadPath(assignmentPath, uid, uploadId), {
    status: "pending",
    fileSizes: [FILE.size],
    totalBytes: FILE.size,
    large: false,
    createdAt: Timestamp.now(),
  });
}

/** The submission's file fields for that upload; the assignment's term and term end, as the page copies them. */
export function chunkedFile(
  uploadId: string,
  term: { termId: string; termEndAt: Timestamp },
) {
  return {
    uploadId,
    fileNames: [FILE.name],
    fileTypes: [FILE.mimeType],
    fileSizes: [FILE.size],
    totalBytes: FILE.size,
    large: false,
    termId: term.termId,
    filesDeleteAt: term.termEndAt,
    filesRemoved: false,
  };
}

const CHUNKED_KEYS = new Set([
  "uploadId",
  "fileNames",
  "fileTypes",
  "fileSizes",
  "totalBytes",
  "large",
  "termId",
  "filesDeleteAt",
  "filesRemoved",
]);

/** A submission or attempt with its chunked file fields taken out, to put the inline file in their place. */
export function withoutChunkedFile(
  d: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(d).filter(([k]) => !CHUNKED_KEYS.has(k)),
  );
}

/** An attempt's copy of the file fields. */
export const attemptFile = {
  fileNames: [FILE.name],
  fileTypes: [FILE.mimeType],
  fileSizes: [FILE.size],
  totalBytes: FILE.size,
};

/** Adds the upload's commit (pending to committed) to the page's submission batch. */
export function commitUploadIn(
  batch: WriteBatch,
  db: Firestore,
  assignmentPath: string,
  uid: string,
  uploadId: string,
) {
  batch.update(doc(db, uploadPath(assignmentPath, uid, uploadId)), {
    status: "committed",
  });
}
