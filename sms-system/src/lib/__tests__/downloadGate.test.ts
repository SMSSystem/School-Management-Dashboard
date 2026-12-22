import { describe, expect, it } from 'vitest';
import rulesRaw from '../../../database.rules.json?raw';
import {
  DOWNLOADS_STOP_TOTAL_BYTES,
  DOWNLOAD_ALL_OFF_SCHOOL_BYTES,
  DOWNLOAD_ALL_OFF_TOTAL_BYTES,
  MAX_DOWNLOAD_STEP_BYTES,
  READER_HOURLY_CAP_BYTES,
  READER_WINDOW_MS,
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
} from '../downloadGate';

describe('downloadLevel', () => {
  it('is normal below every limit', () => {
    expect(downloadLevel({ school: 0, total: 0 })).toBe('normal');
    expect(downloadLevel({ school: DOWNLOAD_ALL_OFF_SCHOOL_BYTES - 1, total: DOWNLOAD_ALL_OFF_TOTAL_BYTES - 1 })).toBe('normal');
  });

  it('is soft from either the school share or the total', () => {
    expect(downloadLevel({ school: DOWNLOAD_ALL_OFF_SCHOOL_BYTES, total: 0 })).toBe('soft');
    expect(downloadLevel({ school: 0, total: DOWNLOAD_ALL_OFF_TOTAL_BYTES })).toBe('soft');
  });

  it('is hard from the total, whatever the school has used', () => {
    expect(downloadLevel({ school: 0, total: DOWNLOADS_STOP_TOTAL_BYTES - 1 })).toBe('soft');
    expect(downloadLevel({ school: 0, total: DOWNLOADS_STOP_TOTAL_BYTES })).toBe('hard');
  });

  it('keeps the limits inside the 10 GB a month that Spark allows', () => {
    expect(DOWNLOAD_ALL_OFF_SCHOOL_BYTES).toBeLessThan(DOWNLOAD_ALL_OFF_TOTAL_BYTES);
    expect(DOWNLOAD_ALL_OFF_TOTAL_BYTES).toBeLessThan(DOWNLOADS_STOP_TOTAL_BYTES);
    expect(DOWNLOADS_STOP_TOTAL_BYTES).toBeLessThan(10_000_000_000);
  });
});

describe('wireBytes', () => {
  it('counts base64 and the short prefix', () => {
    expect(wireBytes(3000)).toBe(4100);
  });

  it('keeps a maximum-size file inside the step the rules allow', () => {
    expect(wireBytes(5 * 1024 * 1024)).toBeLessThanOrEqual(MAX_DOWNLOAD_STEP_BYTES);
    expect(wireBytes(50 * 1024 * 1024)).toBe(MAX_DOWNLOAD_STEP_BYTES);
  });
});

describe('paths', () => {
  it('uses the UTC month', () => {
    expect(downloadMonth(new Date('2026-11-30T23:59:59Z'))).toBe('2026-11');
    expect(downloadMonth(new Date('2026-12-01T00:00:00Z'))).toBe('2026-12');
  });

  it('builds the counters the rules know', () => {
    expect(totalDownloadsPath('2026-11')).toBe('usage/downloads/2026-11/total/bytes');
    expect(schoolDownloadsPath('2026-11', 'abc')).toBe('usage/downloads/2026-11/institutions/abc/bytes');
  });
});

describe('matches database.rules.json', () => {
  const rules = JSON.parse(rulesRaw).rules;

  it('has the same step limit, the hourly cap and the window', () => {
    const reader = rules.usage.downloads.$month.readers.$uid['.validate'];
    expect(reader).toContain(`=== ${MAX_DOWNLOAD_STEP_BYTES}`);
    expect(reader).toContain(`<= ${READER_HOURLY_CAP_BYTES}`);
    expect(reader).toContain(`>= ${READER_WINDOW_MS}`);
  });

  it('has both switches at the paths this file reads', () => {
    expect(READS_PAUSED_PATH).toBe('config/largeFileReadsPaused');
    expect(WRITES_PAUSED_PATH).toBe('config/largeFileWritesPaused');
    expect(rules.config.largeFileReadsPaused['.write']).toBe(false);
    expect(rules.config.largeFileWritesPaused['.write']).toBe(false);
  });
});

describe('the hourly window per account', () => {
  const prev = { windowStart: 1_000_000, bytes: 400_000_000 };

  it('reads a stored window, or nothing from a malformed one', () => {
    expect(readerWindowFrom({ windowStart: 5, bytes: 6, key: 'k' })).toEqual({ windowStart: 5, bytes: 6 });
    expect(readerWindowFrom(null)).toBeNull();
    expect(readerWindowFrom({ windowStart: '5', bytes: 6 })).toBeNull();
  });

  it('starts a new hour with no window, or once an hour has passed', () => {
    expect(windowExpired(null, 0)).toBe(true);
    expect(windowExpired(prev, prev.windowStart + READER_WINDOW_MS - 1)).toBe(false);
    expect(windowExpired(prev, prev.windowStart + READER_WINDOW_MS)).toBe(true);
  });

  it('adds the step within the hour and refuses past the cap', () => {
    expect(nextReaderWindow(prev, 100_000_000, false)).toEqual({ reset: false, bytes: READER_HOURLY_CAP_BYTES });
    expect(nextReaderWindow(prev, 100_000_001, false)).toBe('capped');
    expect(nextReaderWindow(prev, 7_000_000, true)).toEqual({ reset: true, bytes: 7_000_000 });
    expect(nextReaderWindow(null, 7_000_000, false)).toEqual({ reset: true, bytes: 7_000_000 });
  });

  it('builds one update: the reader record and both counters raised by the step', () => {
    const base = { month: '2026-12', institutionId: 'inst1', uid: 'u1', key: 'k', step: 4100, now: 'NOW', increment: 'INC' };
    const kept = buildDownloadCountUpdate({ ...base, prev, next: { reset: false, bytes: prev.bytes + 4100 } });
    expect(kept).toEqual({
      [readerPath('2026-12', 'u1')]: { institutionId: 'inst1', key: 'k', step: 4100, at: 'NOW', windowStart: prev.windowStart, bytes: prev.bytes + 4100 },
      [totalDownloadsPath('2026-12')]: 'INC',
      [schoolDownloadsPath('2026-12', 'inst1')]: 'INC',
    });
    const reset = buildDownloadCountUpdate({ ...base, prev, next: { reset: true, bytes: 4100 } });
    expect((reset[readerPath('2026-12', 'u1')] as { windowStart: unknown }).windowStart).toBe('NOW');
  });
});
