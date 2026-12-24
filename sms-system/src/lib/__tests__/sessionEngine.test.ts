import { describe, expect, it } from "vitest";
import {
  dayOffSessionsFor,
  isPatternDate,
  mayMeetOn,
  sessionDatesFor,
  subjectEnd,
  tbdSessions,
  type SessionCalendar,
  type SessionChange,
} from "../sessions";
import type {
  NonSchoolDayDocument,
  SubjectDocument,
} from "@/types/institution";

// The session engine (SESSION_CHANGES_SPEC.md section 4, test plan section 15).

type Subject = Pick<
  SubjectDocument,
  "frequency" | "sessionDayOfWeek" | "customFrequencyDays" | "fortnightlyOffset"
> & {
  id: string;
};

const subject = (over: Partial<Subject> = {}): Subject => ({
  id: "s1",
  frequency: "weekly",
  sessionDayOfWeek: [1], // Mondays
  ...over,
});

const holiday = (date: string): NonSchoolDayDocument =>
  ({
    type: "single",
    date,
    reason: "Holiday",
    isActive: true,
  }) as NonSchoolDayDocument;

// 2026-10-05 is a Monday; 2026-12-18 a Friday.
const calendar = (over: Partial<SessionCalendar> = {}): SessionCalendar => ({
  termStart: "2026-10-05",
  termEnd: "2026-12-18",
  schoolWeekDays: [1, 2, 3, 4, 5],
  nonSchoolDays: [],
  ...over,
});

let n = 0;
const change = (over: Partial<SessionChange>): SessionChange => ({
  id: `sc${++n}`,
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  newDate: null,
  reason: "Reason",
  ...over,
});

const datesOf = (
  changes: SessionChange[],
  from = "2026-11-30",
  to = "2027-01-31",
  s = subject(),
  cal = calendar(),
) =>
  sessionDatesFor(s, "c1", cal, changes, from, to).map(
    (d) => `${d.date}:${d.origin}`,
  );

describe("sessionDatesFor: the pattern", () => {
  it("gives the weekly days inside the range", () => {
    expect(datesOf([], "2026-11-30", "2026-12-13")).toEqual([
      "2026-11-30:pattern",
      "2026-12-07:pattern",
    ]);
  });

  it("gives a fortnight from the term start (offset 0 and 1)", () => {
    const range = ["2026-10-05", "2026-10-25"] as const;
    expect(
      datesOf([], ...range, subject({ frequency: "fortnightly" })),
    ).toEqual(["2026-10-05:pattern", "2026-10-19:pattern"]);
    expect(
      datesOf(
        [],
        ...range,
        subject({ frequency: "fortnightly", fortnightlyOffset: 1 }),
      ),
    ).toEqual(["2026-10-12:pattern"]);
  });

  it("gives custom dates on school days only", () => {
    const s = subject({
      frequency: "custom",
      customFrequencyDays: ["2026-10-06", "2026-10-10", "2026-10-14"],
    });
    expect(datesOf([], "2026-10-05", "2026-10-31", s)).toEqual([
      "2026-10-06:pattern",
      "2026-10-14:pattern",
    ]);
  });

  it("stops at the term’s start and end", () => {
    const cal = calendar({ termStart: "2026-10-06", termEnd: "2026-12-11" });
    // The week of the term's end: Monday 14 Dec is after it.
    expect(datesOf([], "2026-12-07", "2026-12-20", subject(), cal)).toEqual([
      "2026-12-07:pattern",
    ]);
    // The week of the term's start: Monday 5 Oct is before it.
    expect(datesOf([], "2026-10-05", "2026-10-11", subject(), cal)).toEqual([]);
  });

  it("leaves out days off", () => {
    expect(
      datesOf(
        [],
        "2026-11-30",
        "2026-12-13",
        subject(),
        calendar({ nonSchoolDays: [holiday("2026-12-07")] }),
      ),
    ).toEqual(["2026-11-30:pattern"]);
  });
});

