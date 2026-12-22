// The monthly limit on Realtime Database downloads (LESSON_NOTE_12_FILES_SPEC.md section 6). Spark allows 10 GB a month
// across all schools, and going over can shut the app off for the rest of that month, so the app stops well before it.
// Pure, so the thresholds can be tested without a database; blobStore.ts reads and raises the counters.

export const DOWNLOAD_ALL_OFF_TOTAL_BYTES = 6_000_000_000;
export const DOWNLOAD_ALL_OFF_SCHOOL_BYTES = 3_000_000_000;
export const DOWNLOADS_STOP_TOTAL_BYTES = 8_500_000_000;
// The largest download step: what a 5 MB file costs on the wire, with room to spare. Mirrors database.rules.json, where
// a reader record's step may be at most this.
export const MAX_DOWNLOAD_STEP_BYTES = 7_100_000;

export const DOWNLOAD_ALL_OFF_MESSAGE = 'Download all is off for the rest of this month. You can still download each file.';
export const DOWNLOADS_STOPPED_MESSAGE = 'Large files can’t be downloaded for the rest of this month. Files under 500KB still work.';
export const LARGE_FILE_READS_PAUSED_MESSAGE = 'Large files are paused. Files under 500KB still work.';
// Shown when a large file is refused because this account has no membership record (lib/membershipLogic.ts) yet.
export const NO_MEMBERSHIP_MESSAGE =
  'Large files aren’t available to this account yet. Ask your school administrator.';

export const HOURLY_DOWNLOAD_CAP_MESSAGE =
  'You’ve downloaded a lot of large files this hour. Try again later. Files under 500KB still work.';
export const LARGE_FILE_WRITES_PAUSED_MESSAGE = 'Large file uploads are paused. Files under 500KB can still be saved.';

export const READS_PAUSED_PATH = 'config/largeFileReadsPaused';
export const WRITES_PAUSED_PATH = 'config/largeFileWritesPaused';

/** The counters' month, in UTC. Firebase does not say exactly when its month turns, which the thresholds' margin allows for. */
export const downloadMonth = (now: Date = new Date()): string => now.toISOString().slice(0, 7);

export const totalDownloadsPath = (month: string): string => `usage/downloads/${month}/total/bytes`;
export const schoolDownloadsPath = (month: string, institutionId: string): string =>
  `usage/downloads/${month}/institutions/${institutionId}/bytes`;

/** What a download of a file this size costs on the wire: base64, about 4/3, plus its short prefix. */
export const wireBytes = (size: number): number => Math.min(MAX_DOWNLOAD_STEP_BYTES, Math.ceil((size * 4) / 3) + 100);

export type DownloadUsage = { school: number; total: number };
export type DownloadLevel = 'normal' | 'soft' | 'hard';

export function downloadLevel(usage: DownloadUsage): DownloadLevel {
  if (usage.total >= DOWNLOADS_STOP_TOTAL_BYTES) return 'hard';
  if (usage.total >= DOWNLOAD_ALL_OFF_TOTAL_BYTES || usage.school >= DOWNLOAD_ALL_OFF_SCHOOL_BYTES) return 'soft';
  return 'normal';
}

// Each account's own record of what it has counted, which the rules require with every counter rise: it names the file,
// and the counters may rise only by that file's download size. Mirrors database.rules.json: at most this much per rolling
// hour per account, so one account can't push the month's counters to the stop.
export const READER_HOURLY_CAP_BYTES = 500_000_000;
export const READER_WINDOW_MS = 3_600_000;

export const readerPath = (month: string, uid: string): string => `usage/downloads/${month}/readers/${uid}`;

export type ReaderWindow = { windowStart: number; bytes: number };

/** The account's stored window, or null when there is none or it is malformed. */
export function readerWindowFrom(value: unknown): ReaderWindow | null {
  if (!value || typeof value !== 'object') return null;
  const { windowStart, bytes } = value as { windowStart?: unknown; bytes?: unknown };
  return typeof windowStart === 'number' && typeof bytes === 'number' ? { windowStart, bytes } : null;
}

/** Whether a new hour starts with this download, by the given clock. */
export const windowExpired = (prev: ReaderWindow | null, nowMs: number): boolean =>
  !prev || nowMs - prev.windowStart >= READER_WINDOW_MS;

/** The window after counting `step` bytes, starting a new one when `reset`; 'capped' past the hourly limit. */
export function nextReaderWindow(
  prev: ReaderWindow | null,
  step: number,
  reset: boolean,
): { reset: boolean; bytes: number } | 'capped' {
  if (reset || !prev) return { reset: true, bytes: step };
  const bytes = prev.bytes + step;
  return bytes > READER_HOURLY_CAP_BYTES ? 'capped' : { reset: false, bytes };
}

export type DownloadCountArgs = {
  month: string;
  institutionId: string;
  uid: string;
  key: string;
  step: number;
  prev: ReaderWindow | null;
  next: { reset: boolean; bytes: number };
  /** The SDK's server timestamp sentinel and increment(step), passed in so this stays SDK-free. */
  now: unknown;
  increment: unknown;
};

/** The one update that counts a download: the account's window and both counters raised by `step`. */
export function buildDownloadCountUpdate(a: DownloadCountArgs): Record<string, unknown> {
  return {
    [readerPath(a.month, a.uid)]: {
      institutionId: a.institutionId,
      key: a.key,
      step: a.step,
      at: a.now,
      windowStart: a.next.reset || !a.prev ? a.now : a.prev.windowStart,
      bytes: a.next.bytes,
    },
    [totalDownloadsPath(a.month)]: a.increment,
    [schoolDownloadsPath(a.month, a.institutionId)]: a.increment,
  };
}
