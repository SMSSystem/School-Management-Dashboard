import { describe, expect, it } from "vitest";
import {
  groupWorkDefaults,
  groupWorkProblem,
  NEW_SET,
  planGroupWork,
} from "@/lib/assignmentGroupWork";
import {
  oneOffSetId,
  scopeInUseMessage,
  setAssignmentIds,
  setDeleteNote,
  setInUseMessage,
  usedByText,
} from "@/lib/groupSets/setUseLogic";
import {
  frozenMoveProblem,
  frozenMoves,
  submittedGroupsNote,
} from "@/lib/groupSets/frozenMoves";
import {
  buildGroupRoster,
  parentsDiffer,
  type GroupSubmission,
} from "@/lib/groupRoster";
import { assignmentDeleteWarning } from "@/lib/assignmentDeleteLogic";
import formRaw from "@/components/forms/AssignmentForm.tsx?raw";
import submitRaw from "@/hooks/useAssignmentSubmit.ts?raw";
import saveSetRaw from "@/lib/groupSets/saveGroupSet.ts?raw";
import { flat } from "./sourceText";

// PR W2b1 (GROUP_WORK_SPEC.md sections 5, 7 and 8): the form's choice, the set's list, GW21 and the staff roster.

const on = (setId: string) => ({
  on: true,
  setId,
  gradeMode: "shared" as const,
});
const off = { on: false, setId: "", gradeMode: "shared" as const };

describe("planGroupWork", () => {
  it("lists a new group assignment on its reusable set", () => {
    expect(planGroupWork("a1", undefined, on("s1"))).toEqual({
      field: { setId: "s1", gradeMode: "shared" },
      makeOneOff: false,
      addTo: "s1",
      removeFrom: null,
      dropOneOff: null,
    });
  });
  it("makes the set for this assignment only, with a fixed id", () => {
    const plan = planGroupWork("a1", undefined, on(NEW_SET));
    expect(plan.field).toEqual({
      setId: oneOffSetId("a1"),
      gradeMode: "shared",
    });
    expect(plan.makeOneOff).toBe(true);
    expect(plan.addTo).toBeNull();
  });
  it("moves the assignment from one set to another", () => {
    const plan = planGroupWork(
      "a1",
      { setId: "s1", gradeMode: "shared" },
      on("s2"),
    );
    expect([plan.addTo, plan.removeFrom, plan.dropOneOff]).toEqual([
      "s2",
      "s1",
      null,
    ]);
  });
  it("drops its own set when it moves to a reusable one or stops being a group assignment", () => {
    const stored = {
      setId: oneOffSetId("a1"),
      gradeMode: "individual" as const,
    };
    expect(planGroupWork("a1", stored, on("s2")).dropOneOff).toBe(
      oneOffSetId("a1"),
    );
    const cleared = planGroupWork("a1", stored, off);
    expect(cleared.field).toBe("remove");
    expect(cleared.dropOneOff).toBe(oneOffSetId("a1"));
  });
  it("changes only the grade when the set stays, and nothing for an ordinary assignment", () => {
    const plan = planGroupWork(
      "a1",
      { setId: "s1", gradeMode: "shared" },
      { ...on("s1"), gradeMode: "individual" },
    );
    expect(plan).toEqual({
      field: { setId: "s1", gradeMode: "individual" },
      makeOneOff: false,
      addTo: null,
      removeFrom: null,
      dropOneOff: null,
    });
    expect(planGroupWork("a1", undefined, off).field).toBeNull();
  });
});

describe("the form's group fields", () => {
  it("starts from the stored choice", () => {
    expect(groupWorkDefaults(undefined)).toEqual({
      groupWork: false,
      groupSetId: "",
      gradeMode: "shared",
    });
    expect(groupWorkDefaults({ setId: "s1", gradeMode: "individual" })).toEqual(
      {
        groupWork: true,
        groupSetId: "s1",
        gradeMode: "individual",
      },
    );
  });
  it("needs the Gradebook and a set (GW11)", () => {
    expect(groupWorkProblem(on("s1"), "standalone")).toBe(
      "Group assignments always go into the Gradebook.",
    );
    expect(groupWorkProblem(on(""), "gradebook")).toMatch(/Choose a group set/);
    expect(groupWorkProblem(on("s1"), "gradebook")).toBeNull();
    expect(groupWorkProblem(off, "standalone")).toBeNull();
  });
});

describe("a set's use (GW24)", () => {
  it("counts a reusable set's list, or the assignment a one-off set was made for", () => {
    expect(
      setAssignmentIds({ kind: "reusable", assignmentIds: ["a", "b"] }),
    ).toEqual(["a", "b"]);
    expect(setAssignmentIds({ kind: "reusable" })).toEqual([]);
    expect(setAssignmentIds({ kind: "assignment", assignmentId: "a" })).toEqual(
      ["a"],
    );
  });
  it("says so in plain words", () => {
    expect(usedByText(0)).toBeNull();
    expect(usedByText(1)).toBe("Used by 1 assignment");
    expect(setInUseMessage(2)).toBe(
      "Used by 2 assignments. Remove it from them first.",
    );
    expect(scopeInUseMessage("class", 1)).toBe(
      "This class has group sets used by 1 assignment. Delete those assignments first.",
    );
  });
});

