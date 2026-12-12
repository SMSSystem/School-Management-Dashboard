import { describe, expect, it } from "vitest";
import {
  defaultCloseDate as scriptCloseDate,
  jamaicaEndOfDayMs,
  parseBackfillArgs,
  planAssignment,
  totalPlans,
} from "../../../scripts/backfillDueTimesLogic.mjs";
import { defaultCloseDate, termEndMoment } from "../assignmentDates";

// The backfill (SUBMISSION_FILES_SPEC.md S22): which assignments it changes, what it writes, and what it lists.

const midnightUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const jam = (iso: string) => jamaicaEndOfDayMs(iso);

describe("backfill-assignment-due-times", () => {
  it("keeps its date rules in step with the app's", () => {
    for (const [due, end] of [["2026-11-01", "2026-12-18"], ["2026-12-17", "2026-12-18"], ["2027-02-27", "2027-03-01"]]) {
      expect(scriptCloseDate(due, end)).toBe(defaultCloseDate(due, end));
      expect(jam(end)).toBe(termEndMoment(end).getTime());
    }
  });

  it("moves a midnight-UTC due moment to 23:59:59 Jamaica time, and sets the term fields", () => {
    const plan = planAssignment({ dueDate: "2026-12-01", dueMs: midnightUtc("2026-12-01"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" });
    expect(plan.notes).toEqual([]);
    expect(plan.update).toEqual({
      dueDateTimestamp: Date.parse("2026-12-02T04:59:59Z"),
      termEndAt: Date.parse("2026-12-19T04:59:59Z"),
      submissionsCloseAt: Date.parse("2026-12-16T04:59:59Z"),
    });
  });

  it("moves the demo seed's old 04:59:00 UTC due moment the same way", () => {
    const fromMidnight = planAssignment({ dueDate: "2026-12-01", dueMs: midnightUtc("2026-12-01"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" });
    const fromSeed = planAssignment({ dueDate: "2026-12-01", dueMs: Date.parse("2026-12-01T04:59:00Z"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" });
    expect(fromSeed).toEqual(fromMidnight);
  });

  it("changes nothing the second time", () => {
    const first = planAssignment({ dueDate: "2026-12-01", dueMs: midnightUtc("2026-12-01"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" }).update!;
    const again = planAssignment({ dueDate: "2026-12-01", dueMs: first.dueDateTimestamp!, termEndAtMs: first.termEndAt!, closeAtMs: first.submissionsCloseAt!, termEndDate: "2026-12-18" });
    expect(again).toEqual({ update: null, notes: [] });
  });

  it("leaves any other due moment as it is and lists it", () => {
    const plan = planAssignment({ dueDate: "2026-12-01", dueMs: Date.parse("2026-12-01T13:00:00Z"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" });
    expect(plan).toEqual({ update: null, notes: ["due-not-midnight"] });
  });

  it("gives no term fields when the term's end is missing or before the due date", () => {
    expect(planAssignment({ dueDate: "2026-12-01", dueMs: midnightUtc("2026-12-01"), termEndAtMs: null, closeAtMs: null, termEndDate: undefined })).toEqual({
      update: { dueDateTimestamp: Date.parse("2026-12-02T04:59:59Z") },
      notes: ["no-term-end"],
    });
    expect(planAssignment({ dueDate: "2026-12-20", dueMs: midnightUtc("2026-12-20"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" }).notes).toEqual(["due-after-term"]);
    expect(planAssignment({ dueDate: "", dueMs: null, termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" })).toEqual({ update: null, notes: ["no-due-date"] });
  });

  it("totals the run", () => {
    const plans = [
      planAssignment({ dueDate: "2026-12-01", dueMs: midnightUtc("2026-12-01"), termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" }),
      planAssignment({ dueDate: "2026-12-01", dueMs: 5, termEndAtMs: null, closeAtMs: null, termEndDate: "2026-12-18" }),
    ];
    expect(totalPlans(plans)).toEqual({ assignments: 2, updated: 1, dueMoved: 1, notes: { "due-not-midnight": 1 } });
  });

  it("is a dry run unless --live, and refuses an odd institution id", () => {
    expect(parseBackfillArgs([])).toEqual({ opts: { keyPath: null, institution: null, live: false } });
    expect(parseBackfillArgs(["--live", "--key=k.json", "--institution=abc"]).opts).toEqual({ keyPath: "k.json", institution: "abc", live: true });
    expect(parseBackfillArgs(["--institution=a/b"]).error).toMatch(/single institution id/);
    expect(parseBackfillArgs(["--force"]).error).toBe("Unrecognized argument: --force");
  });
});
