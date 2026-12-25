import { describe, expect, it } from "vitest";
import {
  dateWarnings,
  dateWarningText,
  planSessionDays,
  type PlanTermDays,
} from "../lessonPlanDates";
import {
  outdatedReasons,
  planSubjectEnd,
  recentlyEndedTermIds,
} from "../lessonPlanOutdated";
import {
  generateGradeTrackingPeriods,
  periodFilterRange,
} from "../gradeTrackingPeriods";
import { buildAssignments, computeTracking } from "../gradeEntryTracking";
import type { SessionChange, SubjectEnd } from "../sessions";
import { flat } from "./sourceText";
import timingRaw from "../../scenes/(dashboard)/lesson-plans/edit/usePlanTiming.ts?raw";
import editorRaw from "../../scenes/(dashboard)/lesson-plans/edit/useLessonPlanEditor.ts?raw";
import outdatedRaw from "../../hooks/useLessonPlanOutdated.ts?raw";
import queryRaw from "../sessionChangesQuery.ts?raw";
import trackingRaw from "../../scenes/(dashboard)/admin/grade-entry-tracking/index.tsx?raw";

// Session changes PR SC-D3 (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md section 7, SC28): lesson-plan date
// warnings take the term's session changes, the "term ended" flag waits for a run-past subject's last session, and
// grade-entry tracking counts dates after the term's end in its last period.

const change = (over: Partial<SessionChange>): SessionChange => ({
  id: "x",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "cancelled",
  originalDate: "2026-12-08",
  newDate: null,
  reason: "Trip",
  ...over,
});

// Block A: Tuesdays and Thursdays, 5 Oct–18 Dec 2026, a break 19–23 Oct.
const block: PlanTermDays = {
  start: "2026-10-05",
  end: "2026-12-18",
  schoolWeekDays: [2, 4],
  nonSchool: [
    { start: "2026-10-19", end: "2026-10-23", reason: "Mid-term break" },
  ],
};
const tuesdaySlot = { days: ["tue" as const], duration: 45 };
const classes = [
  { id: "c1", name: "1A" },
  { id: "c2", name: "1B" },
];

describe("lesson-plan date warnings with session changes (L5)", () => {
  const sessions = planSessionDays(
    [
      change({ kind: "postponed", newDate: "2027-01-12" }), // moved past the block's end
      change({ kind: "added", originalDate: undefined, newDate: "2026-12-12" }), // a Saturday
      change({ classId: "c2", kind: "postponed", newDate: null }), // 1B: TBD
      change({ subjectId: "s9", newDate: null, originalDate: "2026-12-10" }), // another subject
      change({ classId: "c9", originalDate: "2026-12-10" }), // a class not on the plan
    ],
    "s1",
    classes,
  );

  it("counts a moved or added date as a session: no outside, meeting-day or slot warning", () => {
    expect(dateWarnings("2027-01-12", block, [tuesdaySlot], sessions)).toEqual(
      [],
    );
    expect(dateWarnings("2026-12-12", block, [tuesdaySlot], sessions)).toEqual(
      [],
    );
    // Without the changes the same dates warn, as before.
    expect(dateWarnings("2027-01-12", block, [tuesdaySlot])).toEqual([
      { kind: "outside" },
    ]);
    expect(dateWarnings("2026-12-12", block, [tuesdaySlot])).toEqual([
      { kind: "notMeeting" },
      { kind: "notSlotDay" },
    ]);
  });

  it("still warns on a day off for a held date", () => {
    const onBreak = planSessionDays(
      [
        change({
          kind: "added",
          originalDate: undefined,
          newDate: "2026-10-20",
        }),
      ],
      "s1",
      classes,
    );
    expect(dateWarnings("2026-10-20", block, [], onBreak)).toEqual([
      expect.objectContaining({ kind: "nonSchool" }),
    ]);
  });

  it("warns on a date taken away, once per class, naming it", () => {
    const warnings = dateWarnings("2026-12-08", block, [], sessions);
    expect(warnings).toEqual([
      {
        kind: "changed",
        className: "1A",
        change: "postponed",
        newDate: "2027-01-12",
      },
      { kind: "changed", className: "1B", change: "postponed", newDate: null },
    ]);
    expect(warnings.map((w) => dateWarningText(w, "Time block"))).toEqual([
      "1A's session on this date was moved to 12 Jan 2027.",
      "1B's session on this date was postponed; its new date is to be determined.",
    ]);
    const cancelled = planSessionDays([change({})], "s1", classes);
    expect(
      dateWarnings("2026-12-08", block, [], cancelled).map((w) =>
        dateWarningText(w, "Term"),
      ),
    ).toEqual(["1A's session on this date was cancelled."]);
  });

  it("keeps only the plan's subject and chosen classes", () => {
    expect(dateWarnings("2026-12-10", block, [], sessions)).toEqual([]);
    expect(
      planSessionDays([change({})], "s1", [{ id: "c1", name: "" }]).changed.get(
        "2026-12-08",
      )?.[0].className,
    ).toBe("a class");
  });
});

