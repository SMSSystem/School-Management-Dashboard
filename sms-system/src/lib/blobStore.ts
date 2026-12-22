import type { Database } from 'firebase/database';
import { app, auth, databaseUrl, type Role } from './firebase';
import type { LargeUploadPolicy, ProcessedDocument } from './documentUpload';
import { needsBlobStore } from './documentUpload';
import { memberPath } from './membershipLogic';
import {
  DOWNLOADS_STOPPED_MESSAGE,
  HOURLY_DOWNLOAD_CAP_MESSAGE,
  LARGE_FILE_READS_PAUSED_MESSAGE,
  LARGE_FILE_WRITES_PAUSED_MESSAGE,
  NO_MEMBERSHIP_MESSAGE,
  READS_PAUSED_PATH,
  WRITES_PAUSED_PATH,
  buildDownloadCountUpdate,
  downloadLevel,
  downloadMonth,
  nextReaderWindow,
  readerPath,
  readerWindowFrom,
  schoolDownloadsPath,
  totalDownloadsPath,
  windowExpired,
  wireBytes,
  type DownloadLevel,
} from './downloadGate';
import {
  BLOB_DOWNLOAD_TIMEOUT_MS,
  BLOB_UPLOAD_TIMEOUT_MS,
  BLOB_USAGE_READ_TIMEOUT_MS,
  TOTAL_USAGE_PATH,
  blobPath,
  budgetMessage,
  budgetWarningMessage,
  buildDeleteUpdate,
  buildPutUpdate,
  checkBudget,
  institutionUsagePath,
  isPermissionDenied,
  withTimeout,
  newBlobKey,
  policyFor,
  type Usage,
} from './blobStoreLogic';

// Large lesson-note and assignment files (over 500KB, up to 5MB) are kept in the
// Realtime Database at /files/{institutionId}/{key}; Firestore holds only the
// key (docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md). This is the thin
// wrapper around the SDK; the paths, budgets and updates are in blobStoreLogic.ts.
//
// Rules for using it:
//  - read a file by its exact path with get(). NEVER attach a listener to /files
//    or an institution's folder (it would download every file), and never put a
//    file through React Query (its cache is persisted to sessionStorage, ~5MB).
//  - upload before writing the Firestore record that points at it, so a record
//    never refers to a missing file. If the Firestore write then fails, call
//    deleteBlob; an orphan left behind is removed by the owner-run sweep script.
//  - every download goes through getBlobDataUrl, which refuses past the monthly
//    limit and raises the download counters first (downloadGate.ts). The rules
//    accept a counter change only with a marker naming the file in the same write.
//
// Unlike the session lock this FAILS CLOSED: an unreachable database is an error
// the user sees, never a silent skip.

type Rtdb = typeof import('firebase/database');

export class BlobStoreError extends Error {}
/** A budget is full, so the file was refused before anything was written. */
export class BlobBudgetError extends BlobStoreError {}
/** The owner has paused large files, or the month's downloads have reached the limit. Trying again will not help. */
export class BlobStoppedError extends BlobStoreError {}
/** The file is gone. Trying again will not help. */
export class BlobMissingError extends BlobStoreError {}

const MAX_PUT_ATTEMPTS = 3;

/** Which upload limit applies to this role in this build (see policyFor). */
export const largeUploadPolicy = (role: Role | null | undefined): LargeUploadPolicy =>
  policyFor(role, !!databaseUrl);

async function load(): Promise<{ mod: Rtdb; database: Database }> {
  if (!databaseUrl) {
    throw new BlobStoreError(
      'The Realtime Database is not set up in this environment (VITE_FIREBASE_DATABASE_URL).',
    );
  }
  // Loaded on demand so the (sizeable) database SDK stays out of the main bundle.
  const mod = await import('firebase/database');
  return { mod, database: mod.getDatabase(app, databaseUrl) };
}

async function readUsage(mod: Rtdb, database: Database, institutionId: string): Promise<Usage> {
  const [inst, total] = await Promise.all([
    mod.get(mod.ref(database, institutionUsagePath(institutionId))),
    mod.get(mod.ref(database, TOTAL_USAGE_PATH)),
  ]);
  return { institution: Number(inst.val() ?? 0), total: Number(total.val() ?? 0) };
}

async function readUsageOrFail(mod: Rtdb, database: Database, institutionId: string): Promise<Usage> {
  try {
    return await withTimeout(readUsage(mod, database, institutionId), BLOB_USAGE_READ_TIMEOUT_MS);
  } catch {
    throw new BlobStoreError('Could not reach the file store. Check your connection and try again.');
  }
}

