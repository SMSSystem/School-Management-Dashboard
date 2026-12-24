import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  planSessionSave,
  sessionDatesFor,
  type SessionCalendar,
  type SessionChange,
} from "../sessions";
import { addDaysIso } from "@/lib/isoDate";

// A property of the planner (SESSION_CHANGES_SPEC.md section 15, PR SC-C2): a change planned and then undone gives
// back the pattern, for any session moved to any free date in the block.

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
};
const ctx = {
  subject,
  classId: "c1",
  termId: "t1",
  calendar,
  calendarMode: "custom",
  ends: [],
  reason: "Trip",
};
const pattern = sessionDatesFor(
  subject,
  "c1",
  calendar,
  [],
  calendar.termStart,
  addDaysIso(calendar.termEnd, 120),
).map((d) => d.date);

function applied(changes: SessionChange[]): string[] {
  return sessionDatesFor(
    subject,
    "c1",
    calendar,
    changes,
    calendar.termStart,
    addDaysIso(calendar.termEnd, 120),
  ).map((d) => d.date);
}

describe("planning then undoing", () => {
  it("gives back the pattern", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: pattern.length - 1 }),
        fc.integer({ min: 0, max: 180 }),
        fc.constantFrom("move" as const, "tbd" as const, "cancel" as const),
        (which, offset, kind) => {
          const date = pattern[which];
          const to = addDaysIso(calendar.termStart, offset);
          const action =
            kind === "move" ? { kind, newDates: { [date]: to } } : { kind };
          const plan = planSessionSave({
            ...ctx,
            changes: [],
            sessions: [{ date }],
            action,
          });
          if ("error" in plan) return; // a refused date: nothing to undo
          const w = plan.writes[0];
          if (w.op === "delete") throw new Error("a first change creates");
          const made: SessionChange = { id: w.id, ...w.fields };
          const moved = applied([made]);
          expect(moved).not.toContain(date);
          if (kind === "move") expect(moved).toContain(to);
          const undo = planSessionSave({
            ...ctx,
            changes: [made],
            sessions: [{ date: made.newDate ?? date, change: made }],
            action: { kind: "undo" },
          });
          if ("error" in undo) throw new Error(undo.error);
          expect(undo.writes).toEqual([
            { op: "delete", id: made.id, before: made },
          ]);
          const left = [made].filter(
            (c) => !undo.writes.some((u) => u.op === "delete" && u.id === c.id),
          );
          expect(applied(left)).toEqual(pattern);
        },
      ),
    );
  });
});
