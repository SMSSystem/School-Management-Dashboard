import { describe, expect, it } from "vitest";
import {
  ASSIGNMENTS_PER_BATCH,
  assignmentDateFields,
  daysUntilIso,
  dueDateLimits,
  defaultCloseDate,
  dueChoiceProblem,
  dueDateProblem,
  dueMoment,
  dueTimeOptions,
  formatDueTime,
  isDueTime,
  pickableTerms,
  termEditNotice,
  termEditPlan,
  validateTermDates,
} from "../assignmentDates";
import { jamaicaDateTime, jamaicaEndOfDay } from "../isoDate";

describe("Jamaica due moments (S21)", () => {
  it("ends a day at 23:59:59 UTC-5, which is 04:59:59 UTC the next day", () => {
    expect(jamaicaEndOfDay("2026-12-14").toISOString()).toBe("2026-12-15T04:59:59.000Z");
    expect(jamaicaDateTime("2026-12-14", "00:00").toISOString()).toBe("2026-12-14T05:00:00.000Z");
  });

  it("uses the due time when one is picked, and the end of the day otherwise", () => {
    expect(dueMoment("2026-12-14", "15:30").toISOString()).toBe("2026-12-14T20:30:00.000Z");
    expect(dueMoment("2026-12-14").toISOString()).toBe("2026-12-15T04:59:59.000Z");
    expect(dueMoment("2026-12-14", "").toISOString()).toBe("2026-12-15T04:59:59.000Z");
    expect(dueMoment("2026-12-14", "15:10").toISOString()).toBe("2026-12-15T04:59:59.000Z");
  });

  it("counts work handed in late on the due day in Jamaica as on time", () => {
    const due = dueMoment("2026-12-14").getTime();
    expect(new Date("2026-12-14T23:30:00-05:00").getTime()).toBeLessThanOrEqual(due);
    expect(new Date("2026-12-15T00:00:00-05:00").getTime()).toBeGreaterThan(due);
  });
});

describe("due times", () => {
  it("accepts quarter hours only", () => {
    expect(isDueTime("00:00")).toBe(true);
    expect(isDueTime("23:45")).toBe(true);
    expect(isDueTime("24:00")).toBe(false);
    expect(isDueTime("09:10")).toBe(false);
    expect(isDueTime("9:15")).toBe(false);
    expect(isDueTime(undefined)).toBe(false);
  });

  it("offers the end of the day first, then 96 quarter hours", () => {
    const options = dueTimeOptions();
    expect(options).toHaveLength(97);
    expect(options[0]).toEqual({ value: "", label: "End of day (11:59 pm)" });
    expect(options[1]).toEqual({ value: "00:00", label: "12:00 am" });
    expect(options[49]).toEqual({ value: "12:00", label: "12:00 pm" });
    expect(options[96]).toEqual({ value: "23:45", label: "11:45 pm" });
  });

  it("formats a time on a 12-hour clock", () => {
    expect(formatDueTime("15:30")).toBe("3:30 pm");
    expect(formatDueTime("00:15")).toBe("12:15 am");
  });
});

describe("term dates (S13)", () => {
  it("needs two real dates with the end after the start", () => {
    expect(validateTermDates("2026-09-07", "2026-12-18")).toBeNull();
    expect(validateTermDates("", "2026-12-18")).toBe("Start date is required.");
    expect(validateTermDates("2026-09-07", "2026-02-30")).toBe("End date is required.");
    expect(validateTermDates("2026-09-07", "2026-09-07")).toBe("End date must be after the start date.");
    expect(validateTermDates("2026-12-18", "2026-09-07")).toBe("End date must be after the start date.");
  });
});

describe("closing date default (S29)", () => {
  it("is 3 days before the term ends", () => {
    expect(defaultCloseDate("2026-11-01", "2026-12-18")).toBe("2026-12-15");
  });

  it("is never before the due day, for work due in the term's last 3 days", () => {
    expect(defaultCloseDate("2026-12-17", "2026-12-18")).toBe("2026-12-17");
    expect(defaultCloseDate("2026-12-15", "2026-12-18")).toBe("2026-12-15");
  });
});