/** The warning to show when the school is running out of large-file storage, or null. Never throws. */
export async function readBudgetWarning(institutionId: string): Promise<string | null> {
  try {
    const { mod, database } = await load();
    return budgetWarningMessage(await readUsageOrFail(mod, database, institutionId));
  } catch {
    return null; // only a courtesy: the upload itself still checks the budgets
  }
}

/** Refuses when the owner has paused new large files. A failed read is left for the upload itself to report. */
async function assertUploadsOpen(mod: Rtdb, database: Database): Promise<void> {
  const flag = await withTimeout(mod.get(mod.ref(database, WRITES_PAUSED_PATH)), BLOB_USAGE_READ_TIMEOUT_MS).catch(() => null);
  if (flag?.val() === true) throw new BlobStoppedError(LARGE_FILE_WRITES_PAUSED_MESSAGE);
}

/**
 * Stores a file and returns its key for the Firestore record. One multi-path
 * update writes the file and raises both usage counters by its size; if another
 * upload moved a counter first the rules refuse it, so it re-reads and retries.
 */
export async function putBlob(
  institutionId: string,
  doc: Pick<ProcessedDocument, 'dataUrl' | 'mimeType' | 'size'>,
  uploadedBy: string,
): Promise<string> {
  const { mod, database } = await load();
  const key = newBlobKey();

  for (let attempt = 1; attempt <= MAX_PUT_ATTEMPTS; attempt++) {
    const usage = await readUsageOrFail(mod, database, institutionId);
    const problem = checkBudget(usage, doc.size);
    if (problem) throw new BlobBudgetError(budgetMessage(problem));

    try {
      await withTimeout(
        mod.update(
          mod.ref(database),
          buildPutUpdate({
            institutionId,
            key,
            dataUrl: doc.dataUrl,
            mimeType: doc.mimeType,
            size: doc.size,
            uploadedBy,
            uploadedAt: mod.serverTimestamp(),
            usage,
          }),
        ),
        BLOB_UPLOAD_TIMEOUT_MS,
      );
      return key;
    } catch (error) {
      if (isPermissionDenied(error) && attempt < MAX_PUT_ATTEMPTS) continue; // a counter moved: retry
      if (error instanceof Error && error.message === 'timeout') {
        throw new BlobStoreError('The upload is taking too long. Check your connection and try again.');
      }
      throw new BlobStoreError('The file could not be saved. Please try again.');
    }
  }
  throw new BlobStoreError('The file could not be saved. Please try again.');
}

const FILE_GONE_MESSAGE = 'This file is no longer available.';

/** Why a read of the file store failed: paused by the owner, too slow, or anything else. */
async function readFailure(mod: Rtdb, database: Database, error: unknown): Promise<BlobStoreError> {
  if (isPermissionDenied(error)) {
    const paused = await withTimeout(mod.get(mod.ref(database, READS_PAUSED_PATH)), BLOB_USAGE_READ_TIMEOUT_MS).catch(() => null);
    if (paused?.val() === true) return new BlobStoppedError(LARGE_FILE_READS_PAUSED_MESSAGE);
    // The rules let only the school's members in (members/{uid}); an account with no record yet is told so.
    const uid = auth.currentUser?.uid;
    const member = uid
      ? await withTimeout(mod.get(mod.ref(database, memberPath(uid))), BLOB_USAGE_READ_TIMEOUT_MS).catch(() => null)
      : null;
    if (member && !member.exists()) return new BlobStoppedError(NO_MEMBERSHIP_MESSAGE);
  }
  if (error instanceof Error && error.message === 'timeout') {
    return new BlobStoreError('The download is taking too long. Check your connection and try again.');
  }
  return new BlobStoreError('Could not load the file. Check your connection and try again.');
}

/**
 * Counts one download: this account's window and both counters, in one update the rules check
 * against the stored file's size. The first try trusts this device's clock about whether a new
 * hour has started; a refused write is retried on the other side of the hour (the clock may be
 * off) and then once more after re-reading (another tab may have counted). Throws
 * BlobStoppedError past the hourly limit, and the last refusal otherwise.
 */
