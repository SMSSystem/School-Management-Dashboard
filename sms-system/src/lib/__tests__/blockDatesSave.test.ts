// Session changes PR SC-B1 (SESSION_CHANGES_SPEC.md 6.1, 5.5): the reads that look for registers outside a time
// block's new dates, and the one batch that saves the block's year and term together with its Audit Log entry.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Write = { op: string; path: string; data?: Record<string, unknown> };
type Constraint = { field?: string; value?: unknown; limit?: number };
let writes: Write[] = [];
let commits = 0;
let reads: string[] = [];
/** The first date a read finds, by `collection|classId|subjectId`; absent, the read finds nothing. */
let found: Record<string, string> = {};
/** Whether the block has a general register (the H11 rebuild flag's read). */
let hasRegisters = false;

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/lib/paths", () => ({
  institutionCollection: vi.fn((_i: string, name: string) => ({ name })),
  institutionDoc: vi.fn((_i: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  })),
}));
vi.mock("@/lib/termEditSave", () => ({
  applyTermEdit: vi.fn(
    async (_i: string, _plan: unknown, writeDates: () => Promise<void>) =>
      writeDates(),
  ),
}));
vi.mock("@/lib/academicCalendarSave", () => ({
  setYearDays: vi.fn(
    (
      batch: { set: (r: { path: string }, d: object) => void },
      _i: string,
      _y: string,
      holidays: { isoDate: string; confirmed: boolean }[],
    ) => {
      for (const h of holidays)
        batch.set(
          { path: `nonSchoolDays/${h.isoDate}` },
          { isActive: h.confirmed },
        );
      return new Set<string>();
    },
  ),
}));
vi.mock("@/lib/auditLog", () => ({
  buildAuditEntry: vi.fn((entry: Record<string, unknown>) => entry),
}));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  where: vi.fn((field: string, _op: string, value: unknown) => ({
    field,
    value,
  })),
  limit: vi.fn((n: number) => ({ limit: n })),
  query: vi.fn((c: { name: string }, ...cons: Constraint[]) => ({
    coll: c.name,
    cons,
  })),
  getDocs: vi.fn(async (q: { coll: string; cons: Constraint[] }) => {
    const value = (f: string) => q.cons.find((c) => c.field === f)?.value;
    const key = [q.coll, value("classId"), value("subjectId")]
      .filter(Boolean)
      .join("|");
    reads.push(key);
    if (value("academicYearId")) return { empty: !hasRegisters, docs: [] };
    const date = found[key];
    const field = q.coll === "subjectAttendance" ? "sessionDate" : "date";
    return date
      ? { empty: false, docs: [{ data: () => ({ [field]: date }) }] }
      : { empty: true, docs: [] };
  }),
  doc: vi.fn((c: { name: string }) => ({ path: `${c.name}/auto` })),
  writeBatch: vi.fn(() => ({
    set: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "set", path: ref.path, data }),
    update: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "update", path: ref.path, data }),
    delete: (ref: { path: string }) =>
      writes.push({ op: "delete", path: ref.path }),
    commit: async () => void commits++,
  })),
}));

const { findRegistersOutside, saveBlockDates } =
  await import("../blockDatesSave");
const { termEditPlan } = await import("../assignmentDates");

const BLOCK = {
  year: {
    id: "y1",
    name: "Block A",
    startDate: "2026-10-05",
    endDate: "2026-12-14",
  },
  term: { id: "t1", startDate: "2026-10-05", endDate: "2026-12-18" },
};
const CLASSES = [
  { id: "c1", name: "Class 1", termId: "t1" },
  { id: "c2", name: "Class 2", termId: "other-block" },
];
const SUBJECTS = [
  { id: "s1", name: "Maths", classScope: "class" as const, classIds: ["c1"] },
  {
    id: "s2",
    name: "English",
    classScope: "institution" as const,
    classIds: [],
  },
  { id: "s3", name: "Art", classScope: "class" as const, classIds: ["c2"] },
];

beforeEach(() => {
  writes = [];
  commits = 0;
  reads = [];
  found = {};
  hasRegisters = false;
});

function save(over: Record<string, unknown> = {}) {
  return saveBlockDates({
    institutionId: "inst1",
    actor: { uid: "admin1", name: "Admin" },
    block: BLOCK,
    next: { startDate: "2026-10-05", endDate: "2026-12-18" },
    assignmentPlan: termEditPlan([], "2026-10-05", "2026-12-18", "2026-12-18"),
    registersOutside: [],
    deleteDayIds: [],
    holidays: [],
    sessions: { changes: [], ends: [], refs: [] },
    ...over,
  });
}

describe("the registers outside new dates", () => {
  it("reads nothing when the new dates take no day away from the term", async () => {
    const out = await findRegistersOutside(
      "inst1",
      BLOCK,
      { startDate: "2026-10-01", endDate: "2026-12-31" },
      CLASSES,
      SUBJECTS,
    );
    expect(out).toEqual([]);
    expect(reads).toEqual([]);
  });

  it("reads once per removed span for each of the block's classes and its subjects, naming what it finds", async () => {
    found = {
      "generalAttendance|c1": "2026-12-16",
      "subjectAttendance|c1|s1": "2026-12-17",
    };
    const out = await findRegistersOutside(
      "inst1",
      BLOCK,
      { startDate: "2026-10-05", endDate: "2026-12-11" },
      CLASSES,
      SUBJECTS,
    );
    // Class 2 belongs to another block, and Art is not taught to Class 1.
    expect(reads.sort()).toEqual([
      "generalAttendance|c1",
      "subjectAttendance|c1|s1",
      "subjectAttendance|c1|s2",
    ]);
    expect(out).toEqual([
      { className: "Class 1", date: "2026-12-16" },
      { className: "Class 1", subjectName: "Maths", date: "2026-12-17" },
    ]);
  });
});

