import { describe, expect, it } from "vitest";
import {
  addedChangeId,
  changeId,
  mayChangeSessions,
  planSessionSave,
  subjectEndId,
  type PlanInput,
  type SessionCalendar,
  type SessionChange,
  type SessionPlan,
  type SubjectEnd,
} from "../sessions";
import type { NonSchoolDayDocument } from "@/types/institution";

// The Change session planner (SESSION_CHANGES_SPEC.md sections 5 and 9.1, PR SC-C2): what one save writes, the
// refusals that need no reads, and the subject-end doc as a run-past session grows, shrinks and goes.

const calendar: SessionCalendar = {
  termStart: "2026-10-05", // a Monday
  termEnd: "2026-12-11", // a Friday
  schoolWeekDays: [1, 2, 3, 4, 5],
  nonSchoolDays: [
    {
      type: "single",
      date: "2026-10-21",
      reason: "Mid-term",
      isActive: true,
    } as NonSchoolDayDocument,
  ],
};
const subject = {
  id: "s1",
  frequency: "weekly" as const,
  sessionDayOfWeek: [1],
}; // Mondays

const change = (over: Partial<SessionChange>): SessionChange => ({
  id: changeId("s1", "c1", "2026-10-12"),
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-10-12",
  newDate: "2026-10-13",
  reason: "Trip",
  ...over,
});

const input = (over: Partial<PlanInput>): PlanInput => ({
  subject,
  classId: "c1",
  termId: "t1",
  calendar,
  calendarMode: "custom",
  changes: [],
  ends: [],
  sessions: [{ date: "2026-10-12" }],
  action: { kind: "tbd" },
  reason: "Teacher away",
  ...over,
});

function ok(p: PlanInput): SessionPlan {
  const plan = planSessionSave(p);
  if ("error" in plan) throw new Error(plan.error);
  return plan;
}
const err = (p: PlanInput) => (planSessionSave(p) as { error?: string }).error;

describe("ids", () => {
  it("are shaped like the rules check them", () => {
    expect(changeId("s1", "c1", "2026-10-12")).toBe("sc_s1_c1_2026-10-12");
    expect(addedChangeId("s1", "c1", "2026-10-14")).toBe(
      "sc_s1_c1_add_2026-10-14",
    );
    expect(subjectEndId("s1", "c1", "t1")).toBe("se_s1_c1_t1");
  });
});

describe("who may change sessions (SC2)", () => {
  it.each([
    ["super_admin", [], true],
    ["institution_admin", [], true],
    ["regular_teacher", ["u1"], true],
    ["senior_teacher", ["u1"], true],
    ["regular_teacher", ["u2"], false],
    ["senior_teacher", [], false],
    ["spectator", ["u1"], false],
    ["student", ["u1"], false],
    ["parent", ["u1"], false],
  ])("%s with teacherIds %j: %s", (role, ids, expected) => {
    expect(mayChangeSessions(role, "u1", ids)).toBe(expected);
  });
  it("needs someone signed in", () => {
    expect(mayChangeSessions("institution_admin", undefined, [])).toBe(false);
  });
});