async function countDownload(
  mod: Rtdb,
  database: Database,
  institutionId: string,
  key: string,
  step: number,
  month: string,
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new BlobStoreError('Sign in again to download this file.');
  const path = readerPath(month, uid);
  let capped = false;
  let lastError: unknown = new Error('PERMISSION_DENIED');
  for (let attempt = 0; attempt < 3; attempt++) {
    const snap = await withTimeout(mod.get(mod.ref(database, path)), BLOB_USAGE_READ_TIMEOUT_MS);
    const prev = readerWindowFrom(snap.val());
    const local = windowExpired(prev, Date.now());
    const next = nextReaderWindow(prev, step, attempt === 1 ? !local : local);
    if (next === 'capped') {
      capped = true;
      continue;
    }
    try {
      await withTimeout(
        mod.update(
          mod.ref(database),
          buildDownloadCountUpdate({
            month,
            institutionId,
            uid,
            key,
            step,
            prev,
            next,
            now: mod.serverTimestamp(),
            increment: mod.increment(step),
          }),
        ),
        BLOB_USAGE_READ_TIMEOUT_MS,
      );
      return;
    } catch (error) {
      if (!isPermissionDenied(error)) throw error;
      lastError = error;
    }
  }
  if (capped) throw new BlobStoppedError(HOURLY_DOWNLOAD_CAP_MESSAGE);
  throw lastError;
}

/**
 * Fetches a file's data URL by its exact path, on demand. It refuses once the month's
 * downloads reach the hard limit or this account's hourly limit, and raises both download
 * counters before reading, so a failed read may count slightly high, which is the safe
 * direction. The file's stored size is read first, since the rules check the count against it
 * (`_size`, the record's copy, is kept for callers but no longer trusted). A counter write that
 * fails is let through unless `strictCounter` is set, since the read would likely fail too; the
 * hourly limit always stops it.
 */
export async function getBlobDataUrl(
  institutionId: string,
  key: string,
  _size: number,
  options: { strictCounter?: boolean } = {},
): Promise<string> {
  const { mod, database } = await load();
  const month = downloadMonth();
  let snap;
  try {
    const total = await withTimeout(mod.get(mod.ref(database, totalDownloadsPath(month))), BLOB_USAGE_READ_TIMEOUT_MS);
    if (downloadLevel({ school: 0, total: Number(total.val() ?? 0) }) === 'hard') {
      throw new BlobStoppedError(DOWNLOADS_STOPPED_MESSAGE);
    }
    const stored = await withTimeout(mod.get(mod.ref(database, `${blobPath(institutionId, key)}/size`)), BLOB_USAGE_READ_TIMEOUT_MS);
    if (!stored.exists()) throw new BlobMissingError(FILE_GONE_MESSAGE);
    try {
      await countDownload(mod, database, institutionId, key, wireBytes(Number(stored.val())), month);
    } catch (error) {
      if (error instanceof BlobStoppedError || options.strictCounter) throw error;
    }
    snap = await withTimeout(mod.get(mod.ref(database, blobPath(institutionId, key))), BLOB_DOWNLOAD_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof BlobStoreError) throw error;
    throw await readFailure(mod, database, error);
  }
  const dataUrl = snap.exists() ? (snap.val() as { dataUrl?: unknown }).dataUrl : undefined;
  if (typeof dataUrl !== 'string') throw new BlobMissingError(FILE_GONE_MESSAGE);
  return dataUrl;
}

export type DownloadGate = { level: DownloadLevel; readsPaused: boolean };

/** This month's position against the download limits, for Download all, or null when it cannot be read. Never throws. */
export async function readDownloadGate(institutionId: string): Promise<DownloadGate | null> {
  try {
    const { mod, database } = await load();
    const month = downloadMonth();
    const [school, total, paused] = await withTimeout(
      Promise.all([
        mod.get(mod.ref(database, schoolDownloadsPath(month, institutionId))),
        mod.get(mod.ref(database, totalDownloadsPath(month))),
        mod.get(mod.ref(database, READS_PAUSED_PATH)),
      ]),
      BLOB_USAGE_READ_TIMEOUT_MS,
    );
    return {
      level: downloadLevel({ school: Number(school.val() ?? 0), total: Number(total.val() ?? 0) }),
      readsPaused: paused.val() === true,
    };
  } catch {
    return null;
  }
}

/**
 * Removes a file and lowers both counters by its size. Best effort: it never
 * throws, because by the time it runs the Firestore record is already gone and
 * the owner-run sweep removes whatever this misses. Returns whether it deleted.
 */
