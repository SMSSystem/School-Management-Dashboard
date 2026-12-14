// The limits of the device cache of downloaded submission files (SUBMISSION_FILES_SPEC.md section 5.2, S33). Pure, so
// the size and age rules can be tested without IndexedDB; submissionFileCache.ts keeps the copies.

export const CACHE_MAX_BYTES = 50 * 1024 * 1024;
const CACHE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export type CacheEntryMeta = {
  key: string;
  size: number;
  lastUsedAt: number;
  expiresAt: number;
};

/** When a copy saved now must go: after 14 days, or when the file is removed from the school, if that is sooner. */
export function expiryFor(
  savedAt: number,
  filesDeleteAt?: number | null,
): number {
  const limit = savedAt + CACHE_MAX_AGE_MS;
  return typeof filesDeleteAt === "number" && filesDeleteAt < limit
    ? filesDeleteAt
    : limit;
}

export const isExpired = (entry: CacheEntryMeta, now: number): boolean =>
  entry.expiresAt <= now;

/** The copies that have expired. */
function expiredKeys(
  entries: readonly CacheEntryMeta[],
  now: number,
): string[] {
  return entries.filter((e) => isExpired(e, now)).map((e) => e.key);
}

/**
 * The copies to drop so that one of `size` bytes fits: every expired copy, then the least recently used, whichever
 * account they belong to (the 50 MB is shared by everyone on the device). A copy with the same key is replaced, so it
 * is not counted. Returns null when the file is too big to keep at all.
 */
export function keysToDrop(
  entries: readonly CacheEntryMeta[],
  incoming: { key: string; size: number },
  now: number,
): string[] | null {
  if (incoming.size > CACHE_MAX_BYTES) return null;
  const drop = expiredKeys(entries, now);
  const kept = entries
    .filter((e) => e.key !== incoming.key && !isExpired(e, now))
    .sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  let used = kept.reduce((sum, e) => sum + e.size, 0) + incoming.size;
  for (const oldest of kept) {
    if (used <= CACHE_MAX_BYTES) break;
    drop.push(oldest.key);
    used -= oldest.size;
  }
  return drop;
}
