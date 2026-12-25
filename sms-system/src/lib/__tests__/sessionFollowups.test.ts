// SMS-157: the session changes follow-ups. Add a session only on weeks that can take one, Home's banner dropping a
// time block 120 days after its end, the assignment form offering an ended block while its subject runs on (ISSUES_AND_GAPS
// item 100), a class-unlinked leftover's delete resetting the class's run-past assignments, spectators seeing the
// "saved after" flag, and a deleted block leaving the public registration list (item 97).
import { describe, expect, it } from "vitest";
import { sessionWindowOpen, weekTakesSessions } from "../sessions";
import { bannerTermIds } from "../sessions/blockList";
import { runOnTermIds } from "../runOnTerms";
import { pickableTerms } from "../assignmentDates";
import { blocksWithout } from "../registrationDirectoryBlocks";
import { listRows } from "../../scenes/(dashboard)/academic-calendar/sessionChangesListRows";
import type { SessionChange, SubjectEnd } from "../sessions";
import dialogRaw from "../../scenes/(dashboard)/academic-calendar/SessionChangesDialog.tsx?raw";
import resetRaw from "../classTermAssignments.ts?raw";
import blockDeleteRaw from "../blockDelete.ts?raw";
import toolsRaw from "../../scenes/(dashboard)/attendance/subject/RegisterSessionTools.tsx?raw";
import registerSessionsRaw from "../../scenes/(dashboard)/attendance/subject/useRegisterSessions.ts?raw";
import formRaw from "../../components/forms/AssignmentForm.tsx?raw";
import { flat } from "./sourceText";