describe("assignmentDateFields", () => {
  it("stores the due moment, the term end and the default closing time", () => {
    const f = assignmentDateFields("2026-12-17", "10:00", "2026-12-18");
    expect(f?.dueDateTimestamp.toISOString()).toBe("2026-12-17T15:00:00.000Z");
    expect(f?.termEndAt.toISOString()).toBe("2026-12-19T04:59:59.000Z");
    expect(f?.submissionsCloseAt.toISOString()).toBe("2026-12-18T04:59:59.000Z");
  });

  it("keeps due ≤ closing ≤ term end", () => {
    for (const due of ["2026-09-07", "2026-12-14", "2026-12-18"]) {
      const f = assignmentDateFields(due, undefined, "2026-12-18")!;
      expect(f.dueDateTimestamp.getTime()).toBeLessThanOrEqual(f.submissionsCloseAt.getTime());
      expect(f.submissionsCloseAt.getTime()).toBeLessThanOrEqual(f.termEndAt.getTime());
    }
  });

  it("gives nothing when the term's end is not valid or the due date is after it", () => {
    expect(assignmentDateFields("2026-12-14", undefined, undefined)).toBeNull();
    expect(assignmentDateFields("2026-12-19", undefined, "2026-12-18")).toBeNull();
  });
});

describe("dueDateProblem (S20)", () => {
  const term = { startDate: "2026-09-07", endDate: "2026-12-18" };
  it("allows the term's first and last days", () => {
    expect(dueDateProblem("2026-09-07", term)).toBeNull();
    expect(dueDateProblem("2026-12-18", term)).toBeNull();
  });

  it("refuses a date outside the term", () => {
    expect(dueDateProblem("2026-09-06", term)).toBe("The due date must be within the term.");
    expect(dueDateProblem("2026-12-19", term)).toBe("The due date must be within the term.");
  });

  it("says nothing when the term or its dates are unknown", () => {
    expect(dueDateProblem("2027-01-01", undefined)).toBeNull();
    expect(dueDateProblem("2027-01-01", { startDate: "", endDate: "2026-12-18" })).toBeNull();
  });
});

describe("termEditPlan (S24, S25)", () => {
  const assignments = [
    { id: "a", title: "Early", dueDate: "2026-09-08" },
    { id: "b", title: "Mid", dueDate: "2026-11-02", dueTime: "09:00" },
    { id: "c", title: "Late", dueDate: "2026-12-16", dueTime: "14:15" },
    { id: "d", title: "No date" },
  ];

  it("moves work due after a shortened end to the new end, keeping its due time", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2026-12-11");
    expect(plan.movedToEnd.map((a) => a.id)).toEqual(["c"]);
    const c = plan.batches.flat().find((u) => u.id === "c")!;
    expect(c.dueDate).toBe("2026-12-11");
    expect(c.dueTime).toBe("14:15");
    expect(c.fields.dueDateTimestamp.toISOString()).toBe("2026-12-11T19:15:00.000Z");
    expect(c.fields.submissionsCloseAt.toISOString()).toBe("2026-12-12T04:59:59.000Z");
  });

  it("gives every dated assignment the new term end and closing time when the term is extended", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2027-01-08");
    expect(plan.movedToEnd).toEqual([]);
    const updates = plan.batches.flat();
    expect(updates.map((u) => u.id)).toEqual(["a", "b", "c"]);
    for (const u of updates) {
      expect(u.fields.termEndAt.toISOString()).toBe("2027-01-09T04:59:59.000Z");
      expect(u.fields.submissionsCloseAt.toISOString()).toBe("2027-01-06T04:59:59.000Z");
    }
  });

  it("lists work due before a later start, and keeps its date", () => {
    const plan = termEditPlan(assignments, "2026-09-14", "2026-12-11", "2026-12-18");
    expect(plan.beforeStart.map((a) => a.id)).toEqual(["a"]);
    expect(plan.batches.flat().find((u) => u.id === "a")?.dueDate).toBe("2026-09-08");
  });

  it("writes nothing when only the start date moves and nothing falls past the end", () => {
    const plan = termEditPlan(assignments, "2026-09-14", "2027-01-08", "2027-01-08");
    expect(plan.beforeStart.map((a) => a.id)).toEqual(["a"]);
    expect(plan.batches).toEqual([]);
  });

  it("writes only the moved assignments when the end date stays the same", () => {
    const plan = termEditPlan(assignments, "2026-09-07", "2026-12-11", "2026-12-11");
    expect(plan.batches.flat().map((u) => u.id)).toEqual(["c"]);
  });

  it("lists what the admin confirms", () => {
    const plan = termEditPlan(assignments, "2026-09-14", "2026-12-11");
    expect(termEditNotice(plan, "2026-12-11")).toEqual([
      '"Late" (due 2026-12-16) will be due on 2026-12-11 instead.',
      '"Early" (due 2026-09-08) will be due before the term starts. Its date stays as it is.',
    ]);
    expect(termEditNotice(termEditPlan(assignments, "2026-09-07", "2027-01-08"), "2027-01-08")).toEqual([]);
  });

  it("splits the writes into small batches", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `x${i}`, dueDate: "2026-10-01" }));
    const plan = termEditPlan(many, "2026-09-07", "2026-12-18");
    expect(plan.batches.map((b) => b.length)).toEqual([ASSIGNMENTS_PER_BATCH, ASSIGNMENTS_PER_BATCH, 1]);
  });
});