describe("the outdated flag waits for the latest subject end", () => {
  const term = {
    id: "t1",
    startDate: "2026-10-05",
    endDate: "2026-12-18",
    status: "active",
  };
  const ends: SubjectEnd[] = [
    {
      id: "a",
      subjectId: "s1",
      classId: "c1",
      termId: "t1",
      endDate: "2027-01-12",
      changeId: "x",
    },
    {
      id: "b",
      subjectId: "s1",
      classId: "c2",
      termId: "t1",
      endDate: "2027-01-26",
      changeId: "y",
    },
    {
      id: "c",
      subjectId: "s2",
      classId: "c1",
      termId: "t1",
      endDate: "2027-03-01",
      changeId: "z",
    },
  ];
  const plan = {
    termId: "t1",
    subjectId: "s1",
    classIds: ["c1", "c2"],
    updatedAt: { toMillis: () => Date.parse("2026-12-20T12:00:00Z") },
  };
  const ctx = (today: string) => ({
    term,
    templateVersion: 0,
    templateUpdatedAt: 0,
    today,
    now: Date.parse(`${today}T12:00:00Z`),
    yearStart: "2026-10-05",
    subjectEnds: ends,
  });

  it("uses the latest end of the plan's term, subject and classes", () => {
    expect(planSubjectEnd(plan, ends)).toBe("2027-01-26");
    expect(planSubjectEnd({ ...plan, classIds: ["c1"] }, ends)).toBe(
      "2027-01-12",
    );
    expect(planSubjectEnd({ ...plan, subjectId: "s3" }, ends)).toBeNull();
    expect(planSubjectEnd({ ...plan, termId: "t2" }, ends)).toBeNull();
  });

  it("isn't 'term ended' until that end has passed", () => {
    expect(outdatedReasons(plan, ctx("2027-01-20"))).toEqual([]);
    expect(outdatedReasons(plan, ctx("2027-01-26"))).toEqual([]);
    expect(outdatedReasons(plan, ctx("2027-01-27"))).toEqual(["term-ended"]);
    // One class only: its own, earlier end.
    expect(
      outdatedReasons({ ...plan, classIds: ["c1"] }, ctx("2027-01-20")),
    ).toEqual(["term-ended"]);
    // No subject ends (a standard calendar): as before.
    expect(
      outdatedReasons(plan, { ...ctx("2027-01-20"), subjectEnds: undefined }),
    ).toEqual(["term-ended"]);
  });

  it("reads only the ends of blocks that ended in the last 120 days", () => {
    const today = "2027-01-20";
    const terms = [
      { id: "ended10", endDate: "2027-01-10" },
      { id: "ended120", endDate: "2026-09-22" },
      { id: "ended121", endDate: "2026-09-21" },
      { id: "endsToday", endDate: "2027-01-20" },
      { id: "running", endDate: "2027-03-26" },
      { id: "noDates" },
    ];
    expect(recentlyEndedTermIds(terms, today)).toEqual(["ended10", "ended120"]);
    expect(recentlyEndedTermIds([], today)).toEqual([]);
    const many = Array.from({ length: 35 }, (_, i) => ({
      id: `t${i}`,
      endDate: `2027-01-${String((i % 19) + 1).padStart(2, "0")}`,
    }));
    const picked = recentlyEndedTermIds(many, today);
    expect(picked).toHaveLength(30);
    expect(picked[0]).toBe("t18");
  });
});

