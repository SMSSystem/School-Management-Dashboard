// Student submission write flow — ASSIGNMENTS_FEATURE_SPEC.md §4.2/§5.3/§9.4
// (Implementation Order step 5). One client-side batch per submit/resubmit:
// the SubmissionDocument "current state", a new SubmissionAttemptDocument,
// and the SubmissionTombstoneDocument (created on first submission, updated
// on every resubmission after).

import { doc, getDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { computeDeleteAt, computeStatus } from './submissionRetention';
import { fitFileName, submitBlockedReason, submittedAtMs } from './submissionChecks';
import { DocumentValidationError, processDocumentUpload } from './documentUpload';

export type SubmitAssignmentWorkParams = {
  institutionId: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  classId: string;
  assignmentDueDate: string; // AssignmentDocument.dueDate, denormalized onto the submission/attempt
  dueDateTimestamp: Timestamp; // AssignmentDocument.dueDateTimestamp
  submissionsCloseAt?: Timestamp; // AssignmentDocument.submissionsCloseAt: no submissions after it (S14)
  file: File;
};

export async function submitAssignmentWork(params: SubmitAssignmentWorkParams): Promise<void> {
  const {
    institutionId,
    assignmentId,
    studentId,
    studentName,
    classId,
    assignmentDueDate,
    dueDateTimestamp,
    submissionsCloseAt,
    file,
  } = params;

  const upload = await processDocumentUpload(file);
  // The rules accept a name of at most 200 characters (SUBMISSION_FILES_SPEC.md PR A).
  const processed = { ...upload, fileName: fitFileName(upload.fileName) };

  const submissionRef = doc(
    db,
    'institutions', institutionId,
    'assignments', assignmentId,
    'submissions', studentId,
  );
  const tombstoneRef = doc(
    db,
    'institutions', institutionId,
    'assignments', assignmentId,
    'submissionTombstones', studentId,
  );

  const [existingSubmissionSnap, existingTombstoneSnap] = await Promise.all([
    getDoc(submissionRef),
    getDoc(tombstoneRef),
  ]);

  const previousAttempts = existingSubmissionSnap.data()?.currentAttemptNumber as number | undefined;

  // The device clock corrected by the Realtime Database's server-time offset, as exams do; the exam module is loaded
  // only now, at submit time.
  const { fetchServerOffset } = await import('./examAttemptSession');
  const offset = await fetchServerOffset();

  // The rules refuse work after closing (S14), on graded work (S19) and a 21st attempt; say why plainly instead of
  // letting the write fail.
  const blocked = submitBlockedReason({
    status: existingSubmissionSnap.data()?.status as string | undefined,
    attempts: previousAttempts,
    closeAtMs: submissionsCloseAt?.toMillis(),
    nowMs: Date.now() + (offset ?? 0),
  });
  if (blocked) throw new DocumentValidationError(blocked);
  const currentAttemptNumber = (previousAttempts ?? 0) + 1;

  const attemptRef = doc(
    db,
    'institutions', institutionId,
    'assignments', assignmentId,
    'submissions', studentId,
    'attempts', String(currentAttemptNumber),
  );

  // A concrete client Timestamp, deliberately not serverTimestamp() — the
  // rule's expectedDeleteAt()/expectedSubmissionStatus() recompute deleteAt/
  // status from this exact field value via request.resource.data.submittedAt,
  // so this write and the rule's check must start from the identical value.
  // A serverTimestamp() sentinel would resolve to request.time at rule
  // evaluation, which this client can't know in advance to derive a
  // matching deleteAt/status from before the write actually lands.
  // The rules accept it only within 2 minutes before request.time (S30), so the device clock is corrected by the
  // server-time offset fetched above.
  const submittedAt = Timestamp.fromMillis(submittedAtMs(Date.now(), offset));
  const deleteAt = computeDeleteAt(dueDateTimestamp, submittedAt);
  const status = computeStatus(dueDateTimestamp, submittedAt);

  const batch = writeBatch(db);

  if (existingSubmissionSnap.exists()) {
    batch.update(submissionRef, {
      currentAttemptNumber,
      fileDataUrl: processed.dataUrl,
      fileName: processed.fileName,
      mimeType: processed.mimeType,
      fileSize: processed.size,
      submittedAt,
      status,
      deleteAt,
    });
  } else {
    batch.set(submissionRef, {
      institutionId,
      assignmentId,
      studentId,
      studentName,
      classId,
      currentAttemptNumber,
      fileDataUrl: processed.dataUrl,
      fileName: processed.fileName,
      mimeType: processed.mimeType,
      fileSize: processed.size,
      submittedAt,
      status,
      assignmentDueDate,
      deleteAt,
    });
  }

  batch.set(attemptRef, {
    attemptNumber: currentAttemptNumber,
    fileDataUrl: processed.dataUrl,
    fileName: processed.fileName,
    mimeType: processed.mimeType,
    fileSize: processed.size,
    submittedAt,
    assignmentDueDate,
    deleteAt,
  });

  if (existingTombstoneSnap.exists()) {
    batch.update(tombstoneRef, {
      lastSubmittedAt: submittedAt,
      attemptCount: ((existingTombstoneSnap.data()?.attemptCount as number | undefined) ?? 0) + 1,
    });
  } else {
    batch.set(tombstoneRef, {
      studentId,
      firstSubmittedAt: submittedAt,
      lastSubmittedAt: submittedAt,
      attemptCount: 1,
      wasGraded: false,
    });
  }

  await batch.commit();
}
