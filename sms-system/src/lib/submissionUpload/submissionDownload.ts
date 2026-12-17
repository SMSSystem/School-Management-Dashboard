// Downloads one file of a student's submission (SUBMISSION_FILES_SPEC.md sections 5 and 12, PR C1). Files in chunks
// are read only when asked, one read per chunk (no listener), joined, and saved, never shown in the page: a Blob with
// the type found from the file's first bytes, and a cleaned name.
//
// A file read once is kept on this device, encrypted (submissionFileCache.ts, S33), so opening it again costs no reads,
// and never past the school's own removal date for it (PR E1).
// The cache is loaded on first use, so the assignment page doesn't carry it.

import { Bytes, doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { BLOB_DOWNLOAD_TIMEOUT_MS, withTimeout } from "../blobStoreLogic";
import { saveBlob } from "../downloadFile";
import { sniffDocumentType } from "../documentUpload";
import { chunkPath } from "./uploadBatches";
import { cleanFileName, fileChunkIds, type SubmissionFile } from "./uploadPlan";

export const FILE_UNAVAILABLE_MESSAGE =
  "This file couldn't be downloaded. It may have been removed. Try again later.";

/** The file's chunks are gone or don't add up: trying again won't help. */
export class SubmissionFileMissingError extends Error {
  constructor() {
    super(FILE_UNAVAILABLE_MESSAGE);
  }
}

export type SubmissionOwner = {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  /** A group's work (GROUP_WORK_SPEC.md section 4.4): its files sit under groupSubmissions/{groupId} (PR W2b2). */
  groupId?: string;
  uploadId?: string;
  // When the school removes the files (S9): the device's copy goes no later.
  filesDeleteAt?: { toMillis(): number };
};

const loadCache = () => import("./submissionFileCache");

async function readChunks(
  r: SubmissionOwner & { uploadId: string },
  file: SubmissionFile,
): Promise<Uint8Array<ArrayBuffer>> {
  // Offline, get() waits for a connection and never fails, so the button would stay on "Downloading…" for good.
  const snaps = await withTimeout(
    Promise.all(
      fileChunkIds(file.index, file.size).map((id) =>
        getDoc(doc(db, chunkPath(r, id))),
      ),
    ),
    BLOB_DOWNLOAD_TIMEOUT_MS,
  ).catch(() => {
    throw new Error(FILE_UNAVAILABLE_MESSAGE);
  });
  const parts = snaps.map((snap) => snap.data()?.data);
  if (!parts.every((part): part is Bytes => part instanceof Bytes))
    throw new SubmissionFileMissingError();
  const bytes = new Uint8Array(new ArrayBuffer(file.size));
  let offset = 0;
  for (const part of parts) {
    const chunk = part.toUint8Array();
    if (offset + chunk.length > file.size)
      throw new SubmissionFileMissingError();
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset !== file.size) throw new SubmissionFileMissingError();
  return bytes;
}

/**
 * One file as a Blob: this device's copy if it has one, otherwise read from Firestore and kept for next time.
 * `uid` is the signed-in person, whose key encrypts the copy.
 */
export async function loadSubmissionFile(
  uid: string,
  owner: SubmissionOwner,
  file: SubmissionFile,
): Promise<Blob> {
  if (!owner.uploadId) throw new SubmissionFileMissingError();
  const r = { ...owner, uploadId: owner.uploadId };
  const ref = { uploadId: r.uploadId, index: file.index, size: file.size };
  const cache = await loadCache();
  let bytes = await cache.getCachedFile(uid, ref);
  if (!bytes) {
    bytes = await readChunks(r, file);
    await cache.putCachedFile(
      uid,
      ref,
      bytes,
      owner.filesDeleteAt?.toMillis() ?? null,
    );
  }
  const type =
    sniffDocumentType(bytes.subarray(0, 16), file.mimeType, file.name) ??
    "application/octet-stream";
  return new Blob([bytes], { type });
}

/** The name to save a file under: cleaned, with the extension of its detected type. */
const submissionFileName = (file: SubmissionFile, blob: Blob): string =>
  cleanFileName(file.name, blob.type || file.mimeType);

export async function downloadSubmissionFile(
  uid: string,
  owner: SubmissionOwner,
  file: SubmissionFile,
): Promise<void> {
  const blob = await loadSubmissionFile(uid, owner, file);
  saveBlob(blob, submissionFileName(file, blob));
}

/** How Download all treats a failed file: a removed file is skipped, anything else (a timeout) is tried again. */
export function classifySubmissionFileFailure(
  error: unknown,
): "retry" | "skip" | "halt" {
  return error instanceof SubmissionFileMissingError ? "skip" : "retry";
}
