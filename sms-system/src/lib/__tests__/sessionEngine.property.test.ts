import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  sessionDatesFor,
  type SessionCalendar,
  type SessionChange,
} from "../sessions";
import { addDaysIso } from "@/lib/isoDate";

// Properties of the session engine (SESSION_CHANGES_SPEC.md section 15), on generated patterns and changes.

const TERM_START = "2026-10-05"; // a Monday
const TERM_DAYS = 75;
const TERM_END = addDaysIso(TERM_START, TERM_DAYS - 1);
const FROM = addDaysIso(TERM_START, -7);
const TO = addDaysIso(TERM_END, 130);
const calendar: SessionCalendar = {
  termStart: TERM_START,
  termEnd: TERM_END,
  schoolWeekDays: [1, 2, 3, 4, 5],
  nonSchoolDays: [],
};

const subjectArb = fc.record({
  id: fc.constant("s1"),
  frequency: fc.constantFrom("weekly" as const, "fortnightly" as const),
  sessionDayOfWeek: fc.uniqueArray(fc.integer({ min: 1, max: 5 }), {
    minLength: 1,
    maxLength: 3,
  }),
  fortnightlyOffset: fc.constantFrom(0 as const, 1 as const),
});

const dayArb = (span: number) =>
  fc.integer({ min: 0, max: span }).map((d) => addDaysIso(TERM_START, d));

// Each original date at most once, as the change ids guarantee (sc_{subject}_{class}_{originalDate}).
const changesArb = fc
  .uniqueArray(
    fc.record({
      original: dayArb(TERM_DAYS - 1),
      kind: fc.constantFrom(
        "postponed" as const,
        "cancelled" as const,
        "added" as const,
      ),
      moved: fc.option(dayArb(TERM_DAYS + 119), { nil: null }),
    }),
    {
      selector: (c) => (c.kind === "added" ? `add-${c.moved}` : c.original),
      maxLength: 6,
    },
  )
  .map((rows) =>
    rows.map(
      (r, i): SessionChange => ({
        id: `sc${i}`,
        subjectId: "s1",
        classId: "c1",
        termId: "t1",
        kind: r.kind,
        ...(r.kind === "added" ? {} : { originalDate: r.original }),
        newDate:
          r.kind === "cancelled"
            ? null
            : r.kind === "added"
              ? (r.moved ?? r.original)
              : r.moved,
        reason: "Reason",
      }),
    ),
  );

const dates = (
  subject: Parameters<typeof sessionDatesFor>[0],
  changes: SessionChange[],
) =>
  sessionDatesFor(subject, "c1", calendar, changes, FROM, TO).map(
    (d) => d.date,
  );

describe("sessionDatesFor properties", () => {
  it("never repeats a date, and keeps dates in order", () => {
    fc.assert(
      fc.property(subjectArb, changesArb, (s, changes) => {
        const result = dates(s, changes);
        expect(new Set(result).size).toBe(result.length);
        expect([...result].sort()).toEqual(result);
      }),
    );
  });

  it("drops every postponed or cancelled date that is not also some session’s new date", () => {
    fc.assert(
      fc.property(subjectArb, changesArb, (s, changes) => {
        const result = new Set(dates(s, changes));
        const newDates = new Set(changes.map((c) => c.newDate));
        for (const c of changes) {
          if (c.kind !== "added" && !newDates.has(c.originalDate as string))
            expect(result.has(c.originalDate as string)).toBe(false);
        }
      }),
    );
  });

  it("includes every new date of a change that applies", () => {
    fc.assert(
      fc.property(subjectArb, changesArb, (s, changes) => {
        const pattern = new Set(dates(s, []));
        const result = new Set(dates(s, changes));
        for (const c of changes) {
          const applies =
            c.kind === "added" || pattern.has(c.originalDate as string);
          if (applies && c.newDate) expect(result.has(c.newDate)).toBe(true);
        }
      }),
    );
  });

  it("gives back the pattern once every change is undone, and ignores other classes’ changes", () => {
    fc.assert(
      fc.property(subjectArb, changesArb, (s, changes) => {
        // Undoing every change leaves no changes, so the pattern is the result with none.
        const pattern = dates(s, []);
        // The same changes for another class, or another subject, never touch this class's sessions.
        expect(
          dates(
            s,
            changes.map((c) => ({ ...c, classId: "c2" })),
          ),
        ).toEqual(pattern);
        expect(
          dates(
            s,
            changes.map((c) => ({ ...c, subjectId: "s2" })),
          ),
        ).toEqual(pattern);
        // Every pattern date a change does not take away is still there.
        const takenAway = new Set(changes.map((c) => c.originalDate));
        const result = new Set(dates(s, changes));
        for (const d of pattern)
          if (!takenAway.has(d)) expect(result.has(d)).toBe(true);
      }),
    );
  });
});
