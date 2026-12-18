// When a submission's files go, and which are due (SUBMISSION_FILES_SPEC.md S9, S12, S13a, S18, section 8, PR E1).
// A submission keeps its files until the term ends; grading brings that forward to 14 days after the grade, never
// past the term's end, and a re-grade starts the 14 days again. A Return puts it back to the term's end. Pure, so
// the page, grading and the tests share it; the writes are in grading.ts, returnSubmission.ts and uploadCleanup.ts.

/** How long files stay after grading (S9). */
export const FILES_KEPT_AFTER_GRADING_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The `filesDeleteAt` to write at a grade, in ms: 14 days after the server's time, or the term's end when that comes
 * first (S13a: 14 days only, when the assignment has no term end). The rules accept 14 days less up to 2 minutes, so
 * `serverNowMs` must never be ahead of the server: pass `submittedAtMs(Date.now(), offset)` from submissionChecks.ts.
 */
export function gradeFilesDeleteAtMs(
  serverNowMs: number,
  termEndAtMs: number | null,
): number {
  const afterGrading = serverNowMs + FILES_KEPT_AFTER_GRADING_MS;
  return termEndAtMs === null
    ? afterGrading
    : Math.min(afterGrading, termEndAtMs);
}

type Millis = { toMillis(): number };

/** The fields of a submission that say whether its files are still kept. */
export type FileRemovalFields = {
  uploadId?: string;
  fileSizes?: number[];
  totalBytes?: number;
  filesDeleteAt?: Millis;
  filesRemoved?: boolean;
};

/** What the file list says: kept until a date, or removed on one. Nothing for work with no removal date. */
export type FilesStatus =
  | { kind: "kept"; untilMs: number }
  | { kind: "removed"; onMs: number }
  | null;

/**
 * Removed once `filesRemoved` is set or the date has passed: from then on nobody downloads them, even while the
 * clean-up hasn't run yet.
 */
export function filesStatus(
  sub: FileRemovalFields,
  nowMs: number,
): FilesStatus {
  const at = sub.filesDeleteAt?.toMillis();
  if (at === undefined) return null;
  return sub.filesRemoved || at <= nowMs
    ? { kind: "removed", onMs: at }
    : { kind: "kept", untilMs: at };
}

/** One submission whose files are due for removal, with what the clean-up needs and nothing to read. */
export type DueRemoval = {
  studentId: string;
  /** Set for a group's submission (GROUP_WORK_SPEC.md, PR W2a): its files sit under groupSubmissions/{groupId}. */
  groupId?: string;
  uploadId: string;
  fileSizes: number[];
  totalBytes: number;
};

/** The submissions the page has loaded whose files are due: past `filesDeleteAt`, not yet removed, with an upload. */
export function dueForRemoval(
  submissions: Readonly<Record<string, FileRemovalFields>>,
  nowMs: number,
): DueRemoval[] {
  return Object.entries(submissions).flatMap(([studentId, sub]) => {
    const at = sub.filesDeleteAt?.toMillis();
    if (
      sub.filesRemoved !== false ||
      at === undefined ||
      at > nowMs ||
      !sub.uploadId
    )
      return [];
    return [
      {
        studentId,
        uploadId: sub.uploadId,
        fileSizes: sub.fileSizes ?? [],
        totalBytes: Number(sub.totalBytes ?? 0),
      },
    ];
  });
}

/**
 * The groups' submissions whose files are due (GROUP_WORK_SPEC.md, PR W3b1), keyed by group id: the same check, each
 * with its `groupId`, since a group's files sit under groupSubmissions/{groupId} (the shape Free space now uses).
 */
export function dueGroupRemovals(
  submissions: Readonly<Record<string, FileRemovalFields>>,
  nowMs: number,
): DueRemoval[] {
  return dueForRemoval(submissions, nowMs).map((d) => ({
    ...d,
    groupId: d.studentId,
  }));
}
