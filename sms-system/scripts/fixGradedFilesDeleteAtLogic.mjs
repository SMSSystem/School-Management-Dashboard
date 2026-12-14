// The pure part of fix-graded-files-delete-at.mjs: its flags and the date it sets. Kept apart from the Firestore calls
// so the tests can run it.

// The flags are the same as prune-orphan-submissions.mjs's (--key, --institution, --live), so the parser is shared.
export { parseOrphanArgs as parseFixArgs } from "./pruneOrphanSubmissionsLogic.mjs";

/** 14 days: FILES_KEPT_AFTER_GRADING_MS in src/lib/submissionUpload/fileRemoval.ts (a test keeps them equal). */
export const FILES_KEPT_AFTER_GRADING_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The `filesDeleteAt` (ms) a graded submission should have under S9: 14 days after its grade, never past the term's
 * end. Null when nothing changes: its files are already removed, it lacks a grade time or a date, or its date is
 * already as early. Only ever brings the date forward, so a run twice changes nothing the second time.
 */
export function fixedFilesDeleteAt({
  gradedAtMs,
  filesDeleteAtMs,
  termEndAtMs,
  filesRemoved,
}) {
  if (filesRemoved !== false) return null;
  if (!Number.isFinite(gradedAtMs) || !Number.isFinite(filesDeleteAtMs))
    return null;
  const afterGrading = gradedAtMs + FILES_KEPT_AFTER_GRADING_MS;
  const target = Number.isFinite(termEndAtMs)
    ? Math.min(afterGrading, termEndAtMs)
    : afterGrading;
  return target < filesDeleteAtMs ? target : null;
}
