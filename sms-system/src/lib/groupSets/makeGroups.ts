import { newGroupId } from "./setPlanner";
import {
  GROUP_SET_LIMITS,
  type GroupEntry,
  type GroupSetBody,
  type RosterStudent,
} from "./types";

// Make groups of N (GROUP_WORK_SPEC.md section 7.2, GW20; owner, 2026-12-15): new groups for the whole roster, which
// replace the set's groups. floor(students / N) groups, at least one; the students left over join the first groups one
// each, so 31 students in groups of 2 make 14 pairs and one group of 3. Nothing is saved until the teacher saves.

export type MakeOrder = "random" | "byName";

/** The smallest and largest N that make sense for this many students (at most 60 groups, at least one). */
export function groupSizeRange(count: number): { min: number; max: number } {
  const max = Math.max(2, count);
  const min = Math.min(
    max,
    Math.max(2, Math.ceil(count / GROUP_SET_LIMITS.groups)),
  );
  return { min, max };
}

/** The roster in the chosen order: by name, or shuffled (Fisher–Yates, with `random` passed in for tests). */
function ordered(
  roster: readonly RosterStudent[],
  order: MakeOrder,
  random: () => number,
): RosterStudent[] {
  if (order === "byName") return [...roster];
  const out = [...roster];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How many students go in each group, in order: floor(count / n) groups, the extras one each to the first ones. */
export function groupSizes(count: number, n: number): number[] {
  if (count <= 0) return [];
  const groups = Math.max(1, Math.floor(count / n));
  const base = Math.floor(count / groups);
  const extra = count % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

/** "14 groups of 2 and 1 group of 3", for the preview. */
export function sizesLabel(sizes: readonly number[]): string {
  const counts = new Map<number, number>();
  for (const s of sizes) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([size, k]) => `${k} ${k === 1 ? "group" : "groups"} of ${size}`)
    .join(" and ");
}

/** The new groups and who is in each, for the whole roster. */
export function makeGroups(
  roster: readonly RosterStudent[],
  n: number,
  order: MakeOrder,
  random: () => number = Math.random,
): Pick<GroupSetBody, "groups" | "memberGroup"> {
  const { min, max } = groupSizeRange(roster.length);
  const size = Math.min(max, Math.max(min, Math.floor(n)));
  const students = ordered(roster, order, random);
  const groups: GroupEntry[] = [];
  const memberGroup: Record<string, string> = {};
  let next = 0;
  groupSizes(students.length, size).forEach((count, i) => {
    const id = newGroupId(random);
    groups.push({ id, name: `Group ${i + 1}`, order: i });
    for (const s of students.slice(next, next + count)) memberGroup[s.uid] = id;
    next += count;
  });
  return { groups, memberGroup };
}
