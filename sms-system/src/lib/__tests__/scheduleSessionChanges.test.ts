// Session changes on the Schedule page and the dashboards' week (SESSION_CHANGES_SPEC.md, sections 4 "Times" and
// 7; SC-C3a): the slot matcher, the week builder, how far the week arrows go, and what a lesson card shows.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LessonCard from "../../scenes/(dashboard)/schedule/LessonCard";
import { datesWithClasses } from "../../scenes/(dashboard)/schedule/schedulePageView";
import changesHookRaw from "../../scenes/(dashboard)/schedule/useScheduleChanges.ts?raw";
import changesQueryRaw from "../sessionChangesQuery.ts?raw";
import classTermsRaw from "../../hooks/useClassTerms.ts?raw";
import { flat } from "./sourceText";
import {
  buildWeek,
  clampWeek,
  lastScheduleDate,
  type CalendarInput,
  type CellStatus,
  type ScheduleSlot,
} from "../schedule/weekSchedule";
import { weekTermIds, withMovedSessions } from "../schedule/scheduleCalendar";
import { latestMovedDate, slotChanges } from "../sessions/slotChanges";
import type { SessionChange } from "../sessions/types";

// 2026-11-23 is a Monday; 2026-10-19 (National Heroes Day) a Monday off; the term ends Friday 2026-12-18.
const CAL: CalendarInput = {
  mode: "custom",
  terms: [
    {
      id: "t1",
      name: "Block 1",
      start: "2026-09-07",
      end: "2026-12-18",
      schoolWeekDays: [1, 2, 3, 4, 5],
      nonSchool: [
        {
          start: "2026-10-19",
          end: "2026-10-19",
          reason: "National Heroes Day",
        },
      ],
    },
  ],
  bounds: { start: "2026-09-07", end: "2026-12-18" },
};
const NOW = new Date(2026, 10, 24, 7, 0);

const ours = { termId: "t1", subjectId: "sub1", classId: "c1" };
const MON_WED: ScheduleSlot = {
  id: "a",
  subjectName: "Maths",
  days: ["mon", "wed"],
  startTime: "09:00",
  duration: 60,
  ...ours,
};
const MON_PM: ScheduleSlot = {
  id: "b",
  subjectName: "Maths",
  days: ["mon"],
  startTime: "13:00",
  duration: 30,
  ...ours,
};
const OTHER: ScheduleSlot = {
  id: "o",
  subjectName: "Art",
  days: ["mon"],
  startTime: "09:00",
  duration: 60,
  termId: "t1",
  subjectId: "sub2",
  classId: "c1",
};
const OLD_CACHE: ScheduleSlot = {
  id: "z",
  subjectName: "Maths",
  days: ["mon"],
  startTime: "09:00",
  duration: 60,
  termId: "t1",
};
const SLOTS = [MON_WED, MON_PM, OTHER];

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

const TBD = change({ id: "tbd", originalDate: "2026-11-23" });
const TO_THU = change({
  id: "thu",
  originalDate: "2026-11-23",
  newDate: "2026-11-26",
});

describe("slotChanges", () => {
  it("marks a postponed or cancelled date's lessons away, for that subject, class and term only", () => {
    const cancelled = change({
      id: "c",
      kind: "cancelled",
      originalDate: "2026-11-25",
    });
    const { awayOn } = slotChanges(
      SLOTS,
      [TBD, cancelled],
      "2026-11-23",
      "2026-11-29",
    );
    expect(awayOn(MON_WED, "2026-11-23")).toBe(TBD);
    expect(awayOn(MON_PM, "2026-11-23")).toBe(TBD);
    expect(awayOn(MON_WED, "2026-11-25")).toBe(cancelled);
    expect(awayOn(OTHER, "2026-11-23")).toBeNull();
    expect(awayOn(OLD_CACHE, "2026-11-23")).toBeNull();
  });

  it("moves the original day's slots, keeping their times and number", () => {
    const { meetings } = slotChanges(
      SLOTS,
      [TO_THU],
      "2026-11-23",
      "2026-11-29",
    );
    expect(
      meetings.map((m) => [m.date, m.slot.id, m.startTime, m.duration, m.kind]),
    ).toEqual([
      ["2026-11-26", "a", "09:00", 60, "moved"],
      ["2026-11-26", "b", "13:00", 30, "moved"],
    ]);
  });

  it("uses a change's own time as one meeting", () => {
    const timed = change({ ...TO_THU, startTime: "15:00", duration: 45 });
    const { meetings } = slotChanges(
      SLOTS,
      [timed],
      "2026-11-23",
      "2026-11-29",
    );
    expect(meetings.map((m) => [m.slot.id, m.startTime, m.duration])).toEqual([
      ["a", "15:00", 45],
    ]);
  });

  it("puts an added session without a time on the week's first slot", () => {
    const added = change({ id: "add", kind: "added", newDate: "2026-11-27" });
    const { meetings } = slotChanges(
      [MON_PM, MON_WED],
      [added],
      "2026-11-23",
      "2026-11-29",
    );
    expect(meetings.map((m) => [m.slot.id, m.startTime, m.kind])).toEqual([
      ["a", "09:00", "added"],
    ]);
  });

  it("shows nothing for another term, a class with no slot, a stale postponement or a date outside the range", () => {
    const stale = change({ originalDate: "2026-11-24", newDate: "2026-11-26" });
    const otherTerm = change({ ...TO_THU, termId: "t0" });
    const noSlot = change({ ...TO_THU, classId: "c9" });
    const later = change({ ...TO_THU, newDate: "2026-12-02" });
    const { meetings, awayOn } = slotChanges(
      SLOTS,
      [stale, otherTerm, noSlot, later],
      "2026-11-23",
      "2026-11-29",
    );
    // `later` is still away on its original date; only its new date is outside the range.
    expect(meetings).toEqual([]);
    expect(awayOn(MON_WED, "2026-11-24")).toBeNull();
    const ofOtherTerm = slotChanges(
      SLOTS,
      [otherTerm],
      "2026-11-23",
      "2026-11-29",
    );
    expect(ofOtherTerm.awayOn(MON_WED, "2026-11-23")).toBeNull();
  });

  it("finds the latest moved or added date, ignoring TBD and cancellations", () => {
    expect(
      latestMovedDate([
        TBD,
        TO_THU,
        change({ kind: "cancelled", originalDate: "2026-12-30" }),
      ]),
    ).toBe("2026-11-26");
    expect(latestMovedDate([TBD])).toBeNull();
  });
});

