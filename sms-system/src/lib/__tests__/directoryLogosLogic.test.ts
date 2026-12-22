import { describe, expect, it } from "vitest";
import {
  DIRECTORY_LOGO_PX,
  DIRECTORY_LOGO_QUALITY,
  logoFingerprint,
} from "../directoryLogo";
import * as script from "../../../scripts/directoryLogosLogic.mjs";

// scripts/backfill-directory-logos.mjs: its pure decisions, and the copy rules it repeats from the app
// (src/lib/directoryLogo.ts, docs/login/LOGIN_ARCHITECTURE.md §6). An entry the script writes must look
// fresh to the app, so the fingerprints and the copy settings have to agree.

const FULL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("the app and the script agree", () => {
  it("give the same fingerprint, and null for no logo", async () => {
    for (const logo of [
      FULL,
      "https://example.com/logo.png",
      "data:image/webp;base64,AAAA",
    ]) {
      expect(script.logoFingerprint(logo)).toBe(await logoFingerprint(logo));
    }
    expect(script.logoFingerprint(undefined)).toBeNull();
    expect(script.logoFingerprint("")).toBeNull();
  });

  it("use the same copy size and quality", () => {
    expect(script.DIRECTORY_LOGO_PX).toBe(DIRECTORY_LOGO_PX);
    expect(script.DIRECTORY_LOGO_QUALITY).toBe(DIRECTORY_LOGO_QUALITY);
  });
});

describe("planDirectoryLogos", () => {
  const fp = script.logoFingerprint;

  it("updates entries whose fingerprint does not match, and counts the rest", () => {
    const plan = script.planDirectoryLogos({
      institutions: [
        { id: "a", name: "A", logoUrl: FULL },
        { id: "b", name: "B", logoUrl: FULL },
        { id: "c", name: "C" },
        { id: "d", name: "D" },
      ],
      entries: new Map([
        ["a", { name: "A" }],
        ["b", { name: "B", logoSource: fp(FULL) }],
        ["c", { name: "C", logoSource: null }],
        ["d", { name: "D", logoSource: "0123456789abcdef" }],
      ]),
    });
    expect(plan.update).toEqual([
      { id: "a", name: "A", logoUrl: FULL },
      { id: "d", name: "D", logoUrl: null },
    ]);
    expect(plan.unchanged).toBe(2);
    expect(plan.create).toEqual([]);
  });

  it("creates an entry for a school without one, skips one without a name, and leaves out the system documents", () => {
    const plan = script.planDirectoryLogos({
      institutions: [
        { id: "new", name: "  New School ", logoUrl: FULL },
        { id: "bare" },
        { id: "_placeholder", name: "x" },
        { id: "_platform", name: "x" },
        { id: "master", name: "x" },
      ],
      entries: new Map(),
    });
    expect(plan.create).toEqual([
      { id: "new", name: "New School", logoUrl: FULL },
    ]);
    expect(plan.skipped).toEqual([
      { id: "bare", reason: "the institution has no name" },
    ]);
    expect(plan.update).toEqual([]);
  });
});

describe("helpers and flags", () => {
  it("reads a base64 data URL and refuses anything else", () => {
    const parsed = script.parseDataUrl(FULL);
    expect(parsed?.mime).toBe("image/png");
    expect(script.toDataUrl("image/png", parsed!.bytes)).toBe(FULL);
    expect(script.parseDataUrl("https://example.com/logo.png")).toBeNull();
    expect(script.parseDataUrl("data:image/svg+xml,<svg/>")).toBeNull();
    expect(script.parseDataUrl(null)).toBeNull();
  });

  it("keeps the smaller of the copy and the original", () => {
    expect(script.chooseCopy("long-original", "short")).toBe("short");
    expect(script.chooseCopy("short", "a-longer-copy")).toBe("short");
    expect(script.chooseCopy("original", null)).toBe("original");
  });

  it("is a dry run unless --apply, and needs the key and project", () => {
    expect(script.parseBackfillArgs(["--key=k.json", "--project=p"])).toEqual({
      opts: {
        keyPath: "k.json",
        project: "p",
        apply: false,
        institutionId: null,
        maxReads: script.DEFAULT_MAX_READS,
      },
    });
    const applied = script.parseBackfillArgs([
      "--key=k",
      "--project=p",
      "--apply",
      "--institution-id=abc",
      "--max-reads=5",
    ]);
    expect(applied).toMatchObject({
      opts: { apply: true, institutionId: "abc", maxReads: 5 },
    });
    expect(script.parseBackfillArgs(["--project=p"])).toEqual({
      error: "Both --key and --project are required.",
    });
    expect(
      script.parseBackfillArgs([
        "--key=k",
        "--project=p",
        "--institution-id=a/b",
      ]),
    ).toHaveProperty("error");
    expect(
      script.parseBackfillArgs(["--key=k", "--project=p", "--max-reads=0"]),
    ).toHaveProperty("error");
    expect(script.parseBackfillArgs(["--live"])).toEqual({
      error: "Unrecognized argument: --live",
    });
    expect(script.parseBackfillArgs(["--help"])).toEqual({ help: true });
  });

  it("refuses to read more institutions than --max-reads", () => {
    expect(script.readGuard(10, 10)).toBeNull();
    expect(script.readGuard(11, 10)).toMatch(/above --max-reads=10/);
  });
});
