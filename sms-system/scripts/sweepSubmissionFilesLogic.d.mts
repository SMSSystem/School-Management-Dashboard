// Types for sweepSubmissionFilesLogic.mjs, so the TypeScript tests can import it.

export const PENDING_EXPIRES_MS: number;
export const GATE_UNUSED_MS: number;

export type SweepTotals = {
  dueSubmissions: number;
  dueBytes: number;
  staleUploads: number;
  staleBytes: number;
  oldSubmissions: number;
  oldSubmissionBytes: number;
  oldAttempts: number;
  unusedGates: number;
  skipped: number;
};

export function isStaleUpload(
  upload: { status: unknown; createdAtMs: number | undefined },
  nowMs: number,
): boolean;
export function institutionOfPath(path: string): string | null;
export function isSubmissionChild(path: string, kind: string): boolean;
export function tombstoneCollectionOf(submissionCollection: string): string;
export function planOldRecords(
  attempts: { path: string; submissionPath: string }[],
  submissions: Map<string, { exists: boolean; deleteAtMs?: number }>,
  nowMs: number,
): { wholeSubmissions: string[]; loneAttempts: string[] };
export function emptySweepTotals(): SweepTotals;
export function describeSweep(t: SweepTotals, live: boolean): string;
