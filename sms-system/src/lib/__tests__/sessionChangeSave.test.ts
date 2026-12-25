import { beforeEach, describe, expect, it, vi } from "vitest";

// Saving session changes (SESSION_CHANGES_SPEC.md 5.4, PR SC-C2), with Firestore's transaction faked: the fresh read
// is planned, the transaction refuses a race or a saved register before writing anything, and a save writes the
// change, the subject-end doc and one audit entry per session.

const store = new Map<string, Record<string, unknown>>();
const written: [string, string, Record<string, unknown>?][] = [];
const fresh = vi.hoisted(() => ({
  docs: { changes: [] as unknown[], ends: [] as unknown[], refs: [] },
}));

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  serverTimestamp: () => "TS",
  deleteField: () => "DELETE",
  // doc(collection) for an audit entry; doc(db, "institutions", id, name, docId) for the rest
  doc: (...a: unknown[]) => ({
    path:
      a.length === 1
        ? `${(a[0] as { path: string }).path}/auto`
        : a.slice(3).join("/"),
  }),
  collection: (...a: unknown[]) => ({ path: a.slice(3).join("/") }),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) => {
    const pending: typeof written = [];
    await fn({
      get: async (ref: { path: string }) => ({
        exists: () => store.has(ref.path),
        data: () => store.get(ref.path),
      }),
      set: (ref: { path: string }, data: Record<string, unknown>) =>
        pending.push(["set", ref.path, data]),
      update: (ref: { path: string }, data: Record<string, unknown>) =>
        pending.push(["update", ref.path, data]),
      delete: (ref: { path: string }) => pending.push(["delete", ref.path]),
    });
    written.push(...pending);
  },
}));
vi.mock("@/lib/sessionChangesData", () => ({
  sessionDocsWhere: async () => fresh.docs,
}));
vi.mock("@/lib/sessionChangesQuery", () => ({
  invalidateSessionChanges: async () => {},
}));
// The class's assignments when a subject end moves (SC-D1, subjectEndAssignments.test.ts covers the plan): none here.
vi.mock("@/lib/termEditSave", () => ({
  loadAssignments: async () => [],
  writeAssignmentUpdates: async () => {},
}));

import {
  SESSION_RACE_MESSAGE,
  saveSessionChanges,
  type SaveSessionInput,
} from "../sessionChangeSave";
import type { SessionChange } from "../sessions";

const input = (over: Partial<SaveSessionInput> = {}): SaveSessionInput => ({
  institutionId: "i1",
  uid: "u1",
  name: "Ms Brown",
  subjectName: "Maths",
  className: "1A",
  subject: { id: "s1", frequency: "weekly", sessionDayOfWeek: [1] },
  classId: "c1",
  termId: "t1",
  calendar: {
    termStart: "2026-10-05",
    termEnd: "2026-12-11",
    schoolWeekDays: [1, 2, 3, 4, 5],
    nonSchoolDays: [],
  },
  calendarMode: "custom",
  sessions: [{ date: "2026-10-12" }],
  action: { kind: "move", newDates: { "2026-10-12": "2026-12-15" } },
  reason: "Trip",
  ...over,
});

const postponed: SessionChange = {
  id: "sc_s1_c1_2026-10-12",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-10-12",
  newDate: "2026-10-13",
  reason: "Trip",
};

beforeEach(() => {
  store.clear();
  written.length = 0;
  fresh.docs = { changes: [], ends: [], refs: [] };
});

describe("saveSessionChanges", () => {
  it("writes the change, the subject-end doc and an audit entry in one transaction", async () => {
    await saveSessionChanges(input());
    expect(written.map(([op, path]) => [op, path])).toEqual([
      ["set", "sessionChanges/sc_s1_c1_2026-10-12"],
      ["set", "sessionChanges/se_s1_c1_t1"],
      ["set", "audit_log/auto"],
    ]);
    expect(written[0][2]).toEqual({
      institutionId: "i1",
      subjectId: "s1",
      classId: "c1",
      termId: "t1",
      reason: "Trip",
      kind: "postponed",
      originalDate: "2026-10-12",
      newDate: "2026-12-15",
      createdBy: "u1",
      createdByName: "Ms Brown",
      createdAt: "TS",
      updatedBy: "u1",
      updatedAt: "TS",
    });
    expect(written[1][2]).toMatchObject({
      kind: "end",
      endDate: "2026-12-15",
      changeId: "sc_s1_c1_2026-10-12",
    });
    expect(written[2][2]).toMatchObject({
      eventType: "session_change",
      targetUid: "c1",
      targetName: "1A",
      detail: "Maths: 12 Oct 2026 postponed to 15 Dec 2026. Reason: Trip",
    });
  });

  it("updates only what may change, and removes a time that is no longer set", async () => {
    store.set("sessionChanges/sc_s1_c1_2026-10-12", {
      ...postponed,
      startTime: "14:00",
      duration: 60,
    });
    const before = { ...postponed, startTime: "14:00", duration: 60 };
    fresh.docs = { changes: [before], ends: [], refs: [] };
    await saveSessionChanges(
      input({
        sessions: [{ date: "2026-10-13", change: before }],
        action: { kind: "tbd" },
      }),
    );
    expect(written[0]).toEqual([
      "update",
      "sessionChanges/sc_s1_c1_2026-10-12",
      {
        kind: "postponed",
        newDate: null,
        reason: "Trip",
        startTime: "DELETE",
        duration: "DELETE",
        updatedBy: "u1",
        updatedAt: "TS",
      },
    ]);
  });

  it("refuses when the change was made by someone else meanwhile, writing nothing", async () => {
    store.set("sessionChanges/sc_s1_c1_2026-10-12", { ...postponed });
    await expect(saveSessionChanges(input())).rejects.toThrow(
      SESSION_RACE_MESSAGE,
    );
    expect(written).toEqual([]);
  });

  it("refuses when the change differs from what was loaded", async () => {
    store.set("sessionChanges/sc_s1_c1_2026-10-12", {
      ...postponed,
      newDate: "2026-10-14",
    });
    fresh.docs = { changes: [postponed], ends: [], refs: [] };
    await expect(
      saveSessionChanges(
        input({
          sessions: [{ date: "2026-10-13", change: postponed }],
          action: { kind: "cancel" },
        }),
      ),
    ).rejects.toThrow(SESSION_RACE_MESSAGE);
  });

  it("refuses a session whose register is saved (SC19)", async () => {
    store.set("subjectAttendance/sa_s1_c1_2026-10-12", { records: {} });
    await expect(saveSessionChanges(input())).rejects.toThrow(/took place/);
    expect(written).toEqual([]);
  });

  it("refuses a change whose new date has a saved register (SC23)", async () => {
    store.set("sessionChanges/sc_s1_c1_2026-10-12", { ...postponed });
    store.set("subjectAttendance/sa_s1_c1_2026-10-13", { records: {} });
    fresh.docs = { changes: [postponed], ends: [], refs: [] };
    await expect(
      saveSessionChanges(
        input({
          sessions: [{ date: "2026-10-13", change: postponed }],
          action: { kind: "undo" },
        }),
      ),
    ).rejects.toThrow(/An admin must delete that register/);
  });

  it("refuses what the planner refuses, before the transaction", async () => {
    await expect(saveSessionChanges(input({ reason: "" }))).rejects.toThrow(
      /reason/,
    );
  });
});