const week = (monday: string) => {
  const start = Date.parse(`${monday}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
};
const term = { startDate: "2026-09-07", endDate: "2026-12-18" };

describe("Add a session only on a week that can take one", () => {
  it("offers it inside the term and on the week the term ends", () => {
    expect(weekTakesSessions(week("2026-10-05"), term, "academic_year")).toBe(
      true,
    );
    expect(weekTakesSessions(week("2026-12-14"), term, "academic_year")).toBe(
      true,
    );
  });

  it("hides it on a year-calendar school's weeks after the term", () => {
    expect(weekTakesSessions(week("2026-12-21"), term, "academic_year")).toBe(
      false,
    );
    expect(weekTakesSessions(week("2026-08-24"), term, "academic_year")).toBe(
      false,
    );
  });

  it("keeps it up to 120 days past a time block's end, and not after", () => {
    expect(weekTakesSessions(week("2026-12-21"), term, "custom")).toBe(true);
    // 18 Dec + 120 days = 17 Apr 2027.
    expect(weekTakesSessions(week("2027-04-12"), term, "custom")).toBe(true);
    expect(weekTakesSessions(week("2027-04-19"), term, "custom")).toBe(false);
    expect(weekTakesSessions(week("2026-10-05"), null, "custom")).toBe(false);
  });

  it("is the register's rule for its Add a session button", () => {
    expect(flat(registerSessionsRaw)).toContain(
      flat("ctx && weekTakesSessions(p.weekDates, p.term, p.calendarMode)"),
    );
  });
});

describe("Home's banner after a time block's end", () => {
  const block = (id: string, endDate: string) => ({ term: { id, endDate } });

  it("keeps a block while a postponed session can still get a date, then drops it", () => {
    const blocks = [block("b1", "2026-12-18"), block("b2", "2026-08-01")];
    expect(bannerTermIds(null, blocks, "2026-12-25", "custom")).toEqual(["b1"]);
    expect(bannerTermIds(null, blocks, "2027-04-17", "custom")).toEqual(["b1"]);
    expect(bannerTermIds(null, blocks, "2027-04-18", "custom")).toEqual([]);
  });

  it("keeps the active term while it runs", () => {
    const t = { id: "t1", endDate: "2026-12-18" };
    expect(bannerTermIds(t, [], "2026-12-18", "academic_year")).toEqual(["t1"]);
    expect(bannerTermIds(t, [], "2026-12-19", "academic_year")).toEqual([]);
  });
});

describe("new assignments after a time block's end (ISSUES_AND_GAPS item 100)", () => {
  const end = (over: Partial<SubjectEnd>): SubjectEnd => ({
    id: "se_s1_c1_b1",
    subjectId: "s1",
    classId: "c1",
    termId: "b1",
    endDate: "2027-01-15",
    changeId: "sc1",
    ...over,
  });

  it("names an ended block while a subject end is still ahead", () => {
    const ends = [
      end({}),
      end({ id: "x", termId: "b2", endDate: "2026-12-20" }),
    ];
    expect(runOnTermIds(ends, "2026-12-25")).toEqual(["b1"]);
    expect(runOnTermIds(ends, "2027-01-15")).toEqual(["b1"]);
    expect(runOnTermIds(ends, "2027-01-16")).toEqual([]);
  });

  it("follows the chosen subject and class once both are picked", () => {
    const ends = [end({}), end({ id: "y", subjectId: "s2", termId: "b3" })];
    expect(runOnTermIds(ends, "2026-12-25", "s1", "c1")).toEqual(["b1"]);
    expect(runOnTermIds(ends, "2026-12-25", "s1", "c9")).toEqual([]);
    expect(runOnTermIds(ends, "2026-12-25", "s1")).toEqual(["b1", "b3"]);
  });

  it("offers those terms with the unfinished ones and the assignment's own", () => {
    const terms = [
      { id: "now", endDate: "2027-03-01" },
      { id: "b1", endDate: "2026-12-18" },
      { id: "old", endDate: "2026-06-01" },
    ];
    expect(pickableTerms(terms, "2026-12-25").map((t) => t.id)).toEqual([
      "now",
    ]);
    expect(
      pickableTerms(terms, "2026-12-25", "old", ["b1"]).map((t) => t.id),
    ).toEqual(["now", "b1", "old"]);
  });

  it("is what the assignment form offers", () => {
    expect(flat(formRaw)).toContain(flat("const terms = usePickableTerms("));
  });
});

describe("deleting a leftover for a class taken off its subject", () => {
  const change: SessionChange = {
    id: "sc1",
    subjectId: "s1",
    classId: "c1",
    termId: "b1",
    kind: "postponed",
    originalDate: "2026-12-10",
    newDate: "2027-01-12",
    reason: "Trip",
    createdBy: "u1",
  } as SessionChange;

  it("marks the row's reason as a key", () => {
    const [row] = listRows(
      [change],
      [{ id: "s1", name: "Maths", classScope: "class", classIds: [] }],
      [{ id: "c1", name: "1A", termId: "b1" }],
      [],
    );
    expect(row.leftoverKind).toBe("class-unlinked");
  });

  it("resets that subject's run-past assignments of the class after the delete", () => {
    expect(flat(dialogRaw)).toContain(
      flat(
        'row.leftoverKind === "class-unlinked" && ends.some((e) => e.changeId === row.change.id)',
      ),
    );
    expect(flat(dialogRaw)).toContain(
      flat(
        "await resetRunPastAssignments(institutionId, classId, termId, subjectId);",
      ),
    );
    expect(flat(resetRaw)).toContain(
      flat("if (subjectId && d.data().subjectId !== subjectId) return false;"),
    );
  });
});

describe("spectators and the saved-after flag", () => {
  it("reads the flag for admins and spectators, who may both read registers", () => {
    expect(flat(dialogRaw)).toContain(
      flat('const readSaved = mayDelete || role === "spectator";'),
    );
    expect(flat(dialogRaw)).toContain(
      flat("enabled: readSaved && changes.length > 0,"),
    );
  });
});

describe("a deleted time block leaves the registration list (ISSUES_AND_GAPS item 97)", () => {
  const b = (id: string) => ({
    academicYearId: id,
    name: id,
    startDate: "2026-09-01",
    endDate: "2026-12-18",
  });

  it("drops the deleted year when other blocks stay listed", () => {
    expect(
      blocksWithout(
        { acceptingRegistrations: true, openTimeBlocks: [b("y1"), b("y2")] },
        "y1",
      ),
    ).toEqual([b("y2")]);
  });

  it("writes nothing when the year isn't listed, registrations are off, or no block would stay", () => {
    expect(
      blocksWithout(
        { acceptingRegistrations: true, openTimeBlocks: [b("y2")] },
        "y1",
      ),
    ).toBeNull();
    expect(
      blocksWithout(
        { acceptingRegistrations: false, openTimeBlocks: [b("y1"), b("y2")] },
        "y1",
      ),
    ).toBeNull();
    expect(
      blocksWithout(
        { acceptingRegistrations: true, openTimeBlocks: [b("y1")] },
        "y1",
      ),
    ).toBeNull();
    expect(blocksWithout(undefined, "y1")).toBeNull();
  });

  it("runs only after the block's year is deleted", () => {
    const block = flat(blockDeleteRaw);
    expect(block).toContain(
      flat("await dropBlockFromDirectory(p.institutionId, p.yearId);"),
    );
    expect(
      block.indexOf("dropBlockFromDirectory(p.institutionId"),
    ).toBeGreaterThan(
      block.indexOf(
        'batch.delete(institutionDoc(p.institutionId, "academicYears", p.yearId));',
      ),
    );
  });
});

describe("no session changes once a block's window has closed", () => {
  it("stays open up to 120 days past a time block's end, and to a term's end", () => {
    expect(sessionWindowOpen("2026-12-18", "custom", "2027-04-17")).toBe(true);
    expect(sessionWindowOpen("2026-12-18", "custom", "2027-04-18")).toBe(false);
    expect(sessionWindowOpen("2026-12-18", "academic_year", "2026-12-18")).toBe(
      true,
    );
    expect(sessionWindowOpen("2026-12-18", "academic_year", "2026-12-19")).toBe(
      false,
    );
    expect(sessionWindowOpen("", "custom", "2026-12-01")).toBe(false);
  });

  it("drops Add a session, Change session and Undo with the dialog's context, and says why", () => {
    const hook = flat(registerSessionsRaw);
    expect(hook).toContain(flat("return mayChange(p) && !windowClosed(p);"));
    expect(hook).toContain(
      flat("!sessionWindowOpen(p.term.endDate, p.calendarMode, todayIso())"),
    );
    expect(hook).toContain(flat("openChange: ctx"));
    expect(flat(toolsRaw)).toContain(
      flat(
        "This time block ended more than {DAYS_PAST_END} days ago, so its sessions can no longer be added, changed or undone.",
      ),
    );
  });
});
