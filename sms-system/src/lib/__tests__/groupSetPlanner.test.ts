import { describe, expect, it } from "vitest";
import {
  addGroup,
  cleanBody,
  groupNameProblem,
  hasChanges,
  membersByGroup,
  moveGroup,
  movedCount,
  moveStudent,
  newGroupId,
  nextGroupName,
  removeGroup,
  renameGroup,
  setProblems,
  setWarnings,
  sortedGroups,
  unassigned,
} from "../groupSets/setPlanner";
import { GROUP_SET_LIMITS, type GroupSetBody } from "../groupSets/types";

// The Student Groups editor's changes (GROUP_WORK_SPEC.md section 7.2, PR W1a).

const roster = [
  { uid: "s1", name: "Ann" },
  { uid: "s2", name: "Ben" },
  { uid: "s3", name: "Cal" },
  { uid: "s4", name: "Dee" },
];

const empty: GroupSetBody = {
  name: "Science pairs",
  groups: [],
  memberGroup: {},
};

const twoGroups = (): GroupSetBody =>
  moveStudent(
    moveStudent(
      moveStudent(addGroup(addGroup(empty, "g1"), "g2"), "s1", "g1"),
      "s2",
      "g1",
    ),
    "s3",
    "g2",
  );

describe("group set planner", () => {
  it("adds groups named Group 1, Group 2… at the end, and never changes the body it was given", () => {
    const one = addGroup(empty, "g1");
    const two = addGroup(one, "g2");
    expect(empty.groups).toEqual([]);
    expect(sortedGroups(two.groups)).toEqual([
      { id: "g1", name: "Group 1", order: 0 },
      { id: "g2", name: "Group 2", order: 1 },
    ]);
  });

  it("skips a Group N name already used and stops at the 60-group limit", () => {
    expect(nextGroupName([{ id: "x", name: "group 2", order: 0 }])).toBe(
      "Group 3",
    );
    let body = empty;
    for (let i = 0; i < GROUP_SET_LIMITS.groups + 5; i += 1)
      body = addGroup(body, `g${i}`);
    expect(body.groups).toHaveLength(GROUP_SET_LIMITS.groups);
  });

  it("keeps each student in one group by construction (GW5): moving replaces their group", () => {
    let body = twoGroups();
    body = moveStudent(body, "s1", "g2");
    expect(body.memberGroup).toEqual({ s1: "g2", s2: "g1", s3: "g2" });
    expect(moveStudent(body, "s1", null).memberGroup).toEqual({
      s2: "g1",
      s3: "g2",
    });
    expect(moveStudent(body, "s1", "nope")).toBe(body);
  });

  it("unassigns a removed group's members and closes the gap in the order", () => {
    const body = removeGroup(addGroup(twoGroups(), "g3"), "g2");
    expect(body.memberGroup).toEqual({ s1: "g1", s2: "g1" });
    expect(sortedGroups(body.groups).map((g) => [g.id, g.order])).toEqual([
      ["g1", 0],
      ["g3", 1],
    ]);
  });

  it("moves a group up or down, and does nothing at either end", () => {
    const body = twoGroups();
    expect(
      sortedGroups(moveGroup(body, "g2", -1).groups).map((g) => g.id),
    ).toEqual(["g2", "g1"]);
    expect(moveGroup(body, "g1", -1)).toBe(body);
    expect(moveGroup(body, "g2", 1)).toBe(body);
  });

  it("lists each group's members in name order and the students in no group", () => {
    const body = twoGroups();
    expect(
      membersByGroup(body, roster)
        .get("g1")
        ?.map((s) => s.name),
    ).toEqual(["Ann", "Ben"]);
    expect(unassigned(body, roster).map((s) => s.uid)).toEqual(["s4"]);
  });

  it("warns about students left out and groups of one, in plain words", () => {
    expect(setWarnings(twoGroups(), roster).map((w) => w.text)).toEqual([
      "1 student isn't in a group yet.",
      "Cal is the only member of Group 2.",
    ]);
    const none = setWarnings(empty, roster)[0];
    expect(none).toMatchObject({
      kind: "unassigned",
      count: 4,
      text: "4 students aren't in a group yet.",
    });
  });

  it("refuses a missing or long set name, empty, long or repeated group names and the size limits", () => {
    expect(setProblems(twoGroups())).toEqual([]);
    expect(setProblems({ ...empty, name: "  " })).toEqual([
      "Give the set a name.",
    ]);
    expect(setProblems({ ...empty, name: "x".repeat(81) })[0]).toMatch(
      /longer than 80/,
    );
    const named = (name: string) => renameGroup(twoGroups(), "g2", name);
    expect(setProblems(named(""))).toEqual(["Every group needs a name."]);
    expect(setProblems(named("x".repeat(41)))[0]).toMatch(/longer than 40/);
    expect(setProblems(named("group 1"))).toEqual([
      'Two groups are called "group 1".',
    ]);
    // The Rename group dialog's check: the group's own name is fine, another's is not, in any letter case.
    const groups = twoGroups().groups;
    expect(groupNameProblem(groups, "g2", "Group 2")).toBeNull();
    expect(groupNameProblem(groups, "g2", "  Reds ")).toBeNull();
    expect(groupNameProblem(groups, "g2", "GROUP 1")).toBe(
      'Another group is already called "GROUP 1".',
    );
    expect(groupNameProblem(groups, "g2", " ")).toBe(
      "Every group needs a name.",
    );
    expect(groupNameProblem(groups, "g2", "x".repeat(41))).toMatch(
      /longer than 40/,
    );
    const crowd = Object.fromEntries(
      Array.from({ length: 101 }, (_, i) => [`u${i}`, "g1"]),
    );
    expect(setProblems({ ...twoGroups(), memberGroup: crowd })).toContain(
      "A set can hold at most 100 students.",
    );
  });

  it("cleans the body for saving: trims names and drops members of missing groups or off the roster", () => {
    const body: GroupSetBody = {
      name: " Pairs ",
      groups: [{ id: "g1", name: " Red ", order: 4 }],
      memberGroup: { s1: "g1", gone: "g1", s2: "deleted" },
    };
    expect(cleanBody(body, roster)).toEqual({
      name: "Pairs",
      groups: [{ id: "g1", name: "Red", order: 0 }],
      memberGroup: { s1: "g1" },
    });
  });

  it("counts moved students and notices any unsaved change", () => {
    const before = twoGroups();
    const after = moveStudent(moveStudent(before, "s4", "g2"), "s1", null);
    expect(movedCount(before, after)).toBe(2);
    expect(hasChanges(before, before)).toBe(false);
    expect(hasChanges(before, renameGroup(before, "g1", "Red"))).toBe(true);
    expect(hasChanges(before, moveGroup(before, "g2", -1))).toBe(true);
  });

  it("makes ten-character lowercase ids", () => {
    expect(newGroupId(() => 0)).toBe("aaaaaaaaaa");
    expect(newGroupId()).toMatch(/^[a-z0-9]{10}$/);
  });
});
