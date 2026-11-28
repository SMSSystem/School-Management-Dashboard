import { getDoc, getDocs } from "firebase/firestore";
import { institutionSubcollection, institutionSubdoc } from "../paths";
import type { ProcessedDocument } from "../documentUpload";

// How a record's file is stored (LARGE_ATTACHMENTS_RTDB_SPEC.md, section 4.2): each file's sub-document
// {collection}/{recordId}/attachment/{fileId} holds EITHER the file itself (dataUrl, up to 500KB) OR a blobKey pointing
// at the Realtime Database (up to 5MB), never both. firestore.rules enforces the same. Shared by every record that holds
// files (LESSON_PLANS_FEATURE_SPEC.md section 7.4); lessonNoteFile.ts binds it to lesson notes.

/** The collections whose records keep files in an `attachment` sub-collection. Lesson plans join it when they are built. */
export type RecordFileCollection = "lessonNotes";

/** The attachment sub-document's fields for a file, embedded or by key. */
export function attachmentData(
  file: Pick<ProcessedDocument, "dataUrl" | "fileName" | "mimeType" | "size">,
  blobKey: string | null,
): Record<string, unknown> {
  const meta = {
    fileName: file.fileName,
    mimeType: file.mimeType,
    size: file.size,
  };
  return blobKey ? { blobKey, ...meta } : { dataUrl: file.dataUrl, ...meta };
}

/**
 * Every file document of a record, with its Realtime Database key if it has one. Used when the record is deleted: the
 * documents are removed in the same batch and the keys' files afterwards. One read per file document. If the list
 * cannot be read it falls back to `fallbackIds` (a lesson note's one legacy file id), so the delete still goes ahead;
 * whatever it misses is left for the owner-run sweep.
 */
export async function recordFileDocs(
  institutionId: string,
  collection: RecordFileCollection,
  recordId: string,
  fallbackIds: readonly string[] = [],
): Promise<{ id: string; blobKey: string | null }[]> {
  try {
    const snap = await getDocs(
      institutionSubcollection(
        institutionId,
        collection,
        recordId,
        "attachment",
      ),
    );
    return snap.docs.map((d) => {
      const key = d.data().blobKey;
      return { id: d.id, blobKey: typeof key === "string" ? key : null };
    });
  } catch {
    return fallbackIds.map((id) => ({ id, blobKey: null }));
  }
}

/**
 * The Realtime Database keys of some of a record's files, by file id (files held inline, missing, or unreadable are
 * left out). One read per id. Call it BEFORE the write that replaces or deletes those documents, since a key is lost
 * with its document. Never throws: a miss only leaves a file for the owner-run sweep.
 */
export async function existingRecordBlobKeys(
  institutionId: string,
  collection: RecordFileCollection,
  recordId: string,
  fileIds: readonly string[],
): Promise<Record<string, string>> {
  const keys: Record<string, string> = {};
  await Promise.all(
    fileIds.map(async (id) => {
      try {
        const snap = await getDoc(
          institutionSubdoc(
            institutionId,
            collection,
            recordId,
            "attachment",
            id,
          ),
        );
        const key = snap.data()?.blobKey;
        if (typeof key === "string") keys[id] = key;
      } catch {
        // Non-fatal: the sweep script clears it.
      }
    }),
  );
  return keys;
}
