import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import { MAX_AUDIT_DETAIL } from "../auditEntry";
import { sessionChangeAuditDetail } from "../sessionChangeAudit";
import type { ChangeFields, SessionChange } from "../sessions";

// The Audit Log detail of a session change (SESSION_CHANGES_SPEC.md 5.5, PR SC-C2): plain words, the reason last, and
// inside the rules' 300-character cap.

const base = {
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  reason: "Teacher away",
};
const fields = (over: Partial<ChangeFields>): ChangeFields => ({
  ...base,
  kind: "postponed",
  originalDate: "2026-12-01",
  newDate: "2027-01-12",
  ...over,
});

describe("sessionChangeAuditDetail", () => {
  it.each([
    [
      fields({}),
      "Maths: 1 Dec 2026 postponed to 12 Jan 2027. Reason: Teacher away",
    ],
    [
      fields({ newDate: null }),
      "Maths: 1 Dec 2026 postponed, new date TBD. Reason: Teacher away",
    ],
    [
      fields({ kind: "cancelled", newDate: null }),
      "Maths: 1 Dec 2026 cancelled. Reason: Teacher away",
    ],
    [
      fields({ kind: "added", originalDate: undefined, newDate: "2026-12-05" }),
      "Maths: Added on 5 Dec 2026. Reason: Teacher away",
    ],
  ])("describes %j", (after, expected) => {
    expect(sessionChangeAuditDetail("Maths", { after })).toBe(expected);
  });

  it("says an undo with no reason", () => {
    const before = {
      id: "sc_s1_c1_2026-12-01",
      ...fields({}),
    } as SessionChange;
    expect(sessionChangeAuditDetail("Maths", { before, after: null })).toBe(
      "Maths: 1 Dec 2026 postponed to 12 Jan 2027 undone.",
    );
  });

  it("cuts a long reason, never the head", () => {
    const detail = sessionChangeAuditDetail("x".repeat(80), {
      after: fields({ reason: "r".repeat(200) }),
    });
    expect(detail.length).toBe(MAX_AUDIT_DETAIL);
    expect(detail.startsWith(`${"x".repeat(80)}: 1 Dec 2026 postponed`)).toBe(
      true,
    );
    expect(detail.endsWith("…")).toBe(true);
  });
});