describe("planning one session", () => {
  it("postpones a pattern date to TBD", () => {
    const plan = ok(input({}));
    expect(plan.writes).toEqual([
      {
        op: "create",
        id: "sc_s1_c1_2026-10-12",
        fields: {
          subjectId: "s1",
          classId: "c1",
          termId: "t1",
          reason: "Teacher away",
          kind: "postponed",
          originalDate: "2026-10-12",
          newDate: null,
        },
      },
    ]);
    expect(plan.end).toBeNull();
    expect(plan.audits).toEqual([
      {
        before: undefined,
        after: plan.writes[0].op === "create" && plan.writes[0].fields,
      },
    ]);
  });

  it("moves a pattern date, with a time when one is set", () => {
    const plan = ok(
      input({
        action: { kind: "move", newDates: { "2026-10-12": "2026-10-14" } },
        time: { startTime: "14:00", duration: 60 },
      }),
    );
    expect(plan.writes[0]).toMatchObject({
      op: "create",
      fields: {
        kind: "postponed",
        newDate: "2026-10-14",
        startTime: "14:00",
        duration: 60,
      },
    });
  });

  it("cancels, with no time", () => {
    const plan = ok(
      input({
        action: { kind: "cancel" },
        time: { startTime: "14:00", duration: 60 },
      }),
    );
    const w = plan.writes[0] as { fields: Record<string, unknown> };
    expect(w.fields).toMatchObject({ kind: "cancelled", newDate: null });
    expect(w.fields).not.toHaveProperty("startTime");
  });

  it("switches a postponed change to cancelled as an update (SC22)", () => {
    const before = change({});
    const plan = ok(
      input({
        sessions: [{ date: "2026-10-13", change: before }],
        action: { kind: "cancel" },
      }),
    );
    expect(plan.writes).toEqual([
      expect.objectContaining({ op: "update", id: before.id, before }),
    ]);
  });

  it("undoes a change by deleting it", () => {
    const before = change({});
    const plan = ok(
      input({
        changes: [before],
        sessions: [{ date: "2026-10-13", change: before }],
        action: { kind: "undo" },
      }),
    );
    expect(plan.writes).toEqual([{ op: "delete", id: before.id, before }]);
    expect(plan.audits).toEqual([{ before, after: null }]);
  });

  it("adds a session, which needs a time", () => {
    expect(
      err(
        input({ sessions: [], action: { kind: "add", newDate: "2026-10-14" } }),
      ),
    ).toMatch(/start time/);
    const plan = ok(
      input({
        sessions: [],
        action: { kind: "add", newDate: "2026-10-14" },
        time: { startTime: "15:00", duration: 45 },
      }),
    );
    expect(plan.writes).toEqual([
      expect.objectContaining({
        op: "create",
        id: "sc_s1_c1_add_2026-10-14",
        fields: expect.objectContaining({
          kind: "added",
          newDate: "2026-10-14",
        }),
      }),
    ]);
  });

  it("moves an added session by deleting it and creating another", () => {
    const before = change({
      id: addedChangeId("s1", "c1", "2026-10-14"),
      kind: "added",
      originalDate: undefined,
      newDate: "2026-10-14",
    });
    const plan = ok(
      input({
        changes: [before],
        sessions: [{ date: "2026-10-14", change: before }],
        action: { kind: "move", newDates: { "2026-10-14": "2026-10-15" } },
      }),
    );
    expect(plan.writes.map((w) => [w.op, w.id])).toEqual([
      ["delete", "sc_s1_c1_add_2026-10-14"],
      ["create", "sc_s1_c1_add_2026-10-15"],
    ]);
    expect(plan.audits).toHaveLength(1);
  });

  it("doesn't cancel or postpone an added session to TBD", () => {
    const before = change({
      id: addedChangeId("s1", "c1", "2026-10-14"),
      kind: "added",
      originalDate: undefined,
      newDate: "2026-10-14",
    });
    expect(
      err(
        input({
          sessions: [{ date: "2026-10-14", change: before }],
          action: { kind: "cancel" },
        }),
      ),
    ).toMatch(/moved or undone/);
  });
});

describe("refusals", () => {
  const move = (to: string, over: Partial<PlanInput> = {}) =>
    err(
      input({
        action: { kind: "move", newDates: { "2026-10-12": to } },
        ...over,
      }),
    );

  it.each([
    ["no reason", { reason: "  " }, /reason/],
    ["a reason over 200 characters", { reason: "x".repeat(201) }, /200/],
    ["no session", { sessions: [] }, /at least one/],
    [
      "seven sessions",
      {
        sessions: Array.from({ length: 7 }, (_, i) => ({
          date: `2026-11-${String(2 + i).padStart(2, "0")}`,
        })),
      },
      /at most 6/,
    ],
    [
      "a start time off the 15-minute steps",
      {
        action: { kind: "move", newDates: { "2026-10-12": "2026-10-14" } },
        time: { startTime: "14:10", duration: 60 },
      },
      /15-minute/,
    ],
    [
      "a length over 8 hours",
      {
        action: { kind: "move", newDates: { "2026-10-12": "2026-10-14" } },
        time: { startTime: "14:00", duration: 495 },
      },
      /8 hours/,
    ],
  ] as const)("%s", (_, over, message) => {
    expect(err(input(over as Partial<PlanInput>))).toMatch(message);
  });

  it("refuses a date before the block's start", () => {
    expect(move("2026-10-02")).toMatch(/before the block starts/);
  });
  it("allows 120 days past a custom block's end and refuses 121 (SC18)", () => {
    expect(move("2027-04-10")).toBeUndefined();
    expect(move("2027-04-11")).toMatch(/more than 120 days/);
  });
  it("refuses a date past the term's end in standard mode", () => {
    expect(move("2026-12-14", { calendarMode: "academic_year" })).toMatch(
      /after the term ends/,
    );
  });
  it("refuses a date that is already a session, and the session's own date", () => {
    expect(move("2026-10-19")).toMatch(/already a session/);
    expect(move("2026-10-12")).toMatch(/own date/);
  });
  it("refuses a date another change already moved a session to", () => {
    expect(
      move("2026-10-13", {
        changes: [
          change({
            id: changeId("s1", "c1", "2026-10-26"),
            originalDate: "2026-10-26",
          }),
        ],
      }),
    ).toMatch(/already a session/);
  });
  it("allows a pattern date whose own session was moved away", () => {
    expect(
      move("2026-10-19", {
        changes: [
          change({
            id: changeId("s1", "c1", "2026-10-19"),
            originalDate: "2026-10-19",
            newDate: null,
          }),
        ],
      }),
    ).toBeUndefined();
  });
  it("refuses two sessions moved to the same date", () => {
    const sessions = [{ date: "2026-10-12" }, { date: "2026-10-19" }];
    expect(
      err(
        input({
          sessions,
          action: {
            kind: "move",
            newDates: {
              "2026-10-12": "2026-10-14",
              "2026-10-19": "2026-10-14",
            },
          },
        }),
      ),
    ).toMatch(/different/);
  });
});

