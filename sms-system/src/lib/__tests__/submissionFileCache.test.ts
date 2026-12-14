import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bytes } from "firebase/firestore";
import hookRaw from "../../hooks/useRecordFilesDownloadAll.ts?raw";
import downloadAllRaw from "../../scenes/(dashboard)/list/assignments/[id]/SubmissionDownloadAll.tsx?raw";
import ledgerRaw from "../submissionUpload/submissionDownloadLedger.ts?raw";
import cacheRaw from "../submissionUpload/submissionFileCache.ts?raw";
import authRaw from "../AuthContext.tsx?raw";
import downloadRaw from "../submissionUpload/submissionDownload.ts?raw";
import { flat } from "./sourceText";

// The device cache of downloaded submission files (SUBMISSION_FILES_SPEC.md section 5.2, S33).

const chunkDocs = new Map<string, Uint8Array>();
const getDoc = vi.fn(async (path: string) => ({
  data: () =>
    chunkDocs.has(path)
      ? { data: Bytes.fromUint8Array(chunkDocs.get(path)!) }
      : undefined,
}));

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  doc: vi.fn((_db: unknown, path: string) => path),
  getDoc: (path: string) => getDoc(path),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

const { importKey, newKeyBytes, sealBytes, unsealBytes } =
  await import("../offline/offlineCrypto");
const cache = await import("../submissionUpload/submissionFileCache");
const logic = await import("../submissionUpload/submissionFileCacheLogic");
const {
  loadSubmissionFile,
  classifySubmissionFileFailure,
  SubmissionFileMissingError,
} = await import("../submissionUpload/submissionDownload");
const { submissionFileLedger, clearSubmissionLedgersForTests } =
  await import("../submissionUpload/submissionDownloadLedger");
const { chunkPath } = await import("../submissionUpload/uploadBatches");
const { fileChunkIds } = await import("../submissionUpload/uploadPlan");

type Backend = import("../submissionUpload/submissionFileCache").CacheBackend;
type Entry = import("../submissionUpload/submissionFileCache").CacheEntry;

function fakeBackend(): Backend & { entries: Map<string, Entry> } {
  const entries = new Map<string, Entry>();
  return {
    entries,
    get: async (key) => entries.get(key),
    all: async () => [...entries.values()],
    put: async (entry) => void entries.set(entry.key, entry),
    delete: async (key) => void entries.delete(key),
  };
}

const bytesOf = (...values: number[]) =>
  new Uint8Array(new ArrayBuffer(values.length)).map((_, i) => values[i]);
const DAY = 24 * 60 * 60 * 1000;

let keys: Record<string, CryptoKey>;
let backend: ReturnType<typeof fakeBackend>;

beforeEach(async () => {
  keys = {
    a: await importKey(newKeyBytes()),
    b: await importKey(newKeyBytes()),
  };
  backend = fakeBackend();
  cache.setSubmissionCacheForTests({
    backend,
    key: async (uid) => keys[uid] ?? null,
  });
  chunkDocs.clear();
  getDoc.mockClear();
});

afterEach(() => {
  cache.setSubmissionCacheForTests();
  clearSubmissionLedgersForTests();
  vi.useRealTimers();
});

describe("sealBytes", () => {
  it("round-trips raw bytes, and refuses another id or another key", async () => {
    const bytes = bytesOf(1, 2, 3);
    const sealed = await sealBytes(keys.a, "id-1", bytes);
    expect(new Uint8Array(sealed.data)).not.toEqual(bytes);
    expect(await unsealBytes(keys.a, "id-1", sealed)).toEqual(bytes);
    expect(await unsealBytes(keys.a, "id-2", sealed)).toBeUndefined();
    expect(await unsealBytes(keys.b, "id-1", sealed)).toBeUndefined();
  });
});