describe("sessionDatesFor: changes", () => {
  it("moves a session later, past the block’s end", () => {
    expect(
      datesOf([change({ originalDate: "2026-12-14", newDate: "2027-01-11" })]),
    ).toEqual(["2026-11-30:pattern", "2026-12-07:pattern", "2027-01-11:moved"]);
  });

  it("moves a session earlier, onto a day that is not a week day", () => {
    expect(
      datesOf(
        [change({ originalDate: "2026-12-07", newDate: "2026-12-05" })],
        "2026-11-30",
        "2026-12-13",
      ),
    ).toEqual(["2026-11-30:pattern", "2026-12-05:moved"]);
  });

  it("moves a session twice (the second move edits the same change)", () => {
    const moved = change({ originalDate: "2026-12-14", newDate: "2026-12-16" });
    const again = { ...moved, newDate: "2027-01-12" };
    expect(datesOf([moved])).toContain("2026-12-16:moved");
    expect(datesOf([again])).not.toContain("2026-12-16:moved");
    expect(datesOf([again])).toContain("2027-01-12:moved");
  });

  it("takes away a TBD postponement and a cancellation, and adds nothing for them", () => {
    expect(
      datesOf(
        [
          change({ originalDate: "2026-11-30" }),
          change({ kind: "cancelled", originalDate: "2026-12-07" }),
        ],
        "2026-11-30",
        "2026-12-13",
      ),
    ).toEqual([]);
  });

  it("adds a session on a Sunday", () => {
    expect(
      datesOf(
        [change({ kind: "added", newDate: "2026-12-13" })],
        "2026-12-07",
        "2026-12-13",
      ),
    ).toEqual(["2026-12-07:pattern", "2026-12-13:added"]);
  });

  it("keeps the change object on moved and added dates", () => {
    const c = change({ kind: "added", newDate: "2026-12-09" });
    expect(
      sessionDatesFor(
        subject(),
        "c1",
        calendar(),
        [c],
        "2026-12-09",
        "2026-12-09",
      ),
    ).toEqual([{ date: "2026-12-09", origin: "added", change: c }]);
  });

  it("ignores a change whose date the pattern no longer gives", () => {
    // Tuesday 1 Dec was a session before the subject moved to Mondays.
    expect(
      datesOf([change({ originalDate: "2026-12-01", newDate: "2027-01-05" })]),
    ).toEqual([
      "2026-11-30:pattern",
      "2026-12-07:pattern",
      "2026-12-14:pattern",
    ]);
  });

  it("skips other subjects and classes, subject-end docs and unknown kinds", () => {
    const others = [
      change({ subjectId: "s2", originalDate: "2026-11-30" }),
      change({ classId: "c2", originalDate: "2026-11-30" }),
      {
        ...change({ newDate: "2027-01-11" }),
        kind: "end",
      } as unknown as SessionChange,
    ];
    expect(datesOf(others, "2026-11-30", "2027-01-31")).toEqual([
      "2026-11-30:pattern",
      "2026-12-07:pattern",
      "2026-12-14:pattern",
    ]);
  });

  it("shows a moved-to date only inside the range asked for", () => {
    expect(
      datesOf(
        [change({ originalDate: "2026-12-14", newDate: "2027-01-11" })],
        "2026-12-07",
        "2026-12-20",
      ),
    ).toEqual(["2026-12-07:pattern"]);
  });
});

describe("the other engine functions", () => {
  it("isPatternDate needs the term’s dates and the pattern", () => {
    expect(isPatternDate("2026-12-14", subject(), calendar())).toBe(true);
    expect(isPatternDate("2026-12-21", subject(), calendar())).toBe(false);
    expect(isPatternDate("2026-12-15", subject(), calendar())).toBe(false);
  });

  it("mayMeetOn checks the weekly days or custom dates only", () => {
    expect(
      mayMeetOn(
        subject({ frequency: "fortnightly", fortnightlyOffset: 1 }),
        "2026-10-05",
      ),
    ).toBe(true);
    expect(mayMeetOn(subject(), "2026-10-06")).toBe(false);
    expect(
      mayMeetOn(
        subject({ frequency: "custom", customFrequencyDays: ["2026-10-06"] }),
        "2026-10-06",
      ),
    ).toBe(true);
  });

  it("dayOffSessionsFor lists the pattern dates a day off takes, inside the term", () => {
    const cal = calendar({
      termEnd: "2026-12-11",
      nonSchoolDays: [holiday("2026-12-07"), holiday("2026-12-14")],
    });
    expect(
      dayOffSessionsFor(subject(), cal, "2026-11-30", "2026-12-20").map(
        (d) => d.date,
      ),
    ).toEqual(["2026-12-07"]);
  });

  it("subjectEnd is the latest moved-to or added date in custom mode only", () => {
    const changes = [
      change({ originalDate: "2026-12-14", newDate: "2027-01-11" }),
      change({ kind: "added", newDate: "2027-01-18" }),
      change({ originalDate: "2026-12-07" }),
      change({ kind: "cancelled", originalDate: "2026-11-30" }),
    ];
    expect(subjectEnd("2026-12-18", changes, "custom")).toBe("2027-01-18");
    expect(subjectEnd("2026-12-18", changes, "academic_year")).toBe(
      "2026-12-18",
    );
    expect(subjectEnd("2026-12-18", [], "custom")).toBe("2026-12-18");
  });

  it("tbdSessions lists postponements with no date", () => {
    const tbd = change({ originalDate: "2026-12-07" });
    expect(
      tbdSessions([
        tbd,
        change({ originalDate: "2026-12-14", newDate: "2027-01-11" }),
        change({ kind: "cancelled", originalDate: "2026-11-30" }),
      ]),
    ).toEqual([tbd]);
  });
});
