// Copies of downloaded submission files on this device (SUBMISSION_FILES_SPEC.md section 5.2, S33), so opening the
// same work again, while grading or at home, costs no Firebase reads.
//
// - Every copy is encrypted with the person's own key (offline/sessionKey.ts, users/{uid}/deviceKeys/outbox), fetched
//   or created the first time a file is kept. Entry ids are one-way tags of the account, upload and file, so nothing on
//   disk says whose work it is.
// - At most 50 MB, shared by every account on the device, least recently used dropped first; nothing older than
//   14 days or past the file's removal date (submissionFileCacheLogic.ts).
// - Deliberately NOT deleted at sign-out (sessionPurge.ts lists the exception): without the key the copies can't be
//   read, and the same account signing in again gets its key back. Other accounts' copies stay, unreadable to anyone
//   else. Minors' files are never kept unencrypted, so they never go into noteFileStore.ts.
// - Where IndexedDB or the key can't be used, copies are kept in memory for the open page; the reload after sign-out
//   clears them. Never throws: a file that can't be kept is simply read again next time.

import { idbDone as done, openIndexedDb } from "@/lib/indexedDb";
import { sealBytes, tagOf, unsealBytes } from "@/lib/offline/offlineCrypto";
import { establishSessionKey } from "@/lib/offline/sessionKey";
import {
  CACHE_MAX_BYTES,
  expiryFor,
  isExpired,
  keysToDrop,
} from "./submissionFileCacheLogic";

// Never rename: a renamed database would strand every device's copies.
const DB_NAME = "sms_submission_files";
const FILES = "files";

export type CachedFileRef = { uploadId: string; index: number; size: number };

export type CacheEntry = {
  key: string;
  owner: string;
  size: number;
  savedAt: number;
  lastUsedAt: number;
  expiresAt: number;
  iv: Uint8Array<ArrayBuffer>;
  /**
   * The sealed bytes. A Blob, which IndexedDB keeps on disk and reads only when asked, so listing the entries to choose
   * what to drop reads the small fields, not up to 50 MB of files.
   */
  data: Blob;
};

export type CacheBackend = {
  get(key: string): Promise<CacheEntry | undefined>;
  all(): Promise<CacheEntry[]>;
  put(entry: CacheEntry): Promise<void>;
  delete(key: string): Promise<void>;
};

function indexedDbBackend(database: IDBDatabase): CacheBackend {
  const store = (mode: IDBTransactionMode = "readonly") =>
    database.transaction(FILES, mode).objectStore(FILES);
  return {
    get: (key) => done(store().get(key)),
    all: () => done(store().getAll()),
    put: async (entry) => void (await done(store("readwrite").put(entry))),
    delete: async (key) => void (await done(store("readwrite").delete(key))),
  };
}

let backendPromise: Promise<CacheBackend | null> | null = null;

/** IndexedDB, or null where it can't be used (then copies live in memory). */
function backend(): Promise<CacheBackend | null> {
  backendPromise ??= (async () => {
    try {
      if (typeof indexedDB === "undefined") return null;
      return indexedDbBackend(await openIndexedDb(DB_NAME, [FILES], "key"));
    } catch {
      return null;
    }
  })();
  return backendPromise;
}

let keyFor: (uid: string) => Promise<CryptoKey | null> = establishSessionKey;

/** Test seams: a backend (or null for none) and a key source; call with no arguments to go back to the real ones. */
export function setSubmissionCacheForTests(next?: {
  backend: CacheBackend | null;
  key: (uid: string) => Promise<CryptoKey | null>;
}): void {
  backendPromise = next ? Promise.resolve(next.backend) : null;
  keyFor = next?.key ?? establishSessionKey;
  memory.clear();
}

// ── The memory fallback ─────────────────────────────────────────────────────

type MemoryCopy = {
  bytes: Uint8Array<ArrayBuffer>;
  size: number;
  lastUsedAt: number;
  expiresAt: number;
};
const memory = new Map<string, MemoryCopy>();
const memoryKey = (uid: string, ref: CachedFileRef) =>
  `${uid}/${ref.uploadId}/${ref.index}`;

function memoryGet(
  uid: string,
  ref: CachedFileRef,
  now: number,
): Uint8Array<ArrayBuffer> | null {
  const key = memoryKey(uid, ref);
  const copy = memory.get(key);
  if (!copy) return null;
  if (isExpired({ key, ...copy }, now) || copy.size !== ref.size) {
    memory.delete(key);
    return null;
  }
  copy.lastUsedAt = now;
  return copy.bytes;
}

