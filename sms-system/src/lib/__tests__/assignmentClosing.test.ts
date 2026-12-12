import { describe, expect, it } from "vitest";
import rulesRaw from "../../../firestore.rules?raw";
import {
  assignmentDateFields,
  closeDate,
  closeDateProblem,
  dueChoiceProblem,
  lateCloseWarning,
  termEditNotice,
  termEditPlan,
} from "../assignmentDates";
import {
  GRADE_FIELDS,
  GRADED_LOCK_MESSAGE,
  closedMessage,
  closingDayLabel,
  resultsOfAssignment,
  returnBlockedReason,
  submitBlockedReason,
} from "../submissionChecks";

// SUBMISSION_FILES_SPEC.md PR B2: the closing date (S23, S29, S37), term edits with a teacher's closing date (S24), and
// the checks before a submission or a Return (S14, S19, S27, S40). The term ends on 18 December 2026.

const END = "2026-12-18";
// 23:59:59 in Jamaica on 15 December 2026.
const CLOSE_15 = Date.parse("2026-12-16T04:59:59Z");

describe("the closing date (S23, S29, S37)", () => {
  it("uses the teacher's date when set, else 3 days before the term ends, never before the due day", () => {
    expect(closeDate("2026-11-01", END, "2026-12-10")).toBe("2026-12-10");
    expect(closeDate("2026-11-01", END)).toBe("2026-12-15");
    expect(closeDate("2026-12-17", END, "")).toBe("2026-12-17");
  });

  it("closes at 23:59:59 in Jamaica on the closing day", () => {
    expect(
      assignmentDateFields(
        "2026-11-01",
        undefined,
        END,
        "2026-12-10",
      )!.submissionsCloseAt.toISOString(),
    ).toBe("2026-12-11T04:59:59.000Z");
  });

  it("must fall from the due day to the term's last day", () => {
    expect(closeDateProblem("2026-11-01", "2026-11-01", END)).toBeNull();
    expect(closeDateProblem("2026-11-01", END, END)).toBeNull();
    expect(closeDateProblem("2026-11-01", "", END)).toBeNull();
    expect(closeDateProblem("2026-11-01", "2026-10-31", END)).toBe(
      "Submissions can't close before the due date.",
    );
    expect(closeDateProblem("2026-11-01", "2026-12-19", END)).toBe(
      "Submissions must close by the term's last day.",
    );
    expect(closeDateProblem("2026-11-01", "1/12/2026", END)).toBe(
      "Enter a valid closing date.",
    );
    expect(
      assignmentDateFields("2026-11-01", undefined, END, "2026-12-19"),
    ).toBeNull();
  });

  it("warns only for a date later than the default", () => {
    expect(lateCloseWarning("2026-11-01", "2026-12-16", END)).toBe(true);
    expect(lateCloseWarning("2026-11-01", "2026-12-15", END)).toBe(false);
    expect(lateCloseWarning("2026-11-01", "", END)).toBe(false);
    expect(lateCloseWarning("2026-12-17", "2026-12-17", END)).toBe(false);
  });

  it("checks a changed closing date on save, and locks it once the term has ended", () => {
    const term = { startDate: "2026-09-07", endDate: END };
    expect(
      dueChoiceProblem(
        { dueDate: "2026-11-01", closeOn: "2026-10-01" },
        term,
        "2026-11-20",
      ),
    ).toBe("Submissions can't close before the due date.");
    const original = { dueDate: "2026-11-01", closeOn: "2026-12-10" };
    expect(
      dueChoiceProblem(
        { dueDate: "2026-11-01", closeOn: "2026-12-10" },
        term,
        "2027-01-05",
        original,
      ),
    ).toBeNull();
    expect(
      dueChoiceProblem(
        { dueDate: "2026-11-01", closeOn: "2026-12-12" },
        term,
        "2027-01-05",
        original,
      ),
    ).toBe(
      "This term has ended, so the due and closing dates can no longer change.",
    );
  });
});

