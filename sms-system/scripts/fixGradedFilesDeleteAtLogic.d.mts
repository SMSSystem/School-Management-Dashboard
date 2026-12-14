// Types for fixGradedFilesDeleteAtLogic.mjs, so the TypeScript tests can import it.

export { parseOrphanArgs as parseFixArgs } from "./pruneOrphanSubmissionsLogic.mjs";

export const FILES_KEPT_AFTER_GRADING_MS: number;

export function fixedFilesDeleteAt(p: {
  gradedAtMs: number | undefined;
  filesDeleteAtMs: number | undefined;
  termEndAtMs: number | undefined;
  filesRemoved: boolean | undefined;
}): number | null;
