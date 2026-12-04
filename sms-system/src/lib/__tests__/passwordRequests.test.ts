import { describe, expect, it } from "vitest";
import {
  NOTE_MAX,
  REQUEST_LIFE_MS,
  buildPublicRequest,
  cleanNote,
  describeActionCodeError,
  isExpired,
  isPlausibleEmail,
  normaliseEmail,
  parseContinueUrl,
} from "../passwordRequests";
import { isForgotPasswordOpen } from "../forgotPasswordSwitch";
import rulesRaw from "../../../firestore.rules?raw";

const ORIGIN = "https://app.example.com";

describe("forgot-password request helpers", () => {
  it("normalises an address into the document id", () => {
    expect(normaliseEmail("  Ann.Lee@School.EDU \u0000")).toBe(
      "ann.lee@school.edu",
    );
    expect(normaliseEmail("émile@x.com")).toBe("émile@x.com");
  });

  it("accepts only addresses the rules accept", () => {
    for (const ok of ["a@b.co", "ann+1@school.edu.jm"])
      expect(isPlausibleEmail(ok), ok).toBe(true);
    for (const bad of [
      "",
      "a@b",
      "a b@c.de",
      "a/b@c.de",
      "@b.co",
      "a@b.c" + "o".repeat(250),
      "__a@b.co__",
    ]) {
      expect(isPlausibleEmail(bad), bad).toBe(false);
    }
  });

  it("cleans the note: control characters out, line breaks kept, capped", () => {
    expect(cleanNote(" Class 4B\r\nPhone 555\u0007 ")).toBe(
      "Class 4B\nPhone 555",
    );
    expect(cleanNote("x".repeat(NOTE_MAX + 50))).toHaveLength(NOTE_MAX);
  });

  it("builds exactly the keys the rules allow", () => {
    const request = buildPublicRequest("inst1", "a@b.co", " hi ");
    expect(Object.keys(request).sort()).toEqual([
      "email",
      "institutionId",
      "note",
      "requestedAt",
      "status",
    ]);
    expect(request).toMatchObject({
      institutionId: "inst1",
      email: "a@b.co",
      note: "hi",
      status: "requested",
    });
    const rules = rulesRaw.replace(/\s+/g, " ");
    expect(rules).toContain(
      "d.keys().hasOnly(['institutionId', 'email', 'note', 'status', 'requestedAt'])",
    );
  });

  it("expires a request after 7 days", () => {
    expect(isExpired(0, REQUEST_LIFE_MS)).toBe(false);
    expect(isExpired(0, REQUEST_LIFE_MS + 1)).toBe(true);
  });

  it("takes an institution id from continueUrl only for /login/<id> on this site", () => {
    expect(parseContinueUrl(`${ORIGIN}/login/inst1`, ORIGIN)).toBe("inst1");
    for (const bad of [
      null,
      "",
      "not a url",
      "https://evil.example/login/inst1",
      `${ORIGIN}/dashboard`,
      `${ORIGIN}/login/inst1/student`,
      `${ORIGIN}/login/a%2Fb`,
      `${ORIGIN}/login/${"a".repeat(65)}`,
    ]) {
      expect(parseContinueUrl(bad, ORIGIN), String(bad)).toBeNull();
    }
  });

  it("explains Firebase's errors in plain words, never with the code", () => {
    expect(describeActionCodeError("auth/expired-action-code")).toMatch(
      /expired or has already been used/,
    );
    expect(describeActionCodeError("auth/invalid-action-code")).toBe(
      describeActionCodeError("auth/expired-action-code"),
    );
    expect(describeActionCodeError("auth/network-request-failed")).toMatch(
      /connection/,
    );
    expect(describeActionCodeError("something/else")).not.toMatch(/auth\//);
  });

  it("treats the switch as closed unless it is exactly true", () => {
    expect(isForgotPasswordOpen({ forgotPasswordOpen: true })).toBe(true);
    for (const entry of [undefined, null, {}, { forgotPasswordOpen: false }])
      expect(isForgotPasswordOpen(entry)).toBe(false);
  });
});