describe("term edits with a teacher's closing date (S24, S25)", () => {
  const assignments = [
    {
      id: "set",
      title: "Set",
      dueDate: "2026-11-01",
      submissionsCloseOn: "2026-12-17",
    },
    { id: "blank", title: "Blank", dueDate: "2026-11-01" },
    {
      id: "early",
      title: "Early",
      dueDate: "2026-11-01",
      submissionsCloseOn: "2026-12-01",
    },
  ];

  it("moves a teacher's closing date past the new end to it, recomputes a blank one, and keeps an earlier one", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2026-12-11", END);
    const byId = Object.fromEntries(plan.batches.flat().map((u) => [u.id, u]));
    expect(byId.set.submissionsCloseOn).toBe("2026-12-11");
    expect(byId.set.fields.submissionsCloseAt.toISOString()).toBe(
      "2026-12-12T04:59:59.000Z",
    );
    expect(byId.blank.submissionsCloseOn).toBeUndefined();
    expect(byId.blank.fields.submissionsCloseAt.toISOString()).toBe(
      "2026-12-09T04:59:59.000Z",
    );
    expect(byId.early.submissionsCloseOn).toBe("2026-12-01");
    expect(plan.closeMovedToEnd.map((a) => a.id)).toEqual(["set"]);
  });

  it("keeps a teacher's closing date when the term is extended", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2027-01-08", END);
    const set = plan.batches.flat().find((u) => u.id === "set")!;
    expect(set.submissionsCloseOn).toBe("2026-12-17");
    expect(plan.closeMovedToEnd).toEqual([]);
  });

  it("lists a moved closing date for the admin to confirm", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2026-12-11", END);
    expect(termEditNotice(plan, "2026-12-11")).toEqual([
      '"Set" (due 2026-11-01) will close to submissions on 2026-12-11 instead of 2026-12-17.',
    ]);
  });
});

describe("before a submission or a Return (S14, S19, S27, S40)", () => {
  it("names the closing day in Jamaica", () => {
    expect(closingDayLabel(CLOSE_15)).toBe("December 15, 2026");
    expect(closedMessage(CLOSE_15)).toBe(
      "Submissions for this assignment closed on December 15, 2026.",
    );
  });

  it("refuses a submission after closing, on graded work and past the attempt cap, in that order", () => {
    const open = { closeAtMs: CLOSE_15, nowMs: CLOSE_15 - 1000 };
    expect(
      submitBlockedReason({ status: "submitted", attempts: 1, ...open }),
    ).toBeNull();
    expect(
      submitBlockedReason({ status: "returned", attempts: 1, ...open }),
    ).toBeNull();
    expect(
      submitBlockedReason({
        status: undefined,
        attempts: undefined,
        closeAtMs: undefined,
        nowMs: 0,
      }),
    ).toBeNull();
    expect(
      submitBlockedReason({ status: "graded", attempts: 1, ...open }),
    ).toBe(GRADED_LOCK_MESSAGE);
    expect(
      submitBlockedReason({
        status: "graded",
        attempts: 1,
        closeAtMs: CLOSE_15,
        nowMs: CLOSE_15 + 1,
      }),
    ).toBe(closedMessage(CLOSE_15));
    expect(
      submitBlockedReason({ status: "submitted", attempts: 20, ...open }),
    ).toMatch(/all 20 attempts/);
  });

  it("refuses a Return at the attempt cap or after closing", () => {
    expect(
      returnBlockedReason({
        attempts: 19,
        closeAtMs: CLOSE_15,
        nowMs: CLOSE_15,
      }),
    ).toBeNull();
    expect(
      returnBlockedReason({ attempts: 20, closeAtMs: CLOSE_15, nowMs: 0 }),
    ).toBe(
      "This student has used all 20 attempts, so the work can't be returned.",
    );
    expect(
      returnBlockedReason({
        attempts: 1,
        closeAtMs: CLOSE_15,
        nowMs: CLOSE_15 + 1,
      }),
    ).toBe(
      "Submissions closed on December 15, 2026, so the student couldn't resubmit. Return isn't available.",
    );
  });

  it("deletes only this assignment's result when a gradebook column is shared (S36)", () => {
    const results = [
      { id: "r1", assignmentId: "a1" },
      { id: "r2", assignmentId: "a2" },
      { id: "r3" },
    ];
    expect(resultsOfAssignment(results, "a1").map((r) => r.id)).toEqual(["r1"]);
    expect(resultsOfAssignment(results, "a3")).toEqual([]);
  });

  it("removes every grade field the rules refuse on a returned submission", () => {
    const fn = rulesRaw.slice(rulesRaw.indexOf("function validGradeOrReturn"));
    const start = fn.indexOf("!d.keys().hasAny([");
    const list = fn.slice(start, fn.indexOf("])", start));
    for (const key of GRADE_FIELDS) expect(list, key).toContain(`'${key}'`);
  });
});
