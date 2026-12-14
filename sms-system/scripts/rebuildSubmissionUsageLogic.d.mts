// Types for rebuildSubmissionUsageLogic.mjs, so the TypeScript tests can import it.

export type RebuildOptions = { keyPath: string | null; live: boolean };
export type CounterChange = {
  id: string;
  before: number;
  after: number;
  diff: number;
};

export function parseRebuildArgs(
  argv: string[],
):
  | { opts: RebuildOptions; help?: undefined; error?: undefined }
  | { help: true; opts?: undefined; error?: undefined }
  | { error: string; opts?: undefined; help?: undefined };
export function sumUploads(
  uploads: { path: string; totalBytes: number }[],
): Map<string, number>;
export function counterChanges(
  counters: Map<string, number>,
  sums: Map<string, number>,
): CounterChange[];
