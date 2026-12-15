import { describe, expect, it } from "vitest";
import { addGroup, moveStudent, renameGroup } from "../groupSets/setPlanner";
import type { GroupSetBody } from "../groupSets/types";
import {
  buildGroupViews,
  buildMemberViews,
  changedViews,
  planViews,
  withParents,
} from "../groupSets/views";

// The views students and parents read (GROUP_WORK_SPEC.md section 4.2, PR W1a): names for members, the group's name
// and size for parents (GW14), and only what changed written on save.

const roster = [
  { uid: "s1", name: "Ann" },
  { uid: "s2", name: "Ben" },
  { uid: "s3", name: "Cal" },
];

const body = (): GroupSetBody =>
  moveStudent(
    moveStudent(
      moveStudent(
        addGroup(
          addGroup({ name: "Pairs", groups: [], memberGroup: {} }, "g1"),
          "g2",
        ),
        "s1",
        "g1",
      ),
      "s2",
      "g1",
    ),
    "s3",
    "g2",
  );

const parents = new Map([
  ["s1", ["p1"]],
  ["s2", ["p2", "p1"]],
]);

describe("group set views", () => {
  it("gives each group its members' names and their parents, without repeats", () => {
    expect(buildGroupViews(body(), roster, parents).get("g1")).toEqual({
      name: "Group 1",
      memberIds: ["s1", "s2"],
      memberNames: ["Ann", "Ben"],
      parentIds: ["p1", "p2"],
    });
  });

  it("gives each member only their group's name and size", () => {
    const views = buildMemberViews(body(), roster);
    expect(views.get("s3")).toEqual({
      groupId: "g2",
      groupName: "Group 2",
      memberCount: 1,
    });
    expect(views.get("s1")).toEqual({
      groupId: "g1",
      groupName: "Group 1",
      memberCount: 2,
    });
    expect(Object.keys(views.get("s1") ?? {})).not.toContain("memberNames");
  });

  it("writes only new or different views and deletes the ones no longer wanted", () => {
    const before = new Map([
      ["a", { n: 1 }],
      ["b", { n: 2 }],
    ]);
    const after = new Map([
      ["a", { n: 1 }],
      ["b", { n: 3 }],
      ["c", { n: 4 }],
    ]);
    expect(changedViews(before, after)).toEqual({
      write: [
        ["b", { n: 3 }],
        ["c", { n: 4 }],
      ],
      remove: [],
    });
    expect(changedViews(after, before).remove).toEqual(["c"]);
  });

  it("plans every view for a new set, and asks for the parents of its members", () => {
    const plan = planViews(null, body(), roster);
    expect(plan.groupViews.write.map(([id]) => id)).toEqual(["g1", "g2"]);
    expect(plan.memberViews.write.map(([id]) => id).sort()).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
    expect(plan.needParentsFor.sort()).toEqual(["s1", "s2", "s3"]);
  });

  it("touches only the changed groups and members when one student moves", () => {
    const before = body();
    const plan = planViews(before, moveStudent(before, "s2", "g2"), roster);
    expect(plan.groupViews.write.map(([id]) => id)).toEqual(["g1", "g2"]);
    expect(plan.memberViews.write.map(([id]) => id).sort()).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
    const renamed = planViews(before, renameGroup(before, "g2", "Red"), roster);
    expect(renamed.groupViews.write.map(([id]) => id)).toEqual(["g2"]);
    expect(renamed.memberViews.write.map(([id]) => id)).toEqual(["s3"]);
    expect(planViews(before, before, roster)).toEqual({
      groupViews: { write: [], remove: [] },
      memberViews: { write: [], remove: [] },
      needParentsFor: [],
    });
  });

  it("deletes the views of a student who left the class, and of a removed group", () => {
    const before = moveStudent(body(), "gone", "g2");
    const after = {
      ...body(),
      groups: body().groups.filter((g) => g.id !== "g2"),
      memberGroup: { s1: "g1", s2: "g1" },
    };
    const plan = planViews(before, after, roster);
    expect(plan.groupViews.remove).toEqual(["g2"]);
    expect(plan.memberViews.remove.sort()).toEqual(["gone", "s3"]);
  });

  it("fills in parent links only for the views it writes", () => {
    const [[, view]] = withParents(
      [
        [
          "g1",
          {
            name: "G",
            memberIds: ["s1", "s2"],
            memberNames: [],
            parentIds: [],
          },
        ],
      ],
      parents,
    );
    expect(view.parentIds).toEqual(["p1", "p2"]);
  });
});
