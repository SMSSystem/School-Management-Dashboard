import { describe, expect, it } from "vitest";
import {
  OTHER_REASON,
  REJECT_REASONS,
  REJECT_REASON_MAX,
  REQUEST_TABS,
  RESEND_COOLDOWN_MS,
  VERIFIED_METHODS,
  approveBlockReason,
  canResend,
  changeLinkContinueUrl,
  describeSendError,
  parseContinueUrl,
  rejectReasonText,
  requestTab,
  timeAgo,
} from "../passwordRequests";
import rulesRaw from "../../../firestore.rules?raw";

// The administrators' helpers for forgot-password requests (PR C1). The rules check the same limits, so the pins at
// the end keep the two in step.

const rules = rulesRaw.replace(/\s+/g, " ");

describe("password request approvals", () => {
  it("allows Resend link only more than 5 minutes after the last send", () => {
    expect(canResend(undefined, 0)).toBe(true);
    expect(canResend(0, RESEND_COOLDOWN_MS)).toBe(false);
    expect(canResend(0, RESEND_COOLDOWN_MS + 1)).toBe(true);
    expect(rules).toContain(
      "resource.data.linkSentAt + duration.value(5, 'm') < request.time",
    );
  });

  it("takes a listed reason, or the typed text for Other, trimmed and capped", () => {
    expect(rejectReasonText(REJECT_REASONS[0], "ignored")).toBe(
      REJECT_REASONS[0],
    );
    expect(rejectReasonText("made up", "")).toBeNull();
    expect(rejectReasonText(OTHER_REASON, "   ")).toBeNull();
    expect(rejectReasonText(OTHER_REASON, "  Parent  asked\n")).toBe(
      "Parent asked",
    );
    expect(rejectReasonText(OTHER_REASON, "x".repeat(200))).toHaveLength(
      REJECT_REASON_MAX,
    );
    for (const reason of REJECT_REASONS)
      expect(reason.length).toBeLessThanOrEqual(REJECT_REASON_MAX);
    expect(rules).toContain(
      "request.resource.data.rejectedReason.size() <= 120",
    );
  });

  it("offers the three methods the rules accept", () => {
    expect(VERIFIED_METHODS.map((m) => m.value)).toEqual([
      "phone",
      "in_person",
      "other",
    ]);
    expect(rules).toContain(
      "request.resource.data.verifiedMethod in ['phone', 'in_person', 'other']",
    );
  });

  it("blocks inactive accounts, and administrator accounts unless the super admin approves", () => {
    expect(approveBlockReason({ role: "student" }, "institution_admin")).toBe(
      null,
    );
    expect(
      approveBlockReason(
        { role: "student", status: "inactive" },
        "super_admin",
      ),
    ).toMatch(/inactive/);
    expect(
      approveBlockReason({ role: "institution_admin" }, "institution_admin"),
    ).toMatch(/platform owner/);
    expect(
      approveBlockReason({ role: "institution_admin" }, "super_admin"),
    ).toBe(null);
  });

  it("puts every status in exactly one tab", () => {
    const all = REQUEST_TABS.flatMap((t) => t.statuses);
    expect(new Set(all).size).toBe(all.length);
    expect(all.sort()).toEqual(
      ["approved", "changed", "notified", "rejected", "requested"].sort(),
    );
    expect(requestTab("requested")).toBe("waiting");
    expect(requestTab("approved")).toBe("sent");
    expect(requestTab("rejected")).toBe("done");
  });

  it("builds a continue URL the change-link page reads back", () => {
    const origin = "https://app.example.com";
    const url = changeLinkContinueUrl(`${origin}/`, "inst1");
    expect(url).toBe(`${origin}/login/inst1`);
    expect(parseContinueUrl(url, origin)).toBe("inst1");
  });

  it("explains send errors in plain words and names the daily limit", () => {
    expect(describeSendError("auth/quota-exceeded")).toMatch(/150/);
    expect(describeSendError("something/else")).not.toMatch(/auth\//);
  });

  it("says how long ago in plain words", () => {
    const m = 60_000;
    expect(timeAgo(0, 30_000)).toBe("just now");
    expect(timeAgo(0, m)).toBe("1 minute ago");
    expect(timeAgo(0, 5 * m)).toBe("5 minutes ago");
    expect(timeAgo(0, 3 * 60 * m)).toBe("3 hours ago");
    expect(timeAgo(0, 49 * 60 * m)).toBe("2 days ago");
    expect(timeAgo(10, 0)).toBe("just now");
  });
});