function memoryPut(
  uid: string,
  ref: CachedFileRef,
  bytes: Uint8Array<ArrayBuffer>,
  expiresAt: number,
  now: number,
): void {
  const key = memoryKey(uid, ref);
  const drop = keysToDrop(
    [...memory].map(([k, c]) => ({ key: k, ...c })),
    { key, size: bytes.length },
    now,
  );
  if (!drop) return;
  for (const k of drop) memory.delete(k);
  memory.set(key, { bytes, size: bytes.length, lastUsedAt: now, expiresAt });
}

// ── The encrypted store ─────────────────────────────────────────────────────

const entryKey = (uid: string, ref: CachedFileRef) =>
  tagOf(`submission:${uid}/${ref.uploadId}/${ref.index}`);
const ownerTag = (uid: string) => tagOf(`owner:${uid}`);

/** This device's copy of a file, or null. A copy that this account can't decrypt is a miss and is left alone. */
export async function getCachedFile(
  uid: string,
  ref: CachedFileRef,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const now = Date.now();
  const inMemory = memoryGet(uid, ref, now);
  if (inMemory) return inMemory;
  try {
    const store = await backend();
    if (!store) return null;
    const key = await entryKey(uid, ref);
    const entry = await store.get(key);
    if (!entry) return null;
    if (
      isExpired(entry, now) ||
      entry.size !== ref.size ||
      entry.owner !== (await ownerTag(uid))
    ) {
      if (isExpired(entry, now)) await store.delete(key);
      return null;
    }
    const cryptoKey = await keyFor(uid);
    if (!cryptoKey) return null;
    const bytes = await unsealBytes(cryptoKey, key, {
      iv: entry.iv,
      data: await entry.data.arrayBuffer(),
    });
    if (!bytes || bytes.length !== ref.size) return null;
    await store.put({ ...entry, lastUsedAt: now });
    return bytes;
  } catch {
    return null;
  }
}

/** Whether every one of these files has a copy this account could use, without decrypting them. */
export async function hasCachedFiles(
  uid: string,
  refs: readonly CachedFileRef[],
): Promise<boolean> {
  if (refs.length === 0) return false;
  const now = Date.now();
  try {
    const store = await backend();
    const owner = await ownerTag(uid);
    for (const ref of refs) {
      const copy = memory.get(memoryKey(uid, ref));
      if (
        copy &&
        !isExpired({ key: "", ...copy }, now) &&
        copy.size === ref.size
      )
        continue;
      const entry = store
        ? await store.get(await entryKey(uid, ref))
        : undefined;
      if (
        !entry ||
        entry.owner !== owner ||
        entry.size !== ref.size ||
        isExpired(entry, now)
      )
        return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps a copy, encrypted, dropping expired and least recently used copies to stay within 50 MB. `filesDeleteAt` is
 * the file's removal date (from PR E), so a copy never outlives the school's own.
 */
export async function putCachedFile(
  uid: string,
  ref: CachedFileRef,
  bytes: Uint8Array<ArrayBuffer>,
  filesDeleteAt?: number | null,
): Promise<void> {
  if (bytes.length > CACHE_MAX_BYTES) return;
  const now = Date.now();
  const expiresAt = expiryFor(now, filesDeleteAt);
  if (expiresAt <= now) return;
  try {
    const store = await backend();
    const cryptoKey = store ? await keyFor(uid) : null;
    if (!store || !cryptoKey) {
      memoryPut(uid, ref, bytes, expiresAt, now);
      return;
    }
    const key = await entryKey(uid, ref);
    const entries = await store.all();
    const drop = keysToDrop(entries, { key, size: bytes.length }, now) ?? [];
    for (const k of drop) await store.delete(k);
    const sealed = await sealBytes(cryptoKey, key, bytes);
    await store.put({
      key,
      owner: await ownerTag(uid),
      size: bytes.length,
      savedAt: now,
      lastUsedAt: now,
      expiresAt,
      iv: sealed.iv,
      data: new Blob([sealed.data]),
    });
  } catch {
    // Quota, a closed database or no key: keep it for this page instead.
    memoryPut(uid, ref, bytes, expiresAt, now);
  }
}

/**
 * Removes every expired copy on this device, whatever account it belongs to. Only the plain `expiresAt` is read: no
 * seal is opened. Called at each sign-in (AuthContext.tsx), so a copy is gone within 14 days of being kept even on a
 * device where nothing is downloaded again, as the Privacy Notice says. Never throws.
 */
export async function dropExpiredCopies(now = Date.now()): Promise<void> {
  try {
    const store = await backend();
    if (!store) return;
    for (const entry of await store.all()) {
      if (isExpired(entry, now)) await store.delete(entry.key);
    }
  } catch {
    // The next copy kept prunes them.
  }
}
