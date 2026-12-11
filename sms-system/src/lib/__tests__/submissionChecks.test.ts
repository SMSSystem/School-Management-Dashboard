import { describe, expect, it } from "vitest";
import {
  fitFileName,
  hasAttemptsLeft,
  SUBMIT_CLOCK_MARGIN_MS,
  SUBMIT_REFUSED_MESSAGE,
  submitErrorMessage,
  submittedAtMs,
} from "../submissionChecks";

// SUBMISSION_FILES_SPEC.md PR A: the submission time by the server's clock (S30), the attempt cap and the name limit.

const TWO_MINUTES = 120_000;

describe("submittedAtMs", () => {
  it("corrects the device clock by the server offset and stays just before the server time", () => {
    const serverNow = 1_000_000_000;
    // A device 10 minutes slow: offset = serverNow − clientNow = +10 min.
    const clientNow = serverNow - 600_000;
    const t = submittedAtMs(clientNow, 600_000);
    expect(t).toBe(serverNow - SUBMIT_CLOCK_MARGIN_MS);
    expect(t).toBeLessThanOrEqual(serverNow);
    expect(t).toBeGreaterThanOrEqual(serverNow - TWO_MINUTES);
  });

  it("trusts the device clock when the offset is unknown", () => {
    expect(submittedAtMs(5_000_000, null)).toBe(
      5_000_000 - SUBMIT_CLOCK_MARGIN_MS,
    );
  });
});

describe("hasAttemptsLeft", () => {
  it("allows up to 20 attempts", () => {
    expect(hasAttemptsLeft(undefined)).toBe(true);
    expect(hasAttemptsLeft(0)).toBe(true);
    expect(hasAttemptsLeft(19)).toBe(true);
    expect(hasAttemptsLeft(20)).toBe(false);
  });
});

describe("fitFileName", () => {
  it("leaves a short name alone", () => {
    expect(fitFileName("essay.pdf")).toBe("essay.pdf");
  });

  it("cuts a long name to 200 characters and keeps its extension", () => {
    const out = fitFileName(`${"a".repeat(250)}.docx`);
    expect(Array.from(out)).toHaveLength(200);
    expect(out.endsWith(".docx")).toBe(true);
  });

  it("cuts a long name with no extension", () => {
    expect(fitFileName("b".repeat(250))).toHaveLength(200);
  });

  it("counts characters, not UTF-16 units, so an emoji is never split", () => {
    const out = fitFileName(`${"😀".repeat(210)}.pdf`);
    expect(Array.from(out)).toHaveLength(200);
    expect(out.endsWith(".pdf")).toBe(true);
  });
});

describe("submitErrorMessage", () => {
  it("points to the device clock when the server refuses the write", () => {
    expect(submitErrorMessage({ code: "permission-denied" })).toBe(
      SUBMIT_REFUSED_MESSAGE,
    );
    expect(submitErrorMessage(new Error("network"))).toBe(
      "Could not submit this file. Please try again.",
    );
  });
});