describe("cache limits", () => {
  it("expires after 14 days, or at the file's removal date when that is sooner", () => {
    expect(logic.expiryFor(0)).toBe(14 * DAY);
    expect(logic.expiryFor(0, 3 * DAY)).toBe(3 * DAY);
    expect(logic.expiryFor(0, 30 * DAY)).toBe(14 * DAY);
  });

  it("drops expired copies, then the least recently used, across every account", () => {
    const MB = 1024 * 1024;
    const entries = [
      { key: "old", size: 10 * MB, lastUsedAt: 1, expiresAt: 100 },
      { key: "lru", size: 30 * MB, lastUsedAt: 2, expiresAt: 10_000 },
      { key: "new", size: 15 * MB, lastUsedAt: 3, expiresAt: 10_000 },
    ];
    expect(logic.keysToDrop(entries, { key: "x", size: 10 * MB }, 500)).toEqual(
      ["old", "lru"],
    );
    expect(
      logic.keysToDrop(entries.slice(1), { key: "x", size: 5 * MB }, 50),
    ).toEqual([]); // exactly 50 MB fits
    expect(
      logic.keysToDrop(entries, { key: "x", size: 51 * MB }, 50),
    ).toBeNull();
  });
});

describe("submissionFileCache", () => {
  const ref = { uploadId: "up1", index: 0, size: 3 };

  it("keeps an encrypted copy that the same account reads back, even after its key was forgotten and fetched again", async () => {
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    const [entry] = backend.entries.values();
    // A Blob, so listing entries doesn't read every file into memory.
    expect(entry.data).toBeInstanceOf(Blob);
    expect(new Uint8Array(await entry.data.arrayBuffer())).not.toEqual(
      bytesOf(7, 8, 9),
    );
    expect(JSON.stringify(entry)).not.toContain("up1");
    // A sign-out forgets the key in sessionStorage and leaves the database: the same key comes back from Firestore.
    expect(await cache.getCachedFile("a", ref)).toEqual(bytesOf(7, 8, 9));
    expect(await cache.hasCachedFiles("a", [ref])).toBe(true);
  });

  it("is a miss for another account, and leaves that account's copy in place", async () => {
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    expect(await cache.getCachedFile("b", ref)).toBeNull();
    expect(await cache.hasCachedFiles("b", [ref])).toBe(false);
    expect(backend.entries.size).toBe(1);
  });

  it("can't be read with the wrong key", async () => {
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    cache.setSubmissionCacheForTests({ backend, key: async () => keys.b });
    expect(await cache.getCachedFile("a", ref)).toBeNull();
  });

  it("forgets a copy after 14 days", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    vi.setSystemTime(14 * DAY);
    expect(await cache.getCachedFile("a", ref)).toBeNull();
    expect(backend.entries.size).toBe(0);
  });

  it("drops expired copies of every account at sign-in, and keeps live ones", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    await cache.putCachedFile("b", ref, bytesOf(7, 8, 9));
    vi.setSystemTime(DAY);
    await cache.putCachedFile(
      "a",
      { ...ref, uploadId: "up2" },
      bytesOf(1, 2, 3),
    );
    await cache.dropExpiredCopies(14 * DAY + 1);
    expect([...backend.entries.values()].map((e) => e.savedAt)).toEqual([DAY]);
  });

  it("falls back to memory when IndexedDB can't be used", async () => {
    cache.setSubmissionCacheForTests({ backend: null, key: async () => null });
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    expect(await cache.getCachedFile("a", ref)).toEqual(bytesOf(7, 8, 9));
    expect(await cache.getCachedFile("b", ref)).toBeNull();
  });

  it("falls back to memory when the key can't be read", async () => {
    cache.setSubmissionCacheForTests({ backend, key: async () => null });
    await cache.putCachedFile("a", ref, bytesOf(7, 8, 9));
    expect(backend.entries.size).toBe(0);
    expect(await cache.getCachedFile("a", ref)).toEqual(bytesOf(7, 8, 9));
  });
});

