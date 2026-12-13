// Types for convertLegacySubmissionFilesLogic.mjs, so the TypeScript tests can import it.

export const CHUNK_BYTES: number;
export const LARGE_OVER_BYTES: number;
export const SCHOOL_BUDGET: number;
export const GRADED_KEEP_MS: number;
export type ConvertOptions = {
  keyPath: string | null;
  institution: string | null;
  limit: number | null;
  live: boolean;
};
export function parseConvertArgs(
  argv: string[],
):
  | { opts: ConvertOptions; help?: undefined; error?: undefined }
  | { help: true; opts?: undefined; error?: undefined }
  | { error: string; opts?: undefined; help?: undefined };
export function isLegacySubmission(
  d: Record<string, unknown> | null | undefined,
): boolean;
export function decodeDataUrl(
  url: unknown,
): { mimeType: string; bytes: Uint8Array } | null;
export function chunkSlices(
  size: number,
): { id: string; start: number; end: number }[];
export function filesDeleteAtMs(p: {
  gradedAtMs?: number;
  termEndAtMs?: number;
}): number | null;
export type ConversionPlan = {
  skip?: undefined;
  uploadId: string;
  bytes: Uint8Array;
  chunks: { id: string; start: number; end: number }[];
  upload: {
    status: "committed";
    fileSizes: number[];
    totalBytes: number;
    large: boolean;
  };
  fields: {
    fileNames: string[];
    fileTypes: string[];
    fileSizes: number[];
    totalBytes: number;
    large: boolean;
    termId: string;
    filesDeleteAtMs: number;
    filesRemoved: false;
  };
};
export function planConversion(
  sub: Record<string, unknown>,
  assignment: { termId?: unknown; termEndAtMs?: number } | null,
): ConversionPlan | { skip: string };
export function schoolReport(p: { counterBytes: unknown; addBytes: number }): {
  after: number;
  overBudget: boolean;
};
export type ConversionRow = {
  submissions: number;
  attempts: number;
  bytes: number;
  skipped: number;
  overBudget: boolean;
};
export function totalConversion(rows: ConversionRow[]): {
  submissions: number;
  attempts: number;
  bytes: number;
  skipped: number;
  schoolsOverBudget: number;
};
export function writesFor(t: {
  submissions: number;
  attempts: number;
  bytes: number;
}): number;
