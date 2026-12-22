import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DIRECTORY_LOGO_PX,
  DIRECTORY_LOGO_QUALITY,
  directoryLogo,
  fitWithin,
  keepFreshPlan,
  logoFingerprint,
} from "../directoryLogo";

// The login page's copy of a school's logo (docs/login/LOGIN_ARCHITECTURE.md §6): at most 128 px, WebP (PNG where
// the browser cannot make WebP), with the fingerprint of the full logo. directoryLogosLogic.test.ts checks that the
// backfill script follows the same rules.

const FULL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

afterEach(() => vi.unstubAllGlobals());

/** A browser stand-in: an image of the given size, and a canvas that records what it was asked for. */
function stubBrowser(width: number, height: number, encoded: string) {
  const canvas = {
    width: 0,
    height: 0,
    toDataURL: vi.fn(() => encoded),
    getContext: () => ({ drawImage: vi.fn() }),
  };
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = width;
      naturalHeight = height;
      onload: () => void = () => {};
      onerror: () => void = () => {};
      set src(_url: string) {
        queueMicrotask(() => this.onload());
      }
    },
  );
  vi.stubGlobal("document", { createElement: () => canvas });
  return canvas;
}

describe("fitWithin", () => {
  it("scales the longer side to the limit and never enlarges", () => {
    expect(fitWithin(1800, 900, 128)).toEqual({ width: 128, height: 64 });
    expect(fitWithin(300, 600, 128)).toEqual({ width: 64, height: 128 });
    expect(fitWithin(100, 50, 128)).toEqual({ width: 100, height: 50 });
    expect(fitWithin(5000, 10, 128)).toEqual({ width: 128, height: 1 });
  });
});

describe("logoFingerprint", () => {
  it("is 16 hex digits, and null for no logo", async () => {
    expect(await logoFingerprint(FULL)).toMatch(/^[0-9a-f]{16}$/);
    expect(await logoFingerprint(null)).toBeNull();
    expect(await logoFingerprint("")).toBeNull();
  });

  it("changes when the logo changes", async () => {
    expect(await logoFingerprint(`${FULL}A`)).not.toBe(
      await logoFingerprint(FULL),
    );
  });
});

describe("copy settings", () => {
  it("128 px at quality 0.85", () => {
    expect(DIRECTORY_LOGO_PX).toBe(128);
    expect(DIRECTORY_LOGO_QUALITY).toBe(0.85);
  });
});

describe("keepFreshPlan", () => {
  const plan = (
    entry: { name?: string; logoSource?: string | null },
    logoSourceNow: string | null,
    calendarStale = false,
  ) => keepFreshPlan({ entry, name: "School", logoSourceNow, calendarStale });

  it("rewrites the logo of an entry from before the copies (no fingerprint) when the school has a logo", () => {
    expect(plan({ name: "School" }, "0123456789abcdef")).toEqual({
      write: true,
      logo: true,
    });
  });

  it("writes nothing when the fingerprints, name and calendar all match, or neither side has a logo", () => {
    expect(
      plan(
        { name: "School", logoSource: "0123456789abcdef" },
        "0123456789abcdef",
      ),
    ).toEqual({ write: false, logo: false });
    expect(plan({ name: "School" }, null)).toEqual({
      write: false,
      logo: false,
    });
    expect(plan({ name: "School", logoSource: null }, null)).toEqual({
      write: false,
      logo: false,
    });
  });

  it("rewrites the logo when it was removed or replaced", () => {
    expect(
      plan({ name: "School", logoSource: "0123456789abcdef" }, null),
    ).toEqual({ write: true, logo: true });
    expect(
      plan(
        { name: "School", logoSource: "0123456789abcdef" },
        "fedcba9876543210",
      ),
    ).toEqual({ write: true, logo: true });
  });

  it("writes without a new logo copy when only the name or the calendar is out of date", () => {
    expect(plan({ name: "Old", logoSource: null }, null)).toEqual({
      write: true,
      logo: false,
    });
    expect(plan({ name: "School", logoSource: null }, null, true)).toEqual({
      write: true,
      logo: false,
    });
  });
});

describe("directoryLogo", () => {
  it("gives nulls for no logo", async () => {
    expect(await directoryLogo(undefined)).toEqual({
      logoUrl: null,
      logoSource: null,
    });
  });

  it("draws the logo at most 128 px and asks for WebP", async () => {
    const big = `data:image/png;base64,${"A".repeat(40_000)}`;
    const canvas = stubBrowser(1800, 900, "data:image/webp;base64,SMALL");
    expect(await directoryLogo(big)).toEqual({
      logoUrl: "data:image/webp;base64,SMALL",
      logoSource: await logoFingerprint(big),
    });
    expect([canvas.width, canvas.height]).toEqual([128, 64]);
    expect(canvas.toDataURL).toHaveBeenCalledWith(
      "image/webp",
      DIRECTORY_LOGO_QUALITY,
    );
  });

  it("keeps the PNG a browser without WebP gives back", async () => {
    stubBrowser(1800, 900, "data:image/png;base64,PNG");
    expect(
      (await directoryLogo(`data:image/png;base64,${"A".repeat(40_000)}`))
        .logoUrl,
    ).toBe("data:image/png;base64,PNG");
  });

  it("keeps the original when it is smaller than the copy", async () => {
    stubBrowser(1, 1, `data:image/webp;base64,${"B".repeat(500)}`);
    expect((await directoryLogo(FULL)).logoUrl).toBe(FULL);
  });

  it("keeps the original when it cannot be redrawn", async () => {
    // No Image in the test environment: drawing fails, as it would for a broken file.
    expect(await directoryLogo(FULL)).toEqual({
      logoUrl: FULL,
      logoSource: await logoFingerprint(FULL),
    });
  });

  it("keeps a link from another site, whose canvas the browser refuses to read, instead of waiting forever", async () => {
    const link = "https://example.com/logo.png";
    const canvas = stubBrowser(1800, 900, "unused");
    canvas.toDataURL.mockImplementation(() => {
      throw new Error("SecurityError: the canvas has been tainted");
    });
    expect((await directoryLogo(link)).logoUrl).toBe(link);
  });
});
