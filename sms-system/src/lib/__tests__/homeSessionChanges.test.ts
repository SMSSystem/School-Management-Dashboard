import { describe, expect, it } from "vitest";
import {
  classDatesInRange,
  upcomingClasses,
  type DateRange,
  type SlotLite,
} from "../nextClass";
import { slotChanges } from "../sessions/slotChanges";
import type { SessionChange } from "../sessions";
import { todaysSubjectClasses } from "../offline/todaysRegisters";

// SC-C3b (SESSION_CHANGES_SPEC.md, section 7): Home's next class and month marks, and the offline prefetch's pairs.
// The overdue count's cases are in overdueRegisterLogic.test.ts.

const SLOT: SlotLite = {
  id: "a",
  termId: "t1",
  subjectName: "Maths",
  subjectId: "sub1",
  classId: "c1",
  days: ["mon", "wed"],
  startTime: "09:00",
  duration: 60,
};
const TERMS: Record<string, DateRange> = {
  t1: { start: "2026-11-02", end: "2026-12-18" },
};
// Monday 23 November 2026, 07:00 (local).
const NOW = new Date(2026, 10, 23, 7, 0);

function change(over: Partial<SessionChange>): SessionChange {
  return {
    id: "x",
    subjectId: "sub1",
    classId: "c1",
    termId: "t1",
    kind: "postponed",
    newDate: null,
    reason: "Trip",
    ...over,
  };
}

const laid = (changes: SessionChange[], slots = [SLOT]) =>
  slotChanges(slots, changes, "2026-11-01", "2027-01-31");
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const next = (changes: SessionChange[], slots = [SLOT]) =>
  upcomingClasses(slots, TERMS, [], NOW, 4, 14, laid(changes, slots)).map(
    (c) =>
      `${iso(c.start)} ${c.start.getHours()}:${String(c.start.getMinutes()).padStart(2, "0")}`,
  );

describe("Home's next class with session changes", () => {
  it("drops a cancelled lesson and shows a moved one on its new date with the slot's time", () => {
    expect(next([])).toEqual([
      "2026-11-23 9:00",
      "2026-11-25 9:00",
      "2026-11-30 9:00",
      "2026-12-02 9:00",
    ]);
    expect(
      next([
        change({ id: "c", kind: "cancelled", originalDate: "2026-11-23" }),
        change({ id: "m", originalDate: "2026-11-25", newDate: "2026-11-28" }),
      ]),
    ).toEqual([
      "2026-11-28 9:00",
      "2026-11-30 9:00",
      "2026-12-02 9:00",
      "2026-12-07 9:00",
    ]);
  });

  it("gives an added session its own time", () => {
    const added = change({
      id: "n",
      kind: "added",
      newDate: "2026-11-24",
      startTime: "14:30",
      duration: 45,
    });
    expect(next([added])[1]).toBe("2026-11-24 14:30");
  });

  it("leaves slots without subject and class ids as they were", () => {
    const old: SlotLite = { ...SLOT, subjectId: undefined, classId: undefined };
    const cancelled = change({ kind: "cancelled", originalDate: "2026-11-23" });
    expect(next([cancelled], [old])[0]).toBe("2026-11-23 9:00");
  });
});

describe("Home's month marks with session changes", () => {
  it("unmarks a taken-away day and marks a moved day, past the term's end too", () => {
    const changes = [
      change({ id: "c", kind: "cancelled", originalDate: "2026-11-23" }),
      change({ id: "m", originalDate: "2026-11-25", newDate: "2027-01-06" }),
    ];
    const days = classDatesInRange(
      [SLOT],
      TERMS,
      [],
      "2026-11-02",
      "2027-01-06",
      laid(changes),
    );
    expect(days.has("2026-11-23")).toBe(false);
    expect(days.has("2026-11-25")).toBe(false);
    expect(days.has("2026-11-30")).toBe(true);
    expect(days.has("2027-01-06")).toBe(true);
  });
});

describe("the offline prefetch's pairs", () => {
  const subject = {
    id: "sub1",
    classScope: "class",
    frequency: "weekly",
    sessionDayOfWeek: [2],
    classIds: ["c1", "c2"],
  };
  it("adds a pair moved or added to today for the teacher's own subjects, once", () => {
    const moved = [
      change({ originalDate: "2026-11-24", newDate: "2026-11-23" }),
      change({ id: "y", kind: "added", classId: "c1", newDate: "2026-11-23" }),
      change({ id: "z", subjectId: "other", newDate: "2026-11-23" }),
      change({ id: "w", classId: "c9", newDate: "2026-11-23" }),
    ];
    expect(
      todaysSubjectClasses(
        [subject] as unknown as Parameters<typeof todaysSubjectClasses>[0],
        "2026-11-23",
        moved,
      ),
    ).toEqual([{ subjectId: "sub1", classId: "c1" }]);
  });
});