describe("loadSubmissionFile", () => {
  const owner = {
    institutionId: "i",
    assignmentId: "as",
    studentId: "s",
    uploadId: "up1",
  };
  const file = {
    index: 0,
    name: "essay.pdf",
    size: 5,
    mimeType: "application/pdf",
  };
  const pdf = bytesOf(0x25, 0x50, 0x44, 0x46, 0x2d); // %PDF-

  beforeEach(() => {
    const [id] = fileChunkIds(file.index, file.size);
    chunkDocs.set(chunkPath(owner, id), pdf);
  });

  it("reads the chunks once, then serves the device copy with no reads", async () => {
    const first = await loadSubmissionFile("a", owner, file);
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(pdf);
    expect(first.type).toBe("application/pdf");
    expect(getDoc).toHaveBeenCalledTimes(1);

    const again = await loadSubmissionFile("a", owner, file);
    expect(new Uint8Array(await again.arrayBuffer())).toEqual(pdf);
    expect(getDoc).toHaveBeenCalledTimes(1);
  });

  it("keeps no copy of files whose removal date has passed (PR E1)", async () => {
    const gone = {
      ...owner,
      uploadId: "up-gone",
      filesDeleteAt: { toMillis: () => Date.now() - 1000 },
    };
    const [id] = fileChunkIds(file.index, file.size);
    chunkDocs.set(chunkPath(gone, id), pdf);
    getDoc.mockClear();
    await loadSubmissionFile("a", gone, file);
    await loadSubmissionFile("a", gone, file);
    expect(getDoc).toHaveBeenCalledTimes(2);
  });

  it("classes a removed file as skip, so Download all moves on", async () => {
    chunkDocs.clear();
    const failure = await loadSubmissionFile("a", owner, file).catch(
      (e: unknown) => e,
    );
    expect(failure).toBeInstanceOf(SubmissionFileMissingError);
    expect(classifySubmissionFileFailure(failure)).toBe("skip");
    expect(classifySubmissionFileFailure(new Error("timeout"))).toBe("retry");
  });
});

describe("submissionFileLedger", () => {
  it("keeps Download all's ledger in memory, per account, and checks copies in the encrypted cache", async () => {
    const ledger = submissionFileLedger("up1");
    await ledger.markClicked("a", "submissions/up1");
    await ledger.markDownloaded("a", "submissions/up1", ["0"]);
    expect(await ledger.readLedger("a", "submissions/up1")).toMatchObject({
      downloaded: { "0": true },
    });
    expect(
      (await ledger.readLedger("b", "submissions/up1")).downloaded,
    ).toEqual({});

    const files = [{ id: "0", fileName: "a.pdf", size: 3 }];
    expect(await ledger.hasStoredFiles("a", "submissions/up1", files)).toBe(
      false,
    );
    await cache.putCachedFile(
      "a",
      { uploadId: "up1", index: 0, size: 3 },
      bytesOf(1, 2, 3),
    );
    expect(await ledger.hasStoredFiles("a", "submissions/up1", files)).toBe(
      true,
    );
  });
});

describe("Download all for submissions", () => {
  it("keeps the RTDB limit and noteFileStore as the defaults for lesson notes and plans", () => {
    expect(flat(hookRaw)).toContain(
      flat("const gate = input.gate ?? rtdbGateRefusal;"),
    );
    expect(flat(hookRaw)).toContain(
      flat("const store = input.store ?? NOTE_FILE_LEDGER;"),
    );
  });

  it("passes its own gate and encrypted store, so minors' files never reach noteFileStore", () => {
    expect(flat(downloadAllRaw)).toContain(flat("gate: noDownloadGate, store"));
    expect(flat(downloadAllRaw)).toContain(
      flat(
        "const store = useMemo(() => submissionFileLedger(uploadId), [uploadId]);",
      ),
    );
    for (const raw of [downloadAllRaw, ledgerRaw, cacheRaw, downloadRaw])
      expect(raw).not.toContain('noteFileStore"');
  });

  it("drops expired copies at every sign-in, loaded on demand", () => {
    expect(flat(authRaw)).toContain(
      flat(
        "void import('./submissionUpload/submissionFileCache').then((m) => m.dropExpiredCopies());",
      ),
    );
  });

  it("follows the lesson notes' switch for phones and tablets", () => {
    expect(flat(downloadAllRaw)).toContain(
      flat('import.meta.env.VITE_SEQUENTIAL_DOWNLOADS === "true"'),
    );
    expect(flat(downloadAllRaw)).toContain(
      flat("if (touchDevice && !SEQUENTIAL_DOWNLOADS_ON) return null;"),
    );
  });
});
