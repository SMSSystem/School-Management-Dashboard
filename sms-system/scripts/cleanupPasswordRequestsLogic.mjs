// The pure part of cleanup-password-requests.mjs: its flags and the expiry cutoff. Kept apart from the Firestore calls
// so the tests can run it.

// The flags are the same as prune-orphan-submissions.mjs's (--key, --institution, --live), so the parser is shared.
export { parseOrphanArgs as parseCleanupArgs } from "./pruneOrphanSubmissionsLogic.mjs";

/** A request lives 7 days from requestedAt: REQUEST_LIFE_MS in src/lib/passwordRequests.ts (a test keeps them equal). */
export const REQUEST_LIFE_MS = 7 * 24 * 60 * 60 * 1000;

/** Requests asked for before this moment (ms since the epoch) have expired. */
export function expiryCutoff(nowMs) {
  return nowMs - REQUEST_LIFE_MS;
}

/** Firestore takes at most 500 writes in a batch. */
export const BATCH_MAX = 500;

/** Splits a list into batches of at most `size`. */
export function inBatches(items, size = BATCH_MAX) {
  const out = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
