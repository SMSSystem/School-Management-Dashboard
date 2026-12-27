import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  networkThenAnyStored,
  networkThenStored,
} from "../serviceWorker/networkThenStored";

// How the service worker answers a page load (src/sw.ts): the network first, so a tab opened before a deploy gets the
// current page, and the stored copy offline or after the timeout (docs/ISSUES_AND_GAPS.md item 102).

const TIMEOUT = 4000;
const page = (body: string, status = 200) => new Response(body, { status });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("networkThenStored", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("answers with the network's page when it arrives in time, without reading the stored copy", async () => {
    const stored = vi.fn(async () => page("old"));
    const answer = await networkThenStored({
      network: Promise.resolve(page("new")),
      stored,
      timeoutMs: TIMEOUT,
    });
    expect(await answer.text()).toBe("new");
    expect(stored).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("answers with the stored copy when there is no connection", async () => {
    const answer = await networkThenStored({
      network: Promise.reject(new TypeError("Failed to fetch")),
      stored: async () => page("old"),
      timeoutMs: TIMEOUT,
    });
    expect(await answer.text()).toBe("old");
  });

  it("answers with the stored copy when the network has not answered in time", async () => {
    const network = deferred<Response>();
    const answer = networkThenStored({
      network: network.promise,
      stored: async () => page("old"),
      timeoutMs: TIMEOUT,
    });
    await vi.advanceTimersByTimeAsync(TIMEOUT);
    expect(await (await answer).text()).toBe("old");
    network.reject(new TypeError("Failed to fetch")); // a late failure is not unhandled
  });

  it("answers with the stored copy when the network answers with an error", async () => {
    const answer = await networkThenStored({
      network: Promise.resolve(page("server error", 500)),
      stored: async () => page("old"),
      timeoutMs: TIMEOUT,
    });
    expect(await answer.text()).toBe("old");
  });

  it("with nothing stored, keeps waiting for the network", async () => {
    const network = deferred<Response>();
    const answer = networkThenStored({
      network: network.promise,
      stored: async () => undefined,
      timeoutMs: TIMEOUT,
    });
    await vi.advanceTimersByTimeAsync(TIMEOUT);
    network.resolve(page("new"));
    expect(await (await answer).text()).toBe("new");
  });
});

// A built file this worker doesn't keep: a tab that got a newer page from the network runs that version's code, and the
// newer worker stores its files as soon as it installs, so they open offline too.
describe("networkThenAnyStored", () => {
  it("answers with the network, even a 404, without reading the store", async () => {
    const stored = vi.fn(async () => page("stored"));
    const answer = await networkThenAnyStored(
      Promise.resolve(page("gone", 404)),
      stored,
    );
    expect(answer.status).toBe(404);
    expect(stored).not.toHaveBeenCalled();
  });

  it("answers with a stored copy when there is no connection", async () => {
    const answer = await networkThenAnyStored(
      Promise.reject(new TypeError("Failed to fetch")),
      async () => page("stored"),
    );
    expect(await answer.text()).toBe("stored");
  });

  it("fails as the network did when nothing is stored", async () => {
    const offline = new TypeError("Failed to fetch");
    await expect(
      networkThenAnyStored(Promise.reject(offline), async () => undefined),
    ).rejects.toBe(offline);
  });
});
