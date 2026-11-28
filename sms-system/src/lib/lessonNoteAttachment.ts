import {
  classifyRecordFileFailure,
  fetchRecordFile,
  loadRecordFile,
  RecordFileRefusedError,
  saveRecordFile,
} from './recordFiles/recordFileDownload';
import type { NoteFileRef } from './noteFileStore';

// Fetches one of a note's files on demand (LESSON_NOTES_FEATURE_SPEC.md §6). The reading, the device copy and the
// download are shared with other records that hold files (recordFiles/recordFileDownload.ts); this file binds them to
// lesson notes and words the messages for the students and parents who read a note's files.

export type NoteFileOptions = { strictCounter?: boolean; role?: string | null };

/** The rules refused this person the file: a student or parent may read only the files of their or their child's classes. */
export class NoteFileRefusedError extends RecordFileRefusedError {
  constructor(role?: string | null) {
    super(
      role === 'parent'
        ? "This file is for a class your child isn't in. Contact the school if you need it."
        : 'This file is for another class. Ask your teacher if you need it.',
    );
    this.name = 'NoteFileRefusedError';
  }
}

/** Reads a file from Firebase. `strictCounter` refuses a large file whose download could not be counted. */
export async function fetchLessonNoteFile(
  institutionId: string,
  lessonNoteId: string,
  fileId: string,
  options: NoteFileOptions = {},
): Promise<Blob> {
  return fetchRecordFile(institutionId, 'lessonNotes', lessonNoteId, fileId, {
    strictCounter: options.strictCounter,
    refused: () => new NoteFileRefusedError(options.role),
    missingMessage: 'This note’s file is no longer available.',
  });
}

/**
 * What a failed read means for Download all: a stop ends the run, a missing or refused file will not change on a
 * retry, and anything else may be the network.
 */
export const classifyNoteFileFailure = classifyRecordFileFailure;

/**
 * This device's copy of a file if it has one, otherwise from Firebase, keeping a copy for next time. A copy is not
 * checked against the rules again, so one saved before a student or a parent's child changed class stays until sign-out.
 */
export async function loadNoteFile(
  uid: string,
  institutionId: string,
  lessonNoteId: string,
  file: NoteFileRef,
  options: NoteFileOptions = {},
): Promise<Blob> {
  return loadRecordFile(uid, lessonNoteId, file, () =>
    fetchLessonNoteFile(institutionId, lessonNoteId, file.id, options),
  );
}

/** One file, as a download: hands it to the browser and records that it was downloaded. */
export async function downloadLessonNoteAttachment(
  uid: string,
  institutionId: string,
  lessonNoteId: string,
  file: NoteFileRef,
  options: NoteFileOptions = {},
): Promise<void> {
  await saveRecordFile(uid, lessonNoteId, file, await loadNoteFile(uid, institutionId, lessonNoteId, file, options));
}
