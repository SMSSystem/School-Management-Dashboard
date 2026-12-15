import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  formerMembers,
  needsRebuild,
  viewDiff,
} from "../groupSets/rebuildViews";
import type { GroupSetBody } from "../groupSets/types";
import rebuildSource from "../groupSets/rebuildViews.ts?raw";
import { flat } from "./sourceText";

// Rebuild group details (GROUP_WORK_SPEC.md 7.4, PR W1b): when the views are out of step, and what a rebuild writes.

const roster = [
  { uid: "a", name: "Ann" },
  { uid: "b", name: "Ben" },
  { uid: "c", name: "Cy" },
];
const body: GroupSetBody = {
  name: "Pairs",
  groups: [
    { id: "g1", name: "Red", order: 0 },
    { id: "g2", name: "Blue", order: 1 },
  ],
  memberGroup: { a: "g1", b: "g1", c: "g2" },
};
const parents = new Map([["a", ["pa"]]]);
const goodGroups = new Map([
  [
    "g1",
    {
      name: "Red",
      memberIds: ["a", "b"],
      memberNames: ["Ann", "Ben"],
      parentIds: ["pa"],
    },
  ],
  [
    "g2",
    { name: "Blue", memberIds: ["c"], memberNames: ["Cy"], parentIds: [] },
  ],
]);
const goodMembers = new Map([
  ["a", { groupId: "g1", groupName: "Red", memberCount: 2 }],
  ["b", { groupId: "g1", groupName: "Red", memberCount: 2 }],
  ["c", { groupId: "g2", groupName: "Blue", memberCount: 1 }],
]);

describe("rebuild group details", () => {
  it("says nothing is wrong when the counts match and every member is on the roster", () => {
    expect(needsRebuild(body, roster, { groupViews: 2, memberViews: 3 })).toBe(
      false,
    );
  });

  it("flags a missing view, an extra view, or a member who left the class", () => {
    expect(needsRebuild(body, roster, { groupViews: 1, memberViews: 3 })).toBe(
      true,
    );
    expect(needsRebuild(body, roster, { groupViews: 2, memberViews: 4 })).toBe(
      true,
    );
    const left = { ...body, memberGroup: { ...body.memberGroup, gone: "g2" } };
    expect(formerMembers(left, roster)).toEqual(["gone"]);
    expect(needsRebuild(left, roster, { groupViews: 2, memberViews: 3 })).toBe(
      true,
    );
  });

  it("writes nothing when the stored views already match", () => {
    const diff = viewDiff(body, roster, parents, {
      groupViews: goodGroups,
      memberViews: goodMembers,
    });
    expect(diff.groupViews).toEqual({ write: [], remove: [] });
    expect(diff.memberViews).toEqual({ write: [], remove: [] });
  });

  it("writes missing and stale views, and deletes views the set no longer has", () => {
    const groups = new Map(goodGroups);
    groups.delete("g2");
    groups.set("old", {
      name: "Old",
      memberIds: [],
      memberNames: [],
      parentIds: [],
    });
    const members = new Map(goodMembers);
    members.set("c", { groupId: "g2", groupName: "Green", memberCount: 1 });
    members.set("gone", { groupId: "g1", groupName: "Red", memberCount: 3 });
    const diff = viewDiff(body, roster, parents, {
      groupViews: groups,
      memberViews: members,
    });
    expect(diff.groupViews.write.map(([id]) => id)).toEqual(["g2"]);
    expect(diff.groupViews.remove).toEqual(["old"]);
    expect(diff.memberViews.write).toEqual([
      ["c", { groupId: "g2", groupName: "Blue", memberCount: 1 }],
    ]);
    expect(diff.memberViews.remove).toEqual(["gone"]);
  });

  it("takes students who left out of the set, with the save's conflict check, before rewriting the views", () => {
    const src = flat(rebuildSource);
    expect(src).toContain(flat("throw new GroupSetConflictError("));
    expect(src.indexOf(flat("await dropFormerMembers("))).toBeLessThan(
      src.indexOf(flat('getDocs(collection(ref, "groupViews"))')),
    );
  });
});