describe("GW21 in the editor", () => {
  const names = (uid: string) =>
    ({ s1: "Ana", s2: "Ben", s3: "Cy" })[uid] ?? uid;
  const groupName = (g: string) => ({ g1: "Group 1", g2: "Group 2" })[g] ?? g;
  it("finds students who join a group and students who leave one", () => {
    expect(frozenMoves({ s1: "g1", s2: "g1" }, { s1: "g2", s3: "g1" })).toEqual(
      {
        joined: ["s1", "s3"],
        left: [
          { uid: "s1", groupId: "g1" },
          { uid: "s2", groupId: "g1" },
        ],
      },
    );
  });
  it("refuses a student who handed in alone joining a group", () => {
    const moves = frozenMoves({}, { s1: "g1" });
    const found = { alone: new Set(["s1"]), groupMembers: new Map() };
    expect(frozenMoveProblem(moves, found, names, groupName)).toBe(
      "Ana has already handed in this work alone, so they can't join a group for it.",
    );
  });
  it("refuses moving a student who handed in alone from one group to another", () => {
    // They joined Group 1 after it submitted, so they handed in alone (spec section 5).
    const moves = frozenMoves({ s2: "g1" }, { s2: "g2" });
    const found = { alone: new Set(["s2"]), groupMembers: new Map([["g1", ["s1"]]]) };
    expect(frozenMoveProblem(moves, found, names, groupName)).toBe(
      "Ben has already handed in this work alone, so they can't join a group for it.",
    );
  });
  it("refuses a frozen member leaving, but not a student who joined after", () => {
    const found = {
      alone: new Set<string>(),
      groupMembers: new Map([["g1", ["s1"]]]),
    };
    expect(
      frozenMoveProblem(frozenMoves({ s1: "g1" }, {}), found, names, groupName),
    ).toBe("Group 1 has already handed in this work, so Ana can't leave it.");
    expect(
      frozenMoveProblem(
        frozenMoves({ s2: "g1" }, { s2: "g2" }),
        found,
        names,
        groupName,
      ),
    ).toBeNull();
  });
  it("notes the groups that have submitted", () => {
    expect(submittedGroupsNote(0)).toBeNull();
    expect(submittedGroupsNote(1)).toMatch(/^1 group has already submitted/);
    expect(submittedGroupsNote(3)).toMatch(/^3 groups have already submitted/);
  });
});

describe("the staff roster of a group assignment", () => {
  const roster = [
    { uid: "s1", name: "Ana" },
    { uid: "s2", name: "Ben" },
    { uid: "s3", name: "Cy" },
    { uid: "s4", name: "Di" },
  ];
  const set = {
    groups: [
      { id: "g2", name: "Group 2", order: 1 },
      { id: "g1", name: "Group 1", order: 0 },
    ],
    memberGroup: { s1: "g1", s2: "g1", s3: "g2" },
  };
  it("shows each group's members from the set until it submits, then the frozen ones", () => {
    const sub = {
      id: "g1",
      groupName: "Group 1",
      memberIds: ["s1"],
      submittedBy: "s1",
      status: "submitted",
    };
    const { groups, alone } = buildGroupRoster(set, roster, {
      g1: sub as unknown as GroupSubmission,
    });
    expect(groups.map((g) => g.name)).toEqual(["Group 1", "Group 2"]);
    expect(groups[0].members.map((m) => m.name)).toEqual(["Ana"]);
    expect(groups[0].joinedAfter.map((m) => m.name)).toEqual(["Ben"]);
    expect(groups[0].submittedByName).toBe("Ana");
    expect(groups[1].members.map((m) => m.name)).toEqual(["Cy"]);
    // Ben joined after the group submitted and Di is in no group: both hand in alone (GW13).
    expect(alone.map((s) => s.name)).toEqual(["Ben", "Di"]);
  });
  it("tells when a group's parents changed", () => {
    expect(parentsDiffer(["p1", "p2"], ["p2", "p1"])).toBe(false);
    expect(parentsDiffer(["p1"], ["p1", "p3"])).toBe(true);
  });
});

describe("the assignment delete warning", () => {
  it("counts groups' submissions alongside students'", () => {
    const text = assignmentDeleteWarning({
      submissions: 1,
      groups: 2,
      results: 0,
    });
    expect(text).toContain(
      "1 student's submission and 2 groups' submissions, with every attempt and file",
    );
  });
});

describe("a saved group assignment keeps its class, subject and term", () => {
  it("locks the fields and saves the stored ones", () => {
    expect(flat(formRaw)).toContain(flat('const lockPlace = type === "update" && !!data?.groupWork;'));
    expect(flat(submitRaw)).toContain(flat("const formData = keepLockedPlace(formInput, p.data, !!p.lockPlace);"));
  });
});

describe("deleting a set", () => {
  it("turns Delete off only for a reusable set in use", () => {
    expect(setDeleteNote({ kind: "reusable", assignmentIds: ["a1", "a2"] })).toBe(setInUseMessage(2));
    expect(setDeleteNote({ kind: "reusable", assignmentIds: [] })).toBeNull();
    // A set for one assignment keeps Delete on: the delete reads its assignment first.
    expect(setDeleteNote({ kind: "assignment", assignmentId: "a1" })).toBeNull();
  });
  it("checks a set for one assignment before removing any view, and names a refused read", () => {
    const body = flat(saveSetRaw.slice(saveSetRaw.indexOf("export async function deleteGroupSet")));
    expect(body.indexOf(flat("if (await oneOffSetInUse(institutionId, fresh))"))).toBeGreaterThan(-1);
    expect(body.indexOf(flat("if (await oneOffSetInUse(institutionId, fresh))"))).toBeLessThan(
      body.indexOf(flat("await writeViewBatches(")),
    );
    expect(flat(saveSetRaw)).toContain(flat("throw new GroupSetsInUseError(ONE_OFF_CANT_CHECK_MESSAGE);"));
  });
});
