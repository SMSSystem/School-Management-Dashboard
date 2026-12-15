import { describe, expect, it } from "vitest";
import {
  groupSizeRange,
  groupSizes,
  makeGroups,
  sizesLabel,
} from "../groupSets/makeGroups";
import type { RosterStudent } from "../groupSets/types";

// Make groups of N (GROUP_WORK_SPEC.md 7.2, PR W1b): sizes, remainders, the order, and the 60-group cap.

const roster = (n: number): RosterStudent[] =>
  Array.from({ length: n }, (_, i) => ({
    uid: `s${String(i + 1).padStart(3, "0")}`,
    name: `Student ${String(i + 1).padStart(3, "0")}`,
  }));

/** A fixed "random" sequence, so a shuffle is the same every run. */
function seeded(seed = 1) {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x - 1) / 2147483646;
  };
}

const sizesOf = (made: ReturnType<typeof makeGroups>) =>
  made.groups.map(
    (g) => Object.values(made.memberGroup).filter((id) => id === g.id).length,
  );

describe("make groups of N", () => {
  it("spreads the students left over across the first groups", () => {
    expect(groupSizes(31, 2)).toEqual([
      ...Array(1).fill(3),
      ...Array(14).fill(2),
    ]);
    expect(groupSizes(10, 3)).toEqual([4, 3, 3]);
    expect(groupSizes(5, 2)).toEqual([3, 2]);
    expect(groupSizes(3, 5)).toEqual([3]);
    expect(groupSizes(0, 2)).toEqual([]);
  });

  it("describes the sizes for the preview", () => {
    expect(sizesLabel(groupSizes(31, 2))).toBe(
      "14 groups of 2 and 1 group of 3",
    );
    expect(sizesLabel([4])).toBe("1 group of 4");
  });

  it("puts every student in exactly one group, named Group 1 onwards", () => {
    const made = makeGroups(roster(31), 2, "random", seeded());
    expect(Object.keys(made.memberGroup)).toHaveLength(31);
    expect(made.groups).toHaveLength(15);
    expect(made.groups.map((g) => g.name)).toEqual(
      Array.from({ length: 15 }, (_, i) => `Group ${i + 1}`),
    );
    expect(made.groups.map((g) => g.order)).toEqual(
      Array.from({ length: 15 }, (_, i) => i),
    );
    expect(new Set(made.groups.map((g) => g.id)).size).toBe(15);
    expect(sizesOf(made)).toEqual([3, ...Array(14).fill(2)]);
  });

  it("keeps the roster's name order for By name, and shuffles the same way for the same random", () => {
    const byName = makeGroups(roster(6), 2, "byName", seeded());
    const [g1, g2] = byName.groups;
    expect(byName.memberGroup.s001).toBe(g1.id);
    expect(byName.memberGroup.s002).toBe(g1.id);
    expect(byName.memberGroup.s003).toBe(g2.id);
    const a = makeGroups(roster(20), 4, "random", seeded(7));
    const b = makeGroups(roster(20), 4, "random", seeded(7));
    expect(sizesOf(a)).toEqual(sizesOf(b));
    const together = (m: typeof a) =>
      m.groups.map((g) =>
        Object.keys(m.memberGroup).filter((u) => m.memberGroup[u] === g.id),
      );
    expect(together(a)).toEqual(together(b));
  });

  it("keeps N between 2 and the class size, and never makes more than 60 groups", () => {
    expect(groupSizeRange(30)).toEqual({ min: 2, max: 30 });
    expect(groupSizeRange(1)).toEqual({ min: 2, max: 2 });
    expect(groupSizeRange(100)).toEqual({ min: 2, max: 100 });
    expect(makeGroups(roster(100), 1, "byName").groups).toHaveLength(50);
    expect(makeGroups(roster(5), 50, "byName").groups).toHaveLength(1);
  });
});