describe("saving a block's dates", () => {
  it("refuses before writing anything while a register falls outside", async () => {
    await expect(
      save({
        next: { startDate: "2026-10-05", endDate: "2026-12-11" },
        registersOutside: [{ className: "Class 1", date: "2026-12-16" }],
      }),
    ).rejects.toThrow("Class 1 has a saved register on 16 Dec 2026");
    expect(writes).toEqual([]);
    expect(commits).toBe(0);
  });

  it("moves the year and the term to the same dates in one batch, with the status and the Audit Log entry", async () => {
    await save({ next: { startDate: "2026-10-05", endDate: "2027-01-15" } });
    expect(commits).toBe(1);
    expect(writes.find((w) => w.path === "academicYears/y1")?.data).toEqual({
      startDate: "2026-10-05",
      endDate: "2027-01-15",
    });
    expect(writes.find((w) => w.path === "terms/t1")?.data).toMatchObject({
      startDate: "2026-10-05",
      endDate: "2027-01-15",
      status: expect.any(String),
    });
    const audit = writes.find((w) => w.path === "audit_log/auto")?.data;
    expect(audit).toMatchObject({
      eventType: "time_block_dates_edit",
      targetUid: "t1",
      targetName: "Block A",
      detail: "Block A: 5 Oct–18 Dec 2026 → 5 Oct 2026–15 Jan 2027",
    });
  });

  it("shows the year's old dates when only the year moves (Make them match with the term's dates)", async () => {
    await save();
    const audit = writes.find((w) => w.path === "audit_log/auto")?.data;
    expect(audit?.detail).toBe(
      "Block A: 5 Oct–14 Dec 2026 → 5 Oct–18 Dec 2026",
    );
  });

  it("writes no Audit Log entry for a rename alone, and renames both docs", async () => {
    await save({
      block: { ...BLOCK, year: { ...BLOCK.year, endDate: "2026-12-18" } },
      name: " Block B ",
    });
    expect(writes.some((w) => w.path === "audit_log/auto")).toBe(false);
    expect(writes.find((w) => w.path === "academicYears/y1")?.data?.name).toBe(
      "Block B",
    );
    expect(writes.find((w) => w.path === "terms/t1")?.data?.name).toBe(
      "Block B",
    );
  });

  it("writes the reviewed holidays and deletes only the chosen days off", async () => {
    await save({
      holidays: [{ isoDate: "2026-12-25", confirmed: true }],
      deleteDayIds: ["d1"],
    });
    expect(writes.filter((w) => w.op === "delete")).toEqual([
      { op: "delete", path: "nonSchoolDays/d1" },
    ]);
    expect(writes.some((w) => w.path === "nonSchoolDays/2026-12-25")).toBe(
      true,
    );
  });

  it("refuses before writing anything while a session change would fall outside", async () => {
    await expect(
      save({
        next: { startDate: "2026-10-05", endDate: "2026-12-11" },
        sessions: {
          changes: [
            {
              id: "sc_s1_c1_2026-12-16",
              subjectId: "s1",
              classId: "c1",
              termId: "t1",
              kind: "cancelled",
              originalDate: "2026-12-16",
              newDate: null,
              reason: "Exams",
            },
          ],
          ends: [],
          refs: [],
        },
      }),
    ).rejects.toThrow("A session change on 16 Dec 2026");
    expect(commits).toBe(0);
  });

  it("deletes, in the same batch, the subject-end docs the new end reaches or passes (6.1 step 5)", async () => {
    const end = (id: string, endDate: string) => ({
      id,
      subjectId: "s1",
      classId: "c1",
      termId: "t1",
      endDate,
      changeId: "sc_s1_c1_2026-12-09",
    });
    await save({
      next: { startDate: "2026-10-05", endDate: "2027-01-15" },
      sessions: {
        changes: [],
        ends: [
          end("se_s1_c1_t1", "2027-01-15"),
          end("se_s1_c2_t1", "2027-01-20"),
        ],
        refs: [],
      },
    });
    expect(commits).toBe(1);
    expect(writes.filter((w) => w.path.startsWith("sessionChanges/"))).toEqual([
      { op: "delete", path: "sessionChanges/se_s1_c1_t1" },
    ]);
  });

  it("flags the attendance rebuild only when holidays are added and the block has general registers (H11)", async () => {
    await save();
    expect(reads).toEqual([]);
    expect(writes.find((w) => w.path === "terms/t1")?.data).not.toHaveProperty(
      "holidayRebuildPending",
    );

    writes = [];
    hasRegisters = true;
    await save({ holidays: [{ isoDate: "2026-12-25", confirmed: true }] });
    expect(writes.find((w) => w.path === "terms/t1")?.data).toMatchObject({
      holidayRebuildPending: true,
    });
  });
});
