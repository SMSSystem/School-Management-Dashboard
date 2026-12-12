// Downloads one file of a student's submission (SUBMISSION_FILES_SPEC.md sections 5 and 12, PR C1). Files in chunks
// are read only when asked, one read per chunk (no listener), joined, and saved, never shown in the page: a Blob with
// the type found from the file's first bytes, and a cleaned name. Work handed in before v2.96.0 is saved from its
// inline data.

import { Bytes, doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { BLOB_DOWNLOAD_TIMEOUT_MS, withTimeout } from "../blobStoreLogic";
import { saveBlob, saveDataUrl } from "../downloadFile";
import { sniffDocumentType } from "../documentUpload";
import { chunkPath } from "./uploadBatches";
import { cleanFileName, fileChunkIds, type SubmissionFile } from "./uploadPlan";

export const FILE_UNAVAILABLE_MESSAGE =
  "This file couldn't be downloaded. It may have been removed. Try again later.";

type Owner = {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  uploadId?: string;
};

export async function downloadSubmissionFile(
  owner: Owner,
  file: SubmissionFile,
): Promise<void> {
  if (file.dataUrl) {
    await saveDataUrl(file.dataUrl, cleanFileName(file.name, file.mimeType));
    return;
  }
  if (!owner.uploadId) throw new Error(FILE_UNAVAILABLE_MESSAGE);
  const r = { ...owner, uploadId: owner.uploadId };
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
    throw new Error(FILE_UNAVAILABLE_MESSAGE);
  const bytes = new Uint8Array(file.size);
  let offset = 0;
  for (const part of parts) {
    const chunk = part.toUint8Array();
    if (offset + chunk.length > file.size)
      throw new Error(FILE_UNAVAILABLE_MESSAGE);
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset !== file.size) throw new Error(FILE_UNAVAILABLE_MESSAGE);
  const type =
    sniffDocumentType(bytes.subarray(0, 16), file.mimeType, file.name) ??
    "application/octet-stream";
  saveBlob(new Blob([bytes], { type }), cleanFileName(file.name, type));
}