describe("dueDateLimits (S20)", () => {
  const term = { startDate: "2026-09-07", endDate: "2026-12-18" };
  it("limits the picker to the term", () => {
    expect(dueDateLimits(term)).toEqual({ min: "2026-09-07", max: "2026-12-18" });
    expect(dueDateLimits(term, "2026-10-01")).toEqual({ min: "2026-09-07", max: "2026-12-18" });
  });
  it("sets no limits for a stored due date already outside the term, or an unknown term", () => {
    expect(dueDateLimits(term, "2026-12-20")).toEqual({});
    expect(dueDateLimits(term, "2026-09-01")).toEqual({});
    expect(dueDateLimits(undefined)).toEqual({});
    expect(dueDateLimits({ startDate: "", endDate: "2026-12-18" })).toEqual({});
  });
});

describe("daysUntilIso", () => {
  it("counts whole days between two dates", () => {
    expect(daysUntilIso("2026-12-14", "2026-12-11")).toBe(3);
    expect(daysUntilIso("2026-12-11", "2026-12-11")).toBe(0);
    expect(daysUntilIso("2026-12-10", "2026-12-11")).toBe(-1);
  });
});

describe("pickableTerms and dueChoiceProblem (S20)", () => {
  const terms = [
    { id: "old", endDate: "2026-07-10" },
    { id: "now", endDate: "2026-12-18" },
    { id: "next", endDate: "2027-04-02" },
  ];

  it("hides finished terms, except the assignment's own", () => {
    expect(pickableTerms(terms, "2026-12-11").map((t) => t.id)).toEqual(["now", "next"]);
    expect(pickableTerms(terms, "2026-12-11", "old").map((t) => t.id)).toEqual(["old", "now", "next"]);
    expect(pickableTerms(terms, "2026-12-18").map((t) => t.id)).toEqual(["now", "next"]);
  });

  const term = { startDate: "2026-09-07", endDate: "2026-12-18" };
  it("refuses a due date outside the term", () => {
    expect(dueChoiceProblem({ dueDate: "2026-12-19" }, term, "2026-12-11")).toBe("The due date must be within the term.");
    expect(dueChoiceProblem({ dueDate: "2026-12-18", dueTime: "08:00" }, term, "2026-12-11")).toBeNull();
  });

  it("locks the due date and time once the term has ended, but allows other edits", () => {
    const original = { dueDate: "2026-12-01", dueTime: "09:00" };
    expect(dueChoiceProblem({ dueDate: "2026-12-01", dueTime: "09:00" }, term, "2027-01-05", original)).toBeNull();
    expect(dueChoiceProblem({ dueDate: "2026-12-02", dueTime: "09:00" }, term, "2027-01-05", original)).toBe(
      "This term has ended, so the due and closing dates can no longer change.",
    );
    expect(dueChoiceProblem({ dueDate: "2026-12-01" }, term, "2027-01-05", original)).toBe(
      "This term has ended, so the due and closing dates can no longer change.",
    );
  });
});
