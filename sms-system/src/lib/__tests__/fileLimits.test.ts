import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatLimit,
  INLINE_FILE_BYTES,
  LARGE_FILE_BYTES,
  limitMb,
  RECORD_FILES_MAX,
  RECORD_TOTAL_BYTES,
  SUBMISSION_MAX_ATTEMPTS,
  SUBMISSION_NAME_MAX,
} from "../fileLimits";

// The app's file limits in one module (SUBMISSION_FILES_SPEC.md section 13, PR A). The numbers the rules enforce
// too are checked against firestore.rules and database.rules.json, so the page and the server can't drift apart.

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);
const rtdbRules = readFileSync(
  new URL("../../../database.rules.json", import.meta.url),
  "utf8",
);

describe("formatBytes", () => {
  it("shows bytes, kilobytes and megabytes at their boundaries", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1024 * 1024 - 1)).toBe("1024 KB");
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(4.8 * 1024 * 1024)).toBe("4.8 MB");
  });

  it("is empty for a size that is not a number", () => {
    expect(formatBytes(-1)).toBe("");
    expect(formatBytes(Number.NaN)).toBe("");
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("");
  });
});

describe("formatLimit", () => {
  it("names a limit in whole units, as the forms always have", () => {
    expect(formatLimit(INLINE_FILE_BYTES)).toBe("500KB");
    expect(formatLimit(LARGE_FILE_BYTES)).toBe("5MB");
    expect(formatLimit(RECORD_TOTAL_BYTES)).toBe("15MB");
    expect(limitMb(RECORD_TOTAL_BYTES)).toBe(15);
  });
});

describe("the limits match the rules", () => {
  it("a large file is the Realtime Database cap", () => {
    expect(LARGE_FILE_BYTES).toBe(5242880);
    expect(rtdbRules).toContain("5242880");
  });

  it("a submission file, its name and its attempts match firestore.rules", () => {
    // Since PR C2 every submission is chunked: "large" starts past the old inline limit, and each file name is
    // checked inside the joined list of names.
    expect(INLINE_FILE_BYTES).toBe(512000);
    expect(rules).toMatch(/d\.large == \(d\.totalBytes > 512000\)/);
    expect(rules).toContain(
      `matches('^[^/\\\\\\\\]{1,${SUBMISSION_NAME_MAX}}(/[^/\\\\\\\\]{1,${SUBMISSION_NAME_MAX}}){0,11}$')`,
    );
    expect(rules).toMatch(
      new RegExp(`currentAttemptNumber <= ${SUBMISSION_MAX_ATTEMPTS}`),
    );
  });

  it("a record holds at most 12 files", () => {
    expect(RECORD_FILES_MAX).toBe(12);
  });
});