const statusAt = (
  week: ReturnType<typeof buildWeek>,
  date: string,
  row: string,
) => week.at(date, row).map((c) => [c.slot.id, c.status?.kind ?? null]);

describe("buildWeek with session changes", () => {
  it("keeps a postponed lesson in place, muted, out of the counts and clashes", () => {
    const week = buildWeek(SLOTS, "2026-11-23", CAL, NOW, [TBD]);
    // Ordered by subject: Art, then Maths.
    expect(statusAt(week, "2026-11-23", "09:00")).toEqual([
      ["o", null],
      ["a", "away"],
    ]);
    expect(week.clashes).toBe(0);
    expect(week.lessonCount).toBe(
      buildWeek(SLOTS, "2026-11-23", CAL, NOW).lessonCount - 2,
    );
  });

  it("shows moved meetings on their new date with unique keys", () => {
    const week = buildWeek(SLOTS, "2026-11-23", CAL, NOW, [TO_THU]);
    expect(statusAt(week, "2026-11-26", "09:00")).toEqual([["a", "moved"]]);
    expect(statusAt(week, "2026-11-26", "13:00")).toEqual([["b", "moved"]]);
    const keys = week.days.flatMap((d) =>
      week.rows.flatMap((r) =>
        week.at(d.date, r.start).map((c) => `${d.date}|${c.key}`),
      ),
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("adds a Sunday or a Saturday column only for a session moved there", () => {
    const sun = buildWeek(SLOTS, "2026-11-23", CAL, NOW, [
      change({ ...TO_THU, newDate: "2026-11-29" }),
    ]);
    expect(sun.days.map((d) => d.key)).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sun",
    ]);
    // A day holding a moved lesson doesn't say "No classes".
    expect(sun.days[5].off).toBeNull();
    const sat = buildWeek(SLOTS, "2026-11-23", CAL, NOW, [
      change({ ...TO_THU, newDate: "2026-11-28" }),
    ]);
    expect(sat.days.map((d) => d.key)).toEqual([
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
    ]);
    expect(buildWeek(SLOTS, "2026-11-23", CAL, NOW, [TBD]).days).toHaveLength(
      5,
    );
  });

  it("shows a session moved onto a day off or past the block's end", () => {
    const holiday = change({
      originalDate: "2026-10-21",
      newDate: "2026-10-19",
    });
    const week = buildWeek(SLOTS, "2026-10-19", CAL, NOW, [holiday]);
    expect(week.days[0].off?.kind).toBe("nonSchool");
    expect(statusAt(week, "2026-10-19", "09:00")).toEqual([["a", "moved"]]);
    const late = change({ originalDate: "2026-12-16", newDate: "2026-12-22" });
    const after = buildWeek(
      SLOTS,
      "2026-12-21",
      withMovedSessions(CAL, [late]),
      NOW,
      [late],
    );
    expect(after.days[1].off).toBeNull();
    expect(after.days[2].off?.kind).toBe("outside");
    expect(statusAt(after, "2026-12-22", "09:00")).toEqual([["a", "moved"]]);
    expect(after.atEnd).toBe(true);
  });

  it("never doubles a lesson the slot already has that day", () => {
    const added = change({ id: "add", kind: "added", newDate: "2026-11-25" });
    const week = buildWeek(SLOTS, "2026-11-23", CAL, NOW, [added]);
    expect(statusAt(week, "2026-11-25", "09:00")).toEqual([["a", null]]);
  });
});

describe("how far the week arrows go", () => {
  const late = change({ originalDate: "2026-12-16", newDate: "2027-01-06" });

  it("reaches the latest session moved past the end, while its days stay outside the terms", () => {
    const cal = withMovedSessions(CAL, [TO_THU, late]);
    expect(cal.movedUntil).toBe("2027-01-06");
    expect(cal.bounds).toEqual(CAL.bounds);
    expect(lastScheduleDate(cal)).toBe("2027-01-06");
    expect(clampWeek("2027-02-01", cal)).toBe("2027-01-04");
    expect(clampWeek("2027-02-01", CAL)).toBe("2026-12-14");
  });

  it("leaves the calendar alone when nothing runs past the end", () => {
    expect(withMovedSessions(CAL, [TO_THU, TBD])).toBe(CAL);
  });

  it("reads a past-the-end week's slots for the moved session's term", () => {
    expect(weekTermIds([], "2027-01-04", [late, TBD])).toEqual(["t1"]);
    expect(weekTermIds(["t1"], "2026-11-23", [TO_THU])).toEqual(["t1"]);
    expect(weekTermIds([], "2027-01-11", [late])).toEqual([]);
  });
});

function card(status: CellStatus | null) {
  return renderToStaticMarkup(
    createElement(LessonCard, {
      cell: {
        key: "a",
        slot: MON_WED,
        status,
        end: "10:00",
        now: false,
        clash: false,
      },
      start: "09:00",
      rowEnd: "10:00",
      viewBy: "class",
      showClash: true,
      showTermName: false,
    }),
  );
}

describe("a lesson card with a session change", () => {
  it("mutes a postponed lesson and gives its status and reason, in words", () => {
    const html = card({ kind: "away", change: TBD });
    expect(html).toContain("bg-gray-50");
    expect(html).toContain("Postponed · new date");
    expect(html).toContain('<span class="sr-only">to be determined</span>');
    expect(html).toContain('title="Trip"');
    expect(html).toContain('class="mt-0.5 truncate text-xs italic"');
    expect(html).toContain(
      'aria-label="Maths, postponed, new date to be determined, reason: Trip, 9:00 AM',
    );
    expect(html).toContain('aria-hidden="true"');
  });

  it("names the new date, or says cancelled", () => {
    expect(card({ kind: "away", change: TO_THU })).toContain(
      "Postponed · moved to Nov 26",
    );
    expect(
      card({
        kind: "away",
        change: change({ kind: "cancelled", originalDate: "2026-11-23" }),
      }),
    ).toContain(">Cancelled<");
  });

  it("says where a moved or added lesson came from, in the subject's colours", () => {
    const moved = card({ kind: "moved", change: TO_THU });
    expect(moved).toContain("Moved from Nov 23");
    expect(moved).toContain("moved from Nov 23");
    expect(moved).not.toContain("bg-gray-50");
    expect(
      card({
        kind: "added",
        change: change({ kind: "added", newDate: "2026-11-27" }),
      }),
    ).toContain("Added");
  });

  it("shows nothing new for a lesson as the timetable stands", () => {
    const html = card(null);
    expect(html).not.toContain("Postponed");
    expect(html).not.toContain("Moved from");
  });
});

describe("pre-PR review fixes", () => {
  const cancelledWed = change({
    id: "wed",
    kind: "cancelled",
    originalDate: "2026-11-25",
  });

  it("keeps the greyed cards of a week whose every lesson is taken away", () => {
    const week = buildWeek([MON_WED], "2026-11-23", CAL, NOW, [
      TBD,
      cancelledWed,
    ]);
    expect(week.lessonCount).toBe(0);
    expect(week.cardCount).toBe(2);
  });

  it("puts the day chips' dot only on days with a lesson that takes place", () => {
    const week = buildWeek([MON_WED], "2026-11-23", CAL, NOW, [cancelledWed]);
    expect([...datesWithClasses(week)]).toEqual(["2026-11-23"]);
  });

  it("reads students', parents' and a class's changes by class, and a teacher's week by term", () => {
    const hook = flat(changesHookRaw);
    expect(hook).toContain(
      flat("useSessionChanges(iid, byClass ? [] : termIds)"),
    );
    expect(hook).toContain(flat("useClassSessionChanges(iid, classIds)"));
    const queries = flat(changesQueryRaw);
    expect(queries).toContain(
      flat('fetchSessionDocs(institutionId as string, "classId", ids)'),
    );
    expect(queries).toContain(
      flat('fetchSessionDocs(institutionId as string, "termId", ids)'),
    );
  });

  it("keeps only the calendar's terms before the arrows and the week use the changes", () => {
    // The filter lives in useShownChanges (hooks/useClassTerms.ts), with the current-term filter (SC-C3b).
    expect(flat(classTermsRaw)).toContain(
      flat("read.filter((c) => terms.has(c.termId))"),
    );
    const hook = flat(changesHookRaw);
    const filter = hook.indexOf(flat("useShownChanges(read, termIds)"));
    expect(filter).toBeGreaterThan(-1);
    expect(
      hook.indexOf(flat("withMovedSessions(calendar, changes)")),
    ).toBeGreaterThan(filter);
  });
});