describe("grade-entry tracking counts dates after the term in its last period (SC28)", () => {
  const term = { startDate: "2026-10-05", endDate: "2026-12-18" };
  const periods = generateGradeTrackingPeriods(term, "monthly");
  const assignments = buildAssignments(
    [
      {
        teacherId: "t1",
        teacherName: "Alice",
        subjectId: "math",
        subjectName: "Math",
        classId: "9a",
        className: "9A",
      },
    ],
    [],
  );
  const rosters = new Map([["9a", 1]]);
  const results = [
    {
      subjectId: "math",
      classId: "9a",
      studentId: "s1",
      assessmentName: "Dec quiz",
      date: "2026-12-10",
    },
    {
      subjectId: "math",
      classId: "9a",
      studentId: "s1",
      assessmentName: "Run-past test",
      date: "2027-01-12",
    },
  ];
  const feedback = [
    {
      subjectId: "math",
      classId: "9a",
      studentId: "s1",
      createdAt: "2027-01-14T15:00:00Z",
    },
  ];
  const columnsIn = (key: string | null) => {
    const period = periods.find((p) => p.key === key);
    return computeTracking(assignments, results, rosters, feedback, {
      periodRange: period ? periodFilterRange(periods, period) : undefined,
    }).markBooks[0];
  };

  it("opens only the last period's end; labels and dates stay", () => {
    expect(periods.map((p) => p.label)).toEqual(["OCT", "NOV", "DEC"]);
    expect(periodFilterRange(periods, periods[2])).toEqual({
      startDate: "2026-12-01",
      endDate: "9999-12-31",
    });
    expect(periodFilterRange(periods, periods[1])).toEqual({
      startDate: "2026-11-01",
      endDate: "2026-11-30",
    });
    expect(periods[2].endDate).toBe("2026-12-31");
  });

  it("puts a result and a comment dated after the term in the last period only", () => {
    expect(columnsIn("2").columns).toBe(2);
    expect(columnsIn("1").columns).toBe(0);
    expect(columnsIn(null).columns).toBe(2);
  });
});

describe("SC-D3 wiring", () => {
  it("feeds the term's session changes and the class names to the editor's warnings", () => {
    const timing = flat(timingRaw);
    expect(timing).toContain(flat(`useSessionChanges(`));
    expect(timing).toContain(flat(`dateWarnings(iso, term, chosen, sessions)`));
    expect(flat(editorRaw)).toContain(
      flat(
        `usePlanTiming(values, { start: term?.startDate, end: term?.endDate }, saved, options.classes)`,
      ),
    );
  });

  it("reads recent blocks' subject ends for the outdated flag in custom mode only", () => {
    const hook = flat(outdatedRaw);
    expect(hook).toContain(
      flat(
        `useSubjectEnds(institutionId, recentlyEnded, institution?.calendarMode === "custom")`,
      ),
    );
    expect(hook).toContain(
      flat(
        `recentlyEndedTermIds((terms ?? []) as OutdatedTerm[], todayIso(new Date()))`,
      ),
    );
    expect(flat(queryRaw)).toContain(flat(`where("termId", "in", ids)`));
    expect(flat(queryRaw)).toContain(
      flat(
        `read && !!institutionId && institutionId !== "*" && ids.length > 0`,
      ),
    );
    expect(hook).toContain("yearStart, subjectEnds})");
  });

  it("filters grade-entry periods with the open last period", () => {
    expect(flat(trackingRaw)).toContain(
      flat(
        `periodRange: selectedPeriod ? periodFilterRange(periods, selectedPeriod) : undefined`,
      ),
    );
  });
});
