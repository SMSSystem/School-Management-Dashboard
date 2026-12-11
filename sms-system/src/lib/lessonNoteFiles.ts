import type { LessonNoteDocument, LessonNoteFile } from './firebase';
import { limitMb, RECORD_FILES_MAX, RECORD_TOTAL_BYTES } from './fileLimits';
import {
  recordFileMeterLabel as recordMeterLabel,
  recordFileMeterPercent as recordMeterPercent,
  newRecordFileId,
  saveRemovalFirstHint,
  validateRecordFile,
  type RecordFileLimits,
} from './recordFiles/recordFileLimits';

// Several files per lesson note (LESSON_NOTES_FEATURE_SPEC.md amendment).
// The note carries each file's metadata in `attachments` (so lists and the view
// modal show names and sizes without reading a file) and the matching document
// ids in `attachmentIds`; each file's body is its own document at
// lessonNotes/{noteId}/attachment/{id}, read only when it is downloaded.
// Pure logic, so the form, the delete cascade and the tests share one rule set. The rules themselves are shared with
// other records that hold files (recordFiles/recordFileLimits.ts); this file binds the lesson-note limits and wording.

export const MAX_LESSON_NOTE_FILES = RECORD_FILES_MAX; // mirrors firestore.rules' attachments.size() cap
/** Total across a note's files, enforced here only (rules cannot sum a list). */
export const MAX_LESSON_NOTE_TOTAL_BYTES = RECORD_TOTAL_BYTES;
export const MAX_LESSON_NOTE_TOTAL_MB = limitMb(MAX_LESSON_NOTE_TOTAL_BYTES);

/** The id of the one file a note had before several were allowed. */
export const LEGACY_FILE_ID = 'data';

export const newLessonNoteFileId = newRecordFileId;

type NoteFileFields = Pick<
  LessonNoteDocument,
  'hasAttachment' | 'attachments' | 'attachmentFileName' | 'attachmentMimeType' | 'attachmentSize'
>;

/**
 * A note's files, in the order they were added. A note written before several
 * files were allowed has only the single-file fields; it is read as one file
 * with the legacy id, so it keeps working until the migration script has run.
 */
export function noteFiles(note: NoteFileFields): LessonNoteFile[] {
  if (Array.isArray(note.attachments)) return note.attachments;
  if (note.hasAttachment && note.attachmentFileName) {
    return [
      {
        id: LEGACY_FILE_ID,
        fileName: note.attachmentFileName,
        mimeType: note.attachmentMimeType ?? '',
        size: note.attachmentSize ?? 0,
      },
    ];
  }
  return [];
}

/** The lesson-note limits and wording for the shared file rules (recordFiles/recordFileLimits.ts). */
export const LESSON_NOTE_FILE_LIMITS: RecordFileLimits = {
  maxFiles: MAX_LESSON_NOTE_FILES,
  maxTotalBytes: MAX_LESSON_NOTE_TOTAL_BYTES,
  noun: 'note',
};

/** Why one more file cannot be added to a note holding `current`, or null when it can. */
export const validateAddedFile = (current: readonly { size: number }[], file: { size: number }): string | null =>
  validateRecordFile(current, file, LESSON_NOTE_FILE_LIMITS);

/** How much of a note's total is used, for the form's meter. */
export const fileMeterPercent = (usedBytes: number): number => recordMeterPercent(usedBytes, LESSON_NOTE_FILE_LIMITS);

/** The form's meter: "4 of 12 files · 6.2 MB of 15 MB (41% used)". */
export const fileMeterLabel = (fileCount: number, usedBytes: number): string =>
  recordMeterLabel(fileCount, usedBytes, LESSON_NOTE_FILE_LIMITS);

/** Added to a budget refusal when the same save also removes files (see commitWithBlobs). */
export const SAVE_REMOVAL_FIRST_HINT = saveRemovalFirstHint(LESSON_NOTE_FILE_LIMITS.noun);

export {
  addedFilesMessage,
  blobLookupIds,
  planFileChanges,
  uploadProgressLabel,
  type SkippedFile,
} from './recordFiles/recordFileLimits';

/** The note-level metadata for a file (what `attachments` holds). */
export const fileMetadata = (f: LessonNoteFile): LessonNoteFile => ({
  id: f.id,
  fileName: f.fileName,
  mimeType: f.mimeType,
  size: f.size,
});

/** A short label for a list row: the name of one file, or a count. */
export function filesLabel(files: readonly LessonNoteFile[]): string {
  if (files.length === 0) return '';
  return files.length === 1 ? files[0].fileName : `${files.length} files`;
}
