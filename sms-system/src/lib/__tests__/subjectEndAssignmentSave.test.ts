import { beforeEach, describe, expect, it, vi } from "vitest";

// SC-D1 (SESSION_CHANGES_SPEC.md 5.2 and section 7), with Firestore faked: what a session save does to the class's
// assignments when it moves the subject end (which it reads, when it refuses, the note when the write fails), and the
// class-term reset (SC29), which puts back on the old term's end only the assignments that end past it.

const calls = vi.hoisted(() => ({
  loaded: [] as Record<string, string>[],
  written: [] as unknown[][][],
  reported: [] as unknown[],
  failWrite: false,
  assignments: [] as unknown[],
  term: undefined as Record<string, unknown> | undefined,
  docs: [] as { id: string; data: () => Record<string, unknown> }[],
}));

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  getDoc: async () => ({ data: () => calls.term }),
  getDocs: async () => ({ docs: calls.docs }),
  query: (...a: unknown[]) => a,
  where: (...a: unknown[]) => a,
  doc: () => ({}),
  collection: () => ({}),
}));
vi.mock("@/lib/paths", () => ({
  institutionDoc: () => ({}),
  institutionCollection: () => ({}),
}));
vi.mock("@/lib/reportError", () => ({
  reportError: (err: unknown) => calls.reported.push(err),
}));
vi.mock("@/lib/termEditSave", () => ({
  loadAssignments: async (_iid: string, fields: Record<string, string>) => {
    calls.loaded.push(fields);
    return calls.assignments;
  },
  writeAssignmentUpdates: async (_iid: string, batches: unknown[][]) => {
    if (calls.failWrite) throw new Error("permission-denied");
    calls.written.push(batches);
  },
}));

import {
  moveAssignmentEnds,
  planAssignmentEnds,
  subjectEndRefusal,
  type AssignmentEndInput,
} from "../subjectEndAssignments";
import { resetRunPastAssignments } from "../classTermAssignments";
import { subjectEndAssignmentPlan } from "../assignmentDates";
import type { SessionPlan, SubjectEnd } from "../sessions";

const input = (over: Partial<AssignmentEndInput> = {}): AssignmentEndInput => ({
  institutionId: "i1",
  subject: { id: "s1" },
  classId: "c1",
  termId: "t1",
  calendar: { termEnd: "2026-12-18" },
  uid: "teacherA",
  ...over,
});
const setEnd = (endDate: string) =>
  ({
    end: { op: "set", id: "se_s1_c1_t1", endDate, changeId: "sc_1" },
  }) as unknown as SessionPlan;
const before = (endDate: string) =>
  ({ id: "se_s1_c1_t1", endDate }) as SubjectEnd;
const refuse = (message: string) => new Error(message);

beforeEach(() => {
  calls.loaded = [];
  calls.written = [];
  calls.reported = [];
  calls.failWrite = false;
  calls.assignments = [];
  calls.term = undefined;
  calls.docs = [];
});

describe("planAssignmentEnds", () => {
  it("reads nothing when the subject end stays", async () => {
    const plan = { end: undefined } as unknown as SessionPlan;
    expect(
      await planAssignmentEnds(input(), plan, undefined, refuse),
    ).toBeNull();
    expect(
      await planAssignmentEnds(
        input(),
        setEnd("2027-01-12"),
        before("2027-01-12"),
        refuse,
      ),
    ).toBeNull();
    expect(calls.loaded).toEqual([]);
  });

  it("reads only a teacher's own assignments, and all of them for an admin", async () => {
    await planAssignmentEnds(input(), setEnd("2027-01-12"), undefined, refuse);
    await planAssignmentEnds(
      input({ allAssignments: true }),
      setEnd("2027-01-12"),
      undefined,
      refuse,
    );
    expect(calls.loaded).toEqual([
      { subjectId: "s1", classId: "c1", termId: "t1", teacherId: "teacherA" },
      { subjectId: "s1", classId: "c1", termId: "t1" },
    ]);
  });

  it("moves the assignments to a later end", async () => {
    calls.assignments = [{ id: "a1", title: "Essay", dueDate: "2026-12-10" }];
    const moved = await planAssignmentEnds(
      input(),
      setEnd("2027-01-12"),
      undefined,
      refuse,
    );
    expect(moved?.batches.flat().map((u) => u.id)).toEqual(["a1"]);
  });

  it("refuses an end moved back before an assignment's due date, naming it", async () => {
    calls.assignments = [{ id: "a1", title: "Essay", dueDate: "2027-01-05" }];
    const plan = {
      end: { op: "delete", id: "se_s1_c1_t1", before: {} },
    } as unknown as SessionPlan;
    await expect(
      planAssignmentEnds(input(), plan, before("2027-01-12"), refuse),
    ).rejects.toThrow(
      'This would end the subject\'s sessions on 18 Dec 2026, before "Essay" (due 5 Jan 2027). Move that assignment to 18 Dec 2026 or earlier first.',
    );
  });

  it("names several assignments in the refusal", () => {
    const blocked = [
      { id: "a1", title: "Essay", dueDate: "2027-01-05" },
      { id: "a2", dueDate: "2027-01-06" },
    ];
    expect(subjectEndRefusal(blocked, "2026-12-18")).toContain(
      '"Essay" (due 5 Jan 2027), "Untitled" (due 6 Jan 2027). Move those assignments',
    );
  });
});

describe("moveAssignmentEnds", () => {
  const moved = subjectEndAssignmentPlan(
    [{ id: "a1", dueDate: "2026-12-10" }],
    "2027-01-12",
  );

  it("writes the new end and has nothing to say", async () => {
    expect(await moveAssignmentEnds("i1", moved)).toBeNull();
    expect(calls.written).toHaveLength(1);
    expect(await moveAssignmentEnds("i1", null)).toBeNull();
  });

  it("reports a failed write and says what to do", async () => {
    calls.failWrite = true;
    expect(await moveAssignmentEnds("i1", moved)).toBe(
      "The sessions are saved, but an assignment may still end on the old date. Open it and save to move it.",
    );
    expect(calls.reported).toHaveLength(1);
  });
});

describe("resetRunPastAssignments (SC29)", () => {
  const stored = (iso: string) => ({ toMillis: () => Date.parse(iso) });

  it("rewrites only the assignments that end past the old term's end", async () => {
    calls.term = { startDate: "2026-10-05", endDate: "2026-12-18" };
    calls.docs = [
      {
        id: "past",
        data: () => ({
          dueDate: "2027-01-08",
          termEndAt: stored("2027-01-13T04:59:59Z"),
        }),
      },
      {
        id: "inside",
        data: () => ({
          dueDate: "2026-12-01",
          termEndAt: stored("2026-12-19T04:59:59Z"),
        }),
      },
    ];
    await resetRunPastAssignments("i1", "c1", "t1");
    const updates = calls.written.flat(2) as { id: string; dueDate: string }[];
    expect(updates.map((u) => [u.id, u.dueDate])).toEqual([
      ["past", "2026-12-18"],
    ]);
  });

  it("writes nothing when none run past, or the term has no dates", async () => {
    calls.term = { startDate: "2026-10-05", endDate: "2026-12-18" };
    calls.docs = [
      {
        id: "inside",
        data: () => ({
          dueDate: "2026-12-01",
          termEndAt: stored("2026-12-19T04:59:59Z"),
        }),
      },
    ];
    await resetRunPastAssignments("i1", "c1", "t1");
    calls.term = undefined;
    await resetRunPastAssignments("i1", "c1", "t1");
    expect(calls.written).toEqual([]);
  });
});
