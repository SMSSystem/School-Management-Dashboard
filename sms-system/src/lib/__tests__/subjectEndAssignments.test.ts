import { describe, expect, it } from "vitest";
import {
  subjectEndAssignmentPlan,
  subjectEndRefusal,
  termEditPlan,
  type TermAssignment,
} from "../assignmentDates";
import { subjectEndHint } from "../../components/forms/assignment/subjectEndHintText";
import saveRaw from "../sessionChangeSave.ts?raw";
import endsRaw from "../subjectEndAssignments.ts?raw";
import termChangeRaw from "../../components/forms/useClassTermChange.ts?raw";
import resetRaw from "../classTermAssignments.ts?raw";
import blockSaveRaw from "../../hooks/useBlockDatesSave.ts?raw";
import formRaw from "../../components/forms/AssignmentForm.tsx?raw";
import registerRaw from "../../scenes/(dashboard)/attendance/subject/useRegisterSessions.ts?raw";
import { flat } from "./sourceText";

// SC-D1 (SESSION_CHANGES_SPEC.md, sections 5.2 and 7): a class's assignments of a subject follow its subject end when
// its sessions run past a custom block's end (SC7), the end never moves back past one of them, a block-date edit keeps
// them on it, and a class moved to another term puts them back on the old term's end (SC29).

const a = (over: Partial<TermAssignment>): TermAssignment => ({
  id: "a1",
  title: "Essay",
  dueDate: "2026-12-10",
  ...over,
});

describe("assignments following a subject end", () => {
  it("moves every assignment to a later end, closing time again", () => {
    const plan = subjectEndAssignmentPlan(
      [a({}), a({ id: "a2", submissionsCloseOn: "2026-12-15" })],
      "2027-01-12",
    );
    expect(plan.blocked).toEqual([]);
    const updates = plan.batches.flat();
    expect(updates.map((u) => u.id)).toEqual(["a1", "a2"]);
    expect(updates[1].submissionsCloseOn).toBe("2026-12-15");
    expect(updates[0].fields.termEndAt.toISOString()).toBe(
      "2027-01-13T04:59:59.000Z",
    );
  });

  it("moves back to an earlier end when nothing falls after it", () => {
    const plan = subjectEndAssignmentPlan(
      [a({ dueDate: "2026-12-18" })],
      "2026-12-18",
    );
    expect(plan.blocked).toEqual([]);
    expect(plan.batches.flat()).toHaveLength(1);
  });

  it("refuses to move the end back past a due or closing date, naming them", () => {
    const plan = subjectEndAssignmentPlan(
      [
        a({ dueDate: "2027-01-05" }),
        a({
          id: "a2",
          title: "Quiz",
          dueDate: "2026-12-10",
          submissionsCloseOn: "2027-01-02",
        }),
        a({ id: "a3", dueDate: "2026-12-01" }),
      ],
      "2026-12-18",
    );
    expect(plan.blocked.map((b) => b.id)).toEqual(["a1", "a2"]);
    const message = subjectEndRefusal(plan.blocked, "2026-12-18");
    expect(message).toContain('"Essay" (due 2027-01-05)');
    expect(message).toContain('"Quiz"');
    expect(message).toContain(
      "Move those assignments to 2026-12-18 or earlier first.",
    );
  });
});

describe("a block-date edit keeps run-past assignments", () => {
  it("keeps an assignment on its subject end while that still runs past the new end", () => {
    const runPast = a({
      id: "late",
      dueDate: "2027-01-08",
      subjectId: "s1",
      classId: "c1",
    });
    const other = a({
      id: "other",
      dueDate: "2026-12-20",
      subjectId: "s2",
      classId: "c1",
    });
    const endOf = (x: TermAssignment) =>
      x.subjectId === "s1" ? "2027-01-12" : undefined;
    const plan = termEditPlan(
      [runPast, other],
      "2026-10-05",
      "2026-12-18",
      "2026-12-20",
      endOf,
    );
    const byId = Object.fromEntries(plan.batches.flat().map((u) => [u.id, u]));
    expect(byId.late.dueDate).toBe("2027-01-08");
    expect(byId.late.fields.termEndAt.toISOString()).toBe(
      "2027-01-13T04:59:59.000Z",
    );
    expect(byId.other.dueDate).toBe("2026-12-18");
    expect(plan.movedToEnd.map((x) => x.id)).toEqual(["other"]);
  });

  it("passes the block's subject ends to the plan", () => {
    expect(flat(blockSaveRaw)).toContain(
      flat("p.block.term.endDate, sessions.ends"),
    );
  });
});

describe("the save, the form and the class term change", () => {
  it("checks the assignments before the session transaction and writes them after it", () => {
    const save = flat(saveRaw);
    const planned = save.indexOf(flat("await planAssignmentEnds("));
    const run = save.indexOf(
      flat("await runSessionPlan(db, input, plan, before);"),
    );
    const moved = save.indexOf(
      flat("await moveAssignmentEnds(input.institutionId, moved)"),
    );
    expect(planned).toBeGreaterThan(-1);
    expect(run).toBeGreaterThan(planned);
    expect(moved).toBeGreaterThan(run);
  });

  it("reads only the saver's own assignments unless they are an admin", () => {
    expect(flat(endsRaw)).toContain(
      flat("...(input.allAssignments ? {} : { teacherId: input.uid })"),
    );
    expect(flat(registerRaw)).toContain(
      flat(
        'allAssignments: p.role === "institution_admin" || p.role === "super_admin"',
      ),
    );
  });

  it("explains a due date past the block's end", () => {
    expect(subjectEndHint(null)).toBeNull();
    expect(subjectEndHint("2027-01-12")).toBe(
      "This subject's sessions for this class run to 12 Jan 2027, past the block's end, so it may be due up to then.",
    );
    expect(flat(formRaw)).toContain(flat("terms: datedTerms,"));
    expect(flat(formRaw)).toContain(
      flat("<SubjectEndHint subjectEnd={subjectEnd} />"),
    );
  });

  it("puts a moved class's run-past assignments back on the old term's end, after the clean-up", () => {
    const hook = flat(termChangeRaw);
    expect(
      hook.indexOf(
        flat(
          "await resetRunPastAssignments(institutionId, classId, savedTermId);",
        ),
      ),
    ).toBeGreaterThan(hook.indexOf(flat("await deleteSessionDocs(refs);")));
    expect(flat(resetRaw)).toContain(flat("end.toMillis() > termEnd"));
  });
});
