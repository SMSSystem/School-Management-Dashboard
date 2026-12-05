import { describe, expect, it } from "vitest";
import {
  BATCH_MAX,
  REQUEST_LIFE_MS as SCRIPT_LIFE_MS,
  expiryCutoff,
  inBatches,
  parseCleanupArgs,
} from "../../../scripts/cleanupPasswordRequestsLogic.mjs";
import { REQUEST_LIFE_MS } from "../passwordRequests";
import scriptRaw from "../../../scripts/cleanup-password-requests.mjs?raw";
import readme from "../../../scripts/README.md?raw";

// scripts/cleanup-password-requests.mjs: deletes forgot-password requests more than 7 days old, for schools whose
// administrators rarely open the Password requests page. Dry run by default; logs counts only, never an address.

const script = scriptRaw.split("\r\n").join("\n");

describe("the flags", () => {
  it("is a dry run for every institution by default", () => {
    expect(parseCleanupArgs([])).toEqual({
      opts: { keyPath: null, institution: null, live: false },
    });
    expect(
      parseCleanupArgs(["--key=k.json", "--institution=abc", "--live"]),
    ).toEqual({ opts: { keyPath: "k.json", institution: "abc", live: true } });
    expect(parseCleanupArgs(["--institution=a/b"]).error).toMatch(
      /single institution id/,
    );
  });
});

describe("expiry", () => {
  it("uses the app's 7 days", () => {
    expect(SCRIPT_LIFE_MS).toBe(REQUEST_LIFE_MS);
    expect(expiryCutoff(REQUEST_LIFE_MS + 5)).toBe(5);
    expect(script).toContain('.where("requestedAt", "<", cutoff)');
  });

  it("deletes in batches Firestore accepts", () => {
    expect(BATCH_MAX).toBe(500);
    expect(inBatches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(inBatches([])).toEqual([]);
  });
});

describe("the script", () => {
  it("deletes only with --live", () => {
    const del = script.indexOf("batch.delete(ref)");
    const guard = script.indexOf("if (!opts.live) continue;");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(del);
  });

  it("never prints or logs a request id, which is an email address", () => {
    expect(script).toContain(".select()");
    expect(script).toContain(
      "found.push({ institutionId, expired: snap.size });",
    );
    // The only id read is the institutions listing's.
    expect(script.match(/\.id\b/g)).toEqual([".id"]);
    expect(script).toContain("listDocuments()).map((d) => d.id)");
  });

  it("is listed in scripts/README.md", () => {
    expect(readme).toContain("`cleanup-password-requests.mjs`");
  });
});
