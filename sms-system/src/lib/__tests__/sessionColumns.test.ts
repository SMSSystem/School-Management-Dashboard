import { describe, expect, it } from "vitest";
import {
  changeId,
  registerColumns,
  type SessionCalendar,
  type SessionChange,
} from "../sessions";
import { registerWeekSessions } from "../subjectAttendanceLogic";

// The subject register's columns with session changes (SESSION_CHANGES_SPEC.md section 7, PR SC-C2): moved and added
// sessions are columns with cells; a postponed or cancelled date stays as a muted column, so the original date stays
// visible (SC3).

const calendar: SessionCalendar = {
  termStart: "2026-10-05",
  termEnd: "2026-12-11",
  schoolWeekDays: [1, 2, 3, 4, 5],
  nonSchoolDays: [],
};
const subject = {
  id: "s1",
  frequency: "weekly" as const,
  sessionDayOfWeek: [1, 3],
}; // Mondays and Wednesdays
const change = (over: Partial<SessionChange>): SessionChange => ({
  id: "sc_s1_c1_2026-10-12",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-10-12",
  newDate: "2026-10-13",
  reason: "Trip",
  ...over,
});

describe("registerColumns", () => {
  it("shows the moved-to date as a session and the original date as an away column", () => {
    const moved = change({});
    const cols = registerColumns(
      subject,
      "c1",
      calendar,
      [moved],
      "2026-10-12",
      "2026-10-18",
    );
    expect(cols.map((c) => [c.kind, c.date])).toEqual([
      ["away", "2026-10-12"],
      ["session", "2026-10-13"],
      ["session", "2026-10-14"],
    ]);
    expect(cols[1]).toMatchObject({ origin: "moved", change: moved });
    expect(cols[0]).toMatchObject({ kind: "away", shared: false });
  });

  it("marks an away column shared when another session was moved onto its date", () => {
    const away = change({ newDate: null });
    const onto = change({
      id: changeId("s1", "c1", "2026-10-14"),
      originalDate: "2026-10-14",
      newDate: "2026-10-12",
    });
    const cols = registerColumns(
      subject,
      "c1",
      calendar,
      [away, onto],
      "2026-10-12",
      "2026-10-18",
    );
    expect(cols.map((c) => [c.kind, c.date])).toEqual([
      ["session", "2026-10-12"],
      ["away", "2026-10-12"],
      ["away", "2026-10-14"],
    ]);
    expect(cols[1]).toMatchObject({ shared: true });
    expect(cols[2]).toMatchObject({ shared: false });
  });

  it("keeps a TBD postponement and a cancellation as away columns, and an added session as a session", () => {
    const tbd = change({ newDate: null });
    const cancelled = change({
      id: "sc_s1_c1_2026-10-14",
      kind: "cancelled",
      originalDate: "2026-10-14",
      newDate: null,
    });
    const added = change({
      id: "sc_s1_c1_add_2026-10-17",
      kind: "added",
      originalDate: undefined,
      newDate: "2026-10-17",
    });
    const cols = registerColumns(
      subject,
      "c1",
      calendar,
      [tbd, cancelled, added],
      "2026-10-12",
      "2026-10-18",
    );
    expect(cols.map((c) => [c.kind, c.date])).toEqual([
      ["away", "2026-10-12"],
      ["away", "2026-10-14"],
      ["session", "2026-10-17"],
    ]);
  });

  it("past the block's end, shows only the dates sessions were moved to", () => {
    const runPast = change({ newDate: "2026-12-16" });
    const cols = registerColumns(
      subject,
      "c1",
      calendar,
      [runPast],
      "2026-12-14",
      "2026-12-20",
    );
    expect(cols.map((c) => [c.kind, c.date])).toEqual([
      ["session", "2026-12-16"],
    ]);
  });

  it("ignores another class's changes and a change whose date left the pattern", () => {
    const other = change({ classId: "c2" });
    const stale = change({
      id: "sc_s1_c1_2026-10-13",
      originalDate: "2026-10-13",
      newDate: "2026-10-16",
    }); // a Tuesday
    const cols = registerColumns(
      subject,
      "c1",
      calendar,
      [other, stale],
      "2026-10-12",
      "2026-10-18",
    );
    expect(cols.map((c) => [c.kind, c.date])).toEqual([
      ["session", "2026-10-12"],
      ["session", "2026-10-14"],
    ]);
  });
});

describe("registerWeekSessions with changes", () => {
  it("gives cells, Fill and Save only to session columns", () => {
    const week = [
      "2026-10-12",
      "2026-10-13",
      "2026-10-14",
      "2026-10-15",
      "2026-10-16",
      "2026-10-17",
      "2026-10-18",
    ];
    const out = registerWeekSessions(
      { ...subject, name: "Maths" } as never,
      "c1",
      { schoolWeekDays: [1, 2, 3, 4, 5] },
      { startDate: "2026-10-05", endDate: "2026-12-11" },
      [],
      week,
      [change({ newDate: null })],
    );
    expect(out.sessionDates).toEqual(["2026-10-14"]);
    expect(out.columns.map((c) => c.kind)).toEqual(["away", "session"]);
  });
});
