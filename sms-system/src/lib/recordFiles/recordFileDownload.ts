import { getDoc } from "firebase/firestore";
import { institutionSubdoc } from "../paths";
import {
  BlobMissingError,
  BlobStoppedError,
  getBlobDataUrl,
} from "../blobStore";
import { browserOnline } from "../connectionStatus";
import { dataUrlToBlob, saveBlob } from "../downloadFile";
import { FileOfflineError } from "../fileOffline";
import {
  getStoredFile,
  markDownloaded,
  storeFile,
  type NoteFileRef,
} from "../noteFileStore";
import type { RecordFileCollection } from "./recordFileDocs";

// Fetches one of a record's files on demand (LESSON_NOTES_FEATURE_SPEC.md §6): one getDoc() against that file's
// attachment/{id} sub-document, and a Realtime Database read for a large file. Nothing is read until the user asks, and
// nothing at all when this device already holds a copy (noteFileStore.ts). Shared by every record that holds files;
// lessonNoteAttachment.ts binds it to lesson notes and their wording.
//
// Deliberately NOT a React Query hook: queryClient.ts persists query results to sessionStorage (~5MB), and a base64
// payload of up to ~700KB would blow that quota after a handful of opens.

/** The rules refused this person the file. Each record type words its own message (see NoteFileRefusedError). */
export class RecordFileRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecordFileRefusedError";
  }
}

export type RecordFileReadOptions = {
  /** Refuses a large file whose download could not be counted. */
  strictCounter?: boolean;
  /** The error to throw when the rules refuse the file. */
  refused: () => RecordFileRefusedError;
  /** The message when the file no longer exists. */
  missingMessage: string;
};

/** Reads a file from Firebase. */
export async function fetchRecordFile(
  institutionId: string,
  collection: RecordFileCollection,
  recordId: string,
  fileId: string,
  read: RecordFileReadOptions,
): Promise<Blob> {
  const snap = await getDoc(
    institutionSubdoc(
      institutionId,
      collection,
      recordId,
      "attachment",
      fileId,
    ),
  ).catch((error: unknown) => {
    if ((error as { code?: string } | null)?.code === "permission-denied")
      throw read.refused();
    throw error;
  });
  if (!snap.exists()) throw new BlobMissingError(read.missingMessage);
  const file = snap.data() as {
    dataUrl?: string;
    blobKey?: string;
    size: number;
  };

  // A file over ~500KB is in the Realtime Database; fetch it only now, on demand.
  const options = { strictCounter: read.strictCounter };
  const dataUrl = file.blobKey
    ? await getBlobDataUrl(institutionId, file.blobKey, file.size, options)
    : file.dataUrl;
  if (!dataUrl) throw new BlobMissingError(read.missingMessage);
  return dataUrlToBlob(dataUrl);
}

/**
 * What a failed read means for Download all: a stop or being offline ends the run, a missing or refused file will not
 * change on a retry, and anything else may be the network.
 */
export function classifyRecordFileFailure(
  error: unknown,
): "retry" | "skip" | "halt" {
  if (error instanceof BlobStoppedError || error instanceof FileOfflineError)
    return "halt";
  return error instanceof BlobMissingError ||
    error instanceof RecordFileRefusedError
    ? "skip"
    : "retry";
}

/**
 * This device's copy of a file if it has one, otherwise `fetch`, keeping a copy for next time. `recordId` is the key of
 * the record's copies (a lesson note's id). A copy is not checked against the rules again, so one saved before a
 * person's access changed stays until sign-out. Offline with no copy, it fails at once with FileOfflineError instead of
 * waiting for Firebase to give up (DOCUMENT_VIEWER_SPEC.md DV13, DV32).
 */
export async function loadRecordFile(
  uid: string,
  recordId: string,
  file: NoteFileRef,
  fetch: () => Promise<Blob>,
): Promise<Blob> {
  const stored = await getStoredFile(uid, recordId, file);
  if (stored) return stored;
  if (!browserOnline()) throw new FileOfflineError();
  const blob = await fetch();
  await storeFile(uid, recordId, file, blob);
  return blob;
}

/** One file, as a download: hands it to the browser and records that it was downloaded. */
export async function saveRecordFile(
  uid: string,
  recordId: string,
  file: NoteFileRef,
  blob: Blob,
): Promise<void> {
  saveBlob(blob, file.fileName);
  await markDownloaded(uid, recordId, [file.id]);
}
