// Session changes PR SC-B2 (SESSION_CHANGES_SPEC.md SC21, SC24, SC27): deleting a custom time block's term takes its
// year doc and every day off in one batch, and only when nothing points to the block.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Constraint = { field: string; value: unknown };
let deletes: string[] = [];
let commits = 0;
let counted: string[] = [];
/** Count per collection; absent, none. */
let counts: Record<string, number> = {};
/** The year's days off, by id. */
let dayIds: string[] = [];
/** The term's session-change docs, by id. */
let sessionIds: string[] = [];
const sessionLookups: string[] = [];

vi.mock("@/lib/firebase", () => ({ db: {} }));
const dropped: string[] = [];
vi.mock("@/lib/registrationDirectorySync", () => ({
  dropBlockFromDirectory: vi.fn(async (i: string, y: string) => {
    dropped.push(`${i}/${y}`);
  }),
}));
const invalidate = vi.fn();
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: (...a: unknown[]) => invalidate(...a) },
}));
vi.mock("@/lib/paths", () => ({
  institutionCollection: vi.fn((_i: string, name: string) => ({ name })),
  institutionDoc: vi.fn((_i: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  })),
}));
vi.mock("@/lib/sessionChangesData", () => ({
  sessionDocsWhere: vi.fn(async (_i: string, field: string, value: string) => {
    sessionLookups.push(`${field}=${value}`);
    return {
      changes: [],
      ends: [],
      refs: sessionIds.map((id) => ({ path: `sessionChanges/${id}` })),
    };
  }),
  // After the term's own batch: the deletes are recorded with the number of commits made so far.
  deleteSessionDocs: vi.fn(async (refs: { path: string }[]) => {
    for (const r of refs) deletes.push(`${r.path} after ${commits}`);
  }),
}));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  where: vi.fn((field: string, _op: string, value: unknown) => ({
    field,
    value,
  })),
  query: vi.fn((c: { name: string }, cons: Constraint) => ({
    coll: c.name,
    cons,
  })),
  getCountFromServer: vi.fn(async (q: { coll: string; cons: Constraint }) => {
    counted.push(`${q.coll}|${q.cons.field}=${String(q.cons.value)}`);
    return { data: () => ({ count: counts[q.coll] ?? 0 }) };
  }),
  getDocs: vi.fn(async (q: { coll: string; cons: Constraint }) => {
    expect(q).toEqual({
      coll: "nonSchoolDays",
      cons: { field: "academicYearId", value: "y1" },
    });
    return {
      docs: dayIds.map((id) => ({ ref: { path: `nonSchoolDays/${id}` } })),
    };
  }),
  writeBatch: vi.fn(() => ({
    delete: (ref: { path: string }) => deletes.push(ref.path),
    commit: async () => {
      commits += 1;
    },
  })),
}));

import {
  BlockInUseError,
  countBlockUses,
  deleteBlockTerm,
} from "@/lib/blockDelete";
import { BLOCK_USE_KINDS } from "@/lib/blockUse";

beforeEach(() => {
  dropped.length = 0;
  deletes = [];
  commits = 0;
  counted = [];
  counts = {};
  dayIds = [];
  sessionIds = [];
  sessionLookups.length = 0;
  invalidate.mockClear();
});

describe("countBlockUses", () => {
  it("counts every kind once, by the term or the year", async () => {
    counts = { classes: 3, subjectAttendance: 12 };
    const result = await countBlockUses("i1", "t1", "y1");
    expect(counted).toHaveLength(BLOCK_USE_KINDS.length);
    expect(counted).toContain("classes|termId=t1");
    expect(counted).toContain("subjectAttendance|academicYearId=y1");
    expect(counted).toContain("results|termId=t1");
    expect(result.classes).toBe(3);
    expect(result.subjectAttendance).toBe(12);
    expect(result.exams).toBe(0);
  });
});

describe("deleteBlockTerm", () => {
  it("refuses a block in use and writes nothing", async () => {
    counts = { classes: 2, generalAttendance: 1 };
    await expect(
      deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" }),
    ).rejects.toThrow(
      new BlockInUseError(
        "This time block is still in use: 2 classes, 1 general register. Remove or move these first.",
      ),
    );
    expect(commits).toBe(0);
    expect(deletes).toEqual([]);
  });

  it("deletes the term, the year and every day off in one batch", async () => {
    dayIds = ["ph_y1_2026_christmas", "added1"];
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    expect(commits).toBe(1);
    expect(deletes).toEqual([
      "terms/t1",
      "academicYears/y1",
      "nonSchoolDays/ph_y1_2026_christmas",
      "nonSchoolDays/added1",
    ]);
    // SMS-157: then the block leaves the public registration list (ISSUES_AND_GAPS item 97).
    expect(dropped).toEqual(["i1/y1"]);
  });

  it("deletes only the term when its year holds other terms, with no use check", async () => {
    counts = { terms: 3, classes: 2 };
    dayIds = ["ph_y1_2026_christmas"];
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    expect(counted).toEqual(["terms|academicYearId=y1"]);
    expect(commits).toBe(1);
    expect(deletes).toEqual(["terms/t1"]);
    expect(dropped).toEqual([]);
    expect(
      invalidate.mock.calls.map(
        (c) => (c[0] as { queryKey: unknown[] }).queryKey,
      ),
    ).toEqual([["terms", "i1"]]);
  });

  it("counts the year's terms first, then every kind, for a block's own year", async () => {
    counts = { terms: 1 };
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    expect(counted[0]).toBe("terms|academicYearId=y1");
    expect(counted).toHaveLength(BLOCK_USE_KINDS.length + 1);
  });

  it("deletes the term's session changes and subject-end docs after the block's batch (SC-C1)", async () => {
    sessionIds = ["sc_s1_c1_2026-12-09", "se_s1_c1_t1"];
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    expect(sessionLookups).toEqual(["termId=t1"]);
    expect(commits).toBe(1);
    expect(deletes).toEqual([
      "terms/t1",
      "academicYears/y1",
      "sessionChanges/sc_s1_c1_2026-12-09 after 1",
      "sessionChanges/se_s1_c1_t1 after 1",
    ]);
  });

  it("deletes the term's session changes with it when its year holds other terms", async () => {
    counts = { terms: 2 };
    sessionIds = ["sc_s1_c1_2026-12-09"];
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    expect(deletes).toEqual([
      "terms/t1",
      "sessionChanges/sc_s1_c1_2026-12-09 after 1",
    ]);
  });

  it("refreshes the years, terms and days off", async () => {
    await deleteBlockTerm({ institutionId: "i1", termId: "t1", yearId: "y1" });
    const keys = invalidate.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey,
    );
    expect(keys).toEqual([
      ["academicYears", "i1"],
      ["terms", "i1"],
      ["nonSchoolDays", "i1"],
    ]);
  });
});
