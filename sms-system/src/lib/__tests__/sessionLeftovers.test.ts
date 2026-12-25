import { beforeEach, describe, expect, it, vi } from "vitest";

// SC-D2 (SESSION_CHANGES_SPEC.md section 7), with Firestore faked: which registers the block's Session changes list
// reads for its "Saved after this session was changed" note (one query per subject and class, in chunks of 30), and
// what deleting a leftover writes (the change, only the subject end that names it, one audit entry, in one batch).

type Where = [string, string, unknown];

const calls = vi.hoisted(() => ({
  queries: [] as { field: string; op: string; value: unknown }[][],
  saved: [] as { subjectId: string; classId: string; sessionDate: string }[],
  deleted: [] as string[],
  set: [] as Record<string, unknown>[],
  commits: 0,
  invalidated: [] as string[],
}));

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  query: (_col: unknown, ...wheres: Where[]) => wheres,
  where: (field: string, op: string, value: unknown): Where => [
    field,
    op,
    value,
  ],
  getDocs: async (wheres: Where[]) => {
    calls.queries.push(
      wheres.map(([field, op, value]) => ({ field, op, value })),
    );
    const eq = (f: string) => wheres.find(([field]) => field === f)?.[2];
    const dates = wheres.find(
      ([field]) => field === "sessionDate",
    )?.[2] as string[];
    return {
      docs: calls.saved
        .filter(
          (r) =>
            r.subjectId === eq("subjectId") &&
            r.classId === eq("classId") &&
            dates.includes(r.sessionDate),
        )
        .map((r) => ({ data: () => r })),
    };
  },
  doc: () => ({ path: "audit" }),
  collection: () => ({}),
  writeBatch: () => ({
    delete: (ref: { path: string }) => calls.deleted.push(ref.path),
    set: (_ref: unknown, data: Record<string, unknown>) => calls.set.push(data),
    commit: async () => {
      calls.commits += 1;
    },
  }),
  serverTimestamp: () => "now",
}));
vi.mock("@/lib/paths", () => ({
  institutionCollection: () => ({}),
  institutionDoc: (_iid: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  }),
}));
vi.mock("@/lib/sessionChangesQuery", () => ({
  invalidateSessionChanges: async (iid: string) => {
    calls.invalidated.push(iid);
  },
}));

import { deleteLeftover, savedAfterChange } from "../sessionLeftovers";
import type { SessionChange, SubjectEnd } from "../sessions";

const change = (
  id: string,
  over: Partial<SessionChange> = {},
): SessionChange => ({
  id,
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "cancelled",
  originalDate: "2026-12-01",
  newDate: null,
  reason: "Trip",
  ...over,
});

beforeEach(() => {
  calls.queries = [];
  calls.saved = [];
  calls.deleted = [];
  calls.set = [];
  calls.commits = 0;
  calls.invalidated = [];
});

describe("savedAfterChange", () => {
  it("runs one query per subject and class and maps saved dates back to their changes", async () => {
    calls.saved = [
      { subjectId: "s1", classId: "c1", sessionDate: "2026-12-01" },
      { subjectId: "s2", classId: "c1", sessionDate: "2026-12-03" },
    ];
    const ids = await savedAfterChange("i1", [
      change("a"),
      change("b", { originalDate: "2026-12-08", kind: "postponed" }),
      change("c", { subjectId: "s2", originalDate: "2026-12-03" }),
      change("added", {
        kind: "added",
        originalDate: undefined,
        newDate: "2026-12-01",
      }),
    ]);
    expect(ids.sort()).toEqual(["a", "c"]);
    expect(calls.queries).toHaveLength(2);
    expect(calls.queries[0]).toEqual([
      { field: "subjectId", op: "==", value: "s1" },
      { field: "classId", op: "==", value: "c1" },
      { field: "sessionDate", op: "in", value: ["2026-12-01", "2026-12-08"] },
    ]);
  });

  it("splits more than 30 dates into chunks, and reads nothing for added sessions only", async () => {
    const many = Array.from({ length: 31 }, (_, i) =>
      change(`x${i}`, {
        originalDate: `2026-10-${String(i + 1).padStart(2, "0")}`,
      }),
    );
    await savedAfterChange("i1", many);
    expect(calls.queries.map((q) => (q[2].value as string[]).length)).toEqual([
      30, 1,
    ]);
    calls.queries = [];
    await savedAfterChange("i1", [
      change("a", {
        kind: "added",
        originalDate: undefined,
        newDate: "2026-12-01",
      }),
    ]);
    expect(calls.queries).toEqual([]);
  });
});

describe("deleteLeftover", () => {
  const ends: SubjectEnd[] = [
    {
      id: "se_s1_c1_t1",
      subjectId: "s1",
      classId: "c1",
      termId: "t1",
      endDate: "2027-01-12",
      changeId: "a",
    },
    {
      id: "se_s2_c1_t1",
      subjectId: "s2",
      classId: "c1",
      termId: "t1",
      endDate: "2027-01-20",
      changeId: "other",
    },
  ] as SubjectEnd[];

  it("deletes the change and only the subject end that names it, with one audit entry, in one batch", async () => {
    await deleteLeftover({
      institutionId: "i1",
      change: change("a"),
      ends,
      subjectName: "Maths",
      className: "1A",
      why: "Its class was taken off the subject.",
      uid: "admin1",
      name: "Ms Admin",
    });
    expect(calls.deleted).toEqual([
      "sessionChanges/a",
      "sessionChanges/se_s1_c1_t1",
    ]);
    expect(calls.set).toHaveLength(1);
    expect(calls.set[0]).toMatchObject({
      eventType: "session_change",
      detail:
        "Maths: 1 Dec 2026 cancelled. Deleted: its class was taken off the subject.",
      targetUid: "c1",
      targetName: "1A",
      performedBy: "admin1",
      performedByName: "Ms Admin",
    });
    expect(calls.commits).toBe(1);
    expect(calls.invalidated).toEqual(["i1"]);
  });
});