describe("undo and add checks (pre-PR review)", () => {
  // 12 Oct is postponed to TBD, and 19 Oct's session is moved onto the free 12 Oct.
  const away = change({ newDate: null });
  const movedOnto = change({
    id: changeId("s1", "c1", "2026-10-19"),
    originalDate: "2026-10-19",
    newDate: "2026-10-12",
  });
  const undo = (changes: SessionChange[]) =>
    err(
      input({
        changes,
        sessions: [{ date: "2026-10-12", change: away }],
        action: { kind: "undo" },
        reason: "Undone",
      }),
    );

  it("refuses an undo while another session now falls on the original date", () => {
    expect(undo([away, movedOnto])).toMatch(
      /12 Oct 2026 now holds another session/,
    );
  });
  it("refuses it for a session added on that date too", () => {
    const added = change({
      id: addedChangeId("s1", "c1", "2026-10-12"),
      kind: "added",
      originalDate: undefined,
      newDate: "2026-10-12",
    });
    expect(undo([away, added])).toMatch(/now holds another session/);
  });
  it("allows the undo once the other session is elsewhere or cancelled", () => {
    expect(undo([away])).toBeUndefined();
    expect(
      undo([away, { ...movedOnto, newDate: "2026-10-13" }]),
    ).toBeUndefined();
    expect(
      undo([away, { ...movedOnto, kind: "cancelled", newDate: null }]),
    ).toBeUndefined();
  });
  it.each([[""], ["2026-02-30"], ["14/10/2026"]])(
    "refuses Add a session with the date %j",
    (newDate) => {
      expect(
        err(
          input({
            sessions: [],
            action: { kind: "add", newDate },
            time: { startTime: "09:00", duration: 60 },
          }),
        ),
      ).toBe("Pick a date for the added session.");
    },
  );
});

describe("warnings", () => {
  it("warns about a day off, and a public holiday past the block's end", () => {
    expect(
      ok(
        input({
          action: { kind: "move", newDates: { "2026-10-12": "2026-10-21" } },
        }),
      ).warnings,
    ).toEqual(["21 Oct 2026 is a day off (Mid-term)."]);
    expect(
      ok(
        input({
          action: { kind: "move", newDates: { "2026-10-12": "2026-12-25" } },
        }),
      ).warnings,
    ).toEqual(["25 Dec 2026 is a public holiday (Christmas Day)."]);
  });
});

describe("the subject-end doc (section 5.2)", () => {
  const end = (endDate: string, changeIdOf: string): SubjectEnd => ({
    id: "se_s1_c1_t1",
    subjectId: "s1",
    classId: "c1",
    termId: "t1",
    endDate,
    changeId: changeIdOf,
  });
  const past = (to: string) =>
    input({ action: { kind: "move", newDates: { "2026-10-12": to } } });

  it("is created when a session runs past the block's end", () => {
    expect(ok(past("2026-12-15")).end).toEqual({
      op: "set",
      id: "se_s1_c1_t1",
      endDate: "2026-12-15",
      changeId: "sc_s1_c1_2026-10-12",
      before: undefined,
    });
  });
  it("isn't written in standard mode", () => {
    expect(
      ok({ ...past("2026-12-08"), calendarMode: "academic_year" }).end,
    ).toBeNull();
  });
  it("grows, and is left alone when nothing moves it", () => {
    const other = change({
      id: changeId("s1", "c1", "2026-10-26"),
      originalDate: "2026-10-26",
      newDate: "2026-12-16",
    });
    const grown = ok({
      ...past("2026-12-18"),
      changes: [other],
      ends: [end("2026-12-16", other.id)],
    });
    expect(grown.end).toMatchObject({
      op: "set",
      endDate: "2026-12-18",
      changeId: "sc_s1_c1_2026-10-12",
    });
    const same = ok({
      ...past("2026-12-14"),
      changes: [other],
      ends: [end("2026-12-16", other.id)],
    });
    expect(same.end).toBeNull();
  });
  it("shrinks to the next latest change when the latest is undone, and goes when none runs past", () => {
    const latest = change({
      id: changeId("s1", "c1", "2026-10-26"),
      originalDate: "2026-10-26",
      newDate: "2026-12-18",
    });
    const next = change({
      id: changeId("s1", "c1", "2026-11-02"),
      originalDate: "2026-11-02",
      newDate: "2026-12-15",
    });
    const undo = (changes: SessionChange[], ends: SubjectEnd[]) =>
      ok(
        input({
          changes,
          ends,
          sessions: [{ date: "2026-12-18", change: latest }],
          action: { kind: "undo" },
        }),
      );
    expect(
      undo([latest, next], [end("2026-12-18", latest.id)]).end,
    ).toMatchObject({ op: "set", endDate: "2026-12-15", changeId: next.id });
    expect(undo([latest], [end("2026-12-18", latest.id)]).end).toMatchObject({
      op: "delete",
      id: "se_s1_c1_t1",
    });
  });
});
