import { describe, expect, it } from "vitest";
import rules from "../../../firestore.rules?raw";
import indexes from "../../../firestore.indexes.json";
import {
  ACADEMIC_EVENT_TYPES,
  AUDIT_EVENT_LABELS,
  SECURITY_EVENT_TYPES,
} from "../auditEvents";

// The event types live in two lists that nothing else connects: the AuditEventType
// union (src/types/audit.ts, mirrored by AUDIT_EVENT_LABELS, which tsc keeps
// complete) and the allow-lists in firestore.rules. A type added to one and not
// the other fails in production with permission-denied, so CI checks them here.

const start = rules.indexOf(
  "match /institutions/{institutionId}/audit_log/{eventId}",
);
const block = rules.slice(
  start,
  rules.indexOf("allow update, delete: if false;", start),
);

// Every `eventType in [ ... ]` list in the audit_log block, in order.
const lists = [...block.matchAll(/eventType in \[([^\]]*)\]/g)].map((m) =>
  [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]),
);

const EXAM_TYPES = [
  "exam_edit",
  "exam_publish",
  "exam_grade",
  "exam_release",
  "exam_finalize",
  "exam_paper_download",
];
const TEACHER_TYPES = [
  "attendance_edit",
  "results_edit",
  "comment_edit",
  "lesson_note_edit",
  "lesson_plan_edit",
  "lesson_plan_review",
  "rubric_file_edit",
  // Group Work (GROUP_WORK_SPEC.md GW24): teachers who manage a set record their changes.
  "group_set_edit",
  // Session changes (SESSION_CHANGES_SPEC.md 5.5): teachers of the subject change its sessions.
  "session_change",
  ...EXAM_TYPES,
];
const allTypes = Object.keys(AUDIT_EVENT_LABELS);

describe("audit_log rules event types", () => {
  it("has an admin list and a teacher list", () => {
    expect(lists).toHaveLength(2);
  });

  it("lets admins write exactly the types the app defines", () => {
    expect([...lists[0]].sort()).toEqual([...allTypes].sort());
  });

  it("lets teachers write only the teacher events (the record edits and the six exam events)", () => {
    expect([...lists[1]].sort()).toEqual([...TEACHER_TYPES].sort());
  });

  it("treats the six exam events as academic and gives each a label", () => {
    for (const t of EXAM_TYPES) {
      expect(ACADEMIC_EVENT_TYPES, t).toContain(t);
      expect(SECURITY_EVENT_TYPES, t).not.toContain(t);
      expect(
        AUDIT_EVENT_LABELS[t as keyof typeof AUDIT_EVENT_LABELS],
        t,
      ).toBeTruthy();
    }
  });

  it("keeps a time block's date edit to admins, in the academic category (SESSION_CHANGES_SPEC.md 5.5)", () => {
    expect(lists[0]).toContain("time_block_dates_edit");
    expect(lists[1]).not.toContain("time_block_dates_edit");
    expect(ACADEMIC_EVENT_TYPES).toContain("time_block_dates_edit");
  });

  it("lets admins and teachers record a session change, in the academic category (SESSION_CHANGES_SPEC.md 5.5)", () => {
    expect(lists[0]).toContain("session_change");
    expect(lists[1]).toContain("session_change");
    expect(ACADEMIC_EVENT_TYPES).toContain("session_change");
    expect(AUDIT_EVENT_LABELS.session_change).toBe("Session changed");
  });

  it("keeps the teacher events out of the security category", () => {
    for (const t of TEACHER_TYPES)
      expect(SECURITY_EVENT_TYPES).not.toContain(t);
    for (const t of TEACHER_TYPES) expect(ACADEMIC_EVENT_TYPES).toContain(t);
  });

  it("scopes a teacher to their own entries on read", () => {
    const read = block.slice(
      block.indexOf("allow read"),
      block.indexOf("allow create"),
    );
    expect(read).toContain("isTeacher()");
    expect(read).toContain("resource.data.performedBy == request.auth.uid");
  });

  it("applies the shared checks to every role (outside the role alternatives)", () => {
    expect(block).toMatch(
      /allow create: if validAuditEntry\(institutionId\)\s*&&/,
    );
    const fn = rules.slice(rules.indexOf("function validAuditEntry"), start);
    expect(fn).toContain("recordedAt == request.time");
    expect(fn).toContain("performedBy == request.auth.uid");
    expect(fn).toContain("detail.size() <= 300");
  });
});

type IndexDef = {
  collectionGroup: string;
  queryScope: string;
  fields: { fieldPath: string; order?: string }[];
};

describe("audit_log indexes", () => {
  const auditIndexes = (indexes.indexes as IndexDef[]).filter(
    (i) => i.collectionGroup === "audit_log",
  );
  const has = (scope: string, first: string) =>
    auditIndexes.some(
      (i) =>
        i.queryScope === scope &&
        i.fields[0].fieldPath === first &&
        i.fields[1]?.fieldPath === "timestamp",
    );

  it('serves "actions I performed" for a staff member (collection) and a super_admin (collection group)', () => {
    expect(has("COLLECTION", "performedBy")).toBe(true);
    expect(has("COLLECTION_GROUP", "performedBy")).toBe(true);
  });

  it("serves the category filter within one institution and across all of them", () => {
    expect(has("COLLECTION", "eventType")).toBe(true);
    expect(has("COLLECTION_GROUP", "eventType")).toBe(true);
  });
});
