import { getDoc } from 'firebase/firestore';
import { institutionSubdoc } from './paths';
import { LEGACY_FILE_ID } from './lessonNoteFiles';
import { existingRecordBlobKeys, recordFileDocs } from './recordFiles/recordFileDocs';

// How a lesson note's file is recorded (LARGE_ATTACHMENTS_RTDB_SPEC.md, section
// 4.2): each file's sub-document lessonNotes/{id}/attachment/{fileId} holds EITHER the file
// itself (dataUrl, up to 500KB) OR a blobKey pointing at the Realtime Database
// (up to 5MB), never both. firestore.rules enforces the same. The reads are shared with other records that hold files
// (recordFiles/recordFileDocs.ts); this file binds them to lesson notes.

export { attachmentData } from './recordFiles/recordFileDocs';

/**
 * Every file document of a note (up to twelve), with its Realtime Database key if it has one, for the delete cascade.
 * If the list cannot be read it falls back to the single legacy file id (recordFileDocs).
 */
export const noteFileDocs = (
  institutionId: string,
  lessonNoteId: string,
): Promise<{ id: string; blobKey: string | null }[]> =>
  recordFileDocs(institutionId, 'lessonNotes', lessonNoteId, [LEGACY_FILE_ID]);

/** The Realtime Database keys of some of a note's files, by file id. Call it before the write (recordFileDocs). */
export const existingBlobKeys = (
  institutionId: string,
  lessonNoteId: string,
  fileIds: readonly string[],
): Promise<Record<string, string>> => existingRecordBlobKeys(institutionId, 'lessonNotes', lessonNoteId, fileIds);

/**
 * The key of a note's current large file, or null (no file, an embedded file,
 * or unreadable). One read. Call it BEFORE the write that replaces or deletes
 * the sub-document, since the key is lost with it; the caller then removes the
 * old file from the Realtime Database after that write succeeds. Never throws:
 * a miss only leaves a file for the owner-run sweep.
 */
export async function existingBlobKey(institutionId: string, lessonNoteId: string): Promise<string | null> {
  try {
    const snap = await getDoc(institutionSubdoc(institutionId, 'lessonNotes', lessonNoteId, 'attachment', LEGACY_FILE_ID));
    const key = snap.data()?.blobKey;
    return typeof key === 'string' ? key : null;
  } catch {
    return null;
  }
}