export async function deleteBlob(institutionId: string, key: string): Promise<boolean> {
  try {
    const { mod, database } = await load();
    for (let attempt = 1; attempt <= MAX_PUT_ATTEMPTS; attempt++) {
      const sizeSnap = await mod.get(mod.ref(database, `${blobPath(institutionId, key)}/size`));
      if (!sizeSnap.exists()) return false;
      const usage = await readUsage(mod, database, institutionId);
      try {
        await mod.update(
          mod.ref(database),
          buildDeleteUpdate({ institutionId, key, size: Number(sizeSnap.val()), usage, at: mod.serverTimestamp() }),
        );
        return true;
      } catch (error) {
        if (!isPermissionDenied(error)) return false; // otherwise a counter moved: retry
      }
    }
  } catch {
    // Non-fatal: the sweep script clears it.
  }
  return false;
}

/**
 * Removes several files, one at a time. Each delete reads the counters and then
 * writes them, and the rules refuse a write whose counter has moved, so overlapping
 * deletes refuse each other and can give up, leaving files for the sweep. Best
 * effort like deleteBlob: it never throws. Returns how many were deleted.
 */
export async function deleteBlobs(institutionId: string, keys: readonly string[]): Promise<number> {
  let deleted = 0;
  for (const key of keys) {
    if (await deleteBlob(institutionId, key)) deleted++;
  }
  return deleted;
}

/**
 * commitWithBlob for several files (a lesson note holds up to twelve). Each file
 * over the inline limit is uploaded in turn, then `commit` writes the Firestore
 * records, given one entry per file in the same order: its key, or null when it
 * is small and embedded. If an upload or `commit` fails, every file already
 * uploaded is removed again, so a failed save leaves nothing behind.
 *
 * All the large files are checked against the budgets together before the first
 * upload, so a note that cannot fit wastes no uploads. Files the same save removes
 * do not count as freed, since they are deleted only after `commit` succeeds, so a
 * note replaced near a full budget may be refused (the safe direction).
 *
 * `onUploading` stays on for the whole upload stage. `onProgress` reports the
 * uploads finished so far, out of the large files only.
 */
export async function commitWithBlobs(
  institutionId: string,
  files: readonly Pick<ProcessedDocument, 'dataUrl' | 'mimeType' | 'size'>[],
  uploadedBy: string,
  commit: (blobKeys: (string | null)[]) => Promise<void>,
  onUploading?: (uploading: boolean) => void,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const keys: (string | null)[] = files.map(() => null);
  const uploaded: string[] = [];
  const large = files.flatMap((file, i) => (needsBlobStore(file.size) ? [i] : []));
  try {
    if (large.length > 0) {
      onUploading?.(true);
      try {
        const { mod, database } = await load();
        await assertUploadsOpen(mod, database);
        const usage = await readUsageOrFail(mod, database, institutionId);
        const problem = checkBudget(usage, large.reduce((sum, i) => sum + files[i].size, 0));
        if (problem) throw new BlobBudgetError(budgetMessage(problem));
        onProgress?.(0, large.length);
        for (const i of large) {
          keys[i] = await putBlob(institutionId, files[i], uploadedBy);
          uploaded.push(keys[i] as string);
          onProgress?.(uploaded.length, large.length);
        }
      } finally {
        onUploading?.(false);
      }
    }
    await commit(keys);
  } catch (error) {
    await deleteBlobs(institutionId, uploaded); // best effort; the sweep clears a miss
    throw error;
  }
}

/**
 * Saves a record that points at a file, keeping the two stores in step: a file
 * over the inline limit is uploaded FIRST, then `commit` writes the Firestore
 * record (given the file's key, or null when the file is small and embedded).
 * If `commit` fails the just-uploaded file is removed again, so a failed save
 * does not leave a file nobody refers to. Small files never touch the Realtime
 * Database. `onUploading` lets a form show "Uploading…" while the file is sent.
 */
export async function commitWithBlob(
  institutionId: string,
  file: Pick<ProcessedDocument, 'dataUrl' | 'mimeType' | 'size'> | null,
  uploadedBy: string,
  commit: (blobKey: string | null) => Promise<void>,
  onUploading?: (uploading: boolean) => void,
): Promise<void> {
  if (!file || !needsBlobStore(file.size)) {
    await commit(null);
    return;
  }
  onUploading?.(true);
  let key: string;
  try {
    const { mod, database } = await load();
    await assertUploadsOpen(mod, database);
    key = await putBlob(institutionId, file, uploadedBy);
  } finally {
    onUploading?.(false);
  }
  try {
    await commit(key);
  } catch (error) {
    await deleteBlob(institutionId, key); // best effort; the sweep script clears a miss
    throw error;
  }
}
