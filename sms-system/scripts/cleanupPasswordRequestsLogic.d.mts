// Types for cleanupPasswordRequestsLogic.mjs, so the TypeScript tests can import it.

export { parseOrphanArgs as parseCleanupArgs } from "./pruneOrphanSubmissionsLogic.mjs";
export const REQUEST_LIFE_MS: number;
export function expiryCutoff(nowMs: number): number;
export const BATCH_MAX: number;
export function inBatches<T>(items: T[], size?: number): T[][];
