import { describe, expect, it } from "vitest";
import sidebarSrc from "../../lib/sidebarNav.ts?raw";
import { included } from "../content";

// Everything included (LANDING_REDESIGN_SPEC.md 7.7, LR20, LR24, LR42) against the app's sidebar, read as text so the
// landing page never imports it (icons, role lists). A new sidebar page fails here until it is listed or left out on
// purpose, and an excluded or folded page that is renamed or removed fails too, so neither list goes stale.

const src = sidebarSrc.replace(/\r\n/g, "\n");
const menu = src.slice(
  src.indexOf("export const menuSections"),
  src.indexOf("export const STUDENT_TEMPORARILY_HIDDEN"),
);

/** The sidebar in order: each group's title and its items' labels and ids. */
const sidebar: { title: string; items: { label: string; id: string }[] }[] = [];
const last = <T>(list: T[]) => list[list.length - 1];
for (const m of menu.matchAll(
  /title: "([A-Z]*)"|label: "([^"]+)"|id: "([^"]+)"/g,
)) {
  if (m[1] !== undefined) sidebar.push({ title: m[1], items: [] });
  else if (m[2] !== undefined)
    last(sidebar).items.push({ label: m[2], id: "" });
  else last(last(sidebar).items).id = m[3];
}
const labels = sidebar.flatMap((g) => g.items.map((i) => i.label));

/** Sidebar pages left out of the list on purpose (LR20, LR24). */
const EXCLUDED: Record<string, string> = {
  "Backfill Classes": "LR20: a one-off data-repair tool",
  "Rebuild Summaries": "LR20: a one-off data-repair tool",
  Spectators: "LR20",
  "Password Requests": "LR20",
  Home: "LR24",
  "User Profile": "LR24",
  "Institution Info": "LR24: the read-only School profile",
  "Brand Settings": "LR24: the super admin's",
};

/** The sidebar groups whose pages are listed under another group's name (7.7). */
const FOLDED_GROUPS: Record<string, string> = {
  SYSTEM: "ADMINISTRATION",
  OTHER: "ADMINISTRATION",
};

const items = included.groups.flatMap((g) => g.items);
const groupOf = (label: string) => {
  const title = sidebar.find((g) =>
    g.items.some((i) => i.label === label),
  )!.title;
  return FOLDED_GROUPS[title] ?? title;
};

/** The labels of the sidebar items a `*_TEMPORARILY_HIDDEN` set hides, read from the same file. */
const hidden = (set: string) => {
  const body = src.slice(src.indexOf(`export const ${set}`)).split("]);")[0];
  const ids = [...body.matchAll(/"(tour-sidebar-nav-[\w-]+)"/g)].map(
    (m) => m[1],
  );
  return sidebar.flatMap((g) =>
    g.items.filter((i) => ids.includes(i.id)).map((i) => i.label),
  );
};
const lineFor = (label: string) => items.find((i) => i.from.includes(label));

describe("everything included, against the sidebar", () => {
  it("reads the sidebar", () => {
    expect(sidebar.length).toBeGreaterThan(10);
    expect(labels.length).toBeGreaterThan(40);
  });

  it("lists every sidebar page once, or leaves it out on purpose", () => {
    for (const label of labels) {
      const listed = items.filter((i) => i.from.includes(label)).length;
      const excluded = label in EXCLUDED ? 1 : 0;
      expect(listed + excluded, label).toBe(1);
    }
  });

  it("names only pages the sidebar still has", () => {
    for (const label of [
      ...items.flatMap((i) => i.from),
      ...Object.keys(EXCLUDED),
    ])
      expect(labels, label).toContain(label);
    for (const title of Object.keys(FOLDED_GROUPS))
      expect(sidebar.map((g) => g.title)).toContain(title);
  });

  it("has 34 items in the sidebar's groups and order (7.7)", () => {
    expect(items).toHaveLength(34);
    // The sidebar's groups in order, folded, that have a listed page.
    const listed = new Set(items.flatMap((i) => i.from).map(groupOf));
    const order = [
      ...new Set(sidebar.map((g) => FOLDED_GROUPS[g.title] ?? g.title)),
    ].filter((title) => listed.has(title));
    expect(included.groups.map((g) => g.name.toUpperCase())).toEqual(order);
    for (const group of included.groups)
      for (const i of group.items)
        for (const label of i.from)
          expect(groupOf(label), label).toBe(group.name.toUpperCase());
  });

  it("keeps the app's names, except the fold and the rename (LR24)", () => {
    expect(
      items
        .filter((i) => i.from.length !== 1 || i.from[0] !== i.name)
        .map((i) => [i.name, i.from]),
    ).toEqual([
      ["Attendance at home", ["My Attendance", "Child Attendance"]],
      ["School profile", ["Institution Profile"]],
    ]);
  });

  it("gives every item one short line", () => {
    for (const i of items) {
      expect(i.line.length, i.name).toBeGreaterThanOrEqual(30);
      expect(i.line.length, i.name).toBeLessThanOrEqual(120);
      expect(i.line, i.name).toMatch(/^[A-Z].*\.$/);
      expect(i.line, i.name).not.toMatch(/\d/);
    }
  });

  // A word check, not a reading: it catches "students see", "teachers open" and the like, not every way of saying it,
  // so the lines are still re-read against the app before launch (LANDING_PAGE_SPEC.md, launch checklist).
  it("never says a role sees a page hidden from it for now", () => {
    const claims = (role: string) =>
      new RegExp(
        `\\b${role}s?\\b[^.]*\\b(see|sees|open|opens|download|read|view)\\b`,
        "i",
      );
    for (const [set, role] of [
      ["STUDENT_TEMPORARILY_HIDDEN", "student"],
      ["TEACHER_TEMPORARILY_HIDDEN", "teacher"],
    ]) {
      const labels = hidden(set);
      expect(labels.length, set).toBeGreaterThan(0);
      // A hidden page that is left out of the list has no line to check.
      for (const label of labels.filter((l) => !(l in EXCLUDED))) {
        const item = lineFor(label);
        expect(item, label).toBeDefined();
        expect(item!.line, label).not.toMatch(claims(role));
      }
    }
  });

  it("links Import Data to its section, and nothing else", () => {
    expect(items.filter((i) => i.href)).toEqual([
      expect.objectContaining({ name: "Import Data", href: "#import" }),
    ]);
  });
});
