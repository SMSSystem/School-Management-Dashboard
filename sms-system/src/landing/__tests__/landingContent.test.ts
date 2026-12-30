import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ATTENDANCE_STATE_LABELS } from "@/lib/attendanceStates";
import {
  SHOT_WIDTHS,
  hero,
  register,
  stories,
  steps,
  type ShotName,
} from "../content";

// Content checks for the landing page: every screenshot has real alt text and exists in every theme and width the page
// asks for, and every link to another site goes through OutsideLink (the repo rule; components/OutsideLink.tsx).

const sources = import.meta.glob("../**/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
const shotsDir = fileURLToPath(
  new URL("../../../public/landing/shots/", import.meta.url),
);

describe("landing page content", () => {
  it("gives every screenshot a specific description", () => {
    const alts = [
      hero.shotAlt,
      hero.phoneShotAlt,
      ...stories.map((s) => s.alt),
      ...steps.map((s) => s.alt),
    ];
    for (const alt of alts) {
      expect(alt.length, alt).toBeGreaterThan(30);
      expect(alt, alt).not.toMatch(/^(image|screenshot|picture) of/i);
    }
    expect(new Set(alts).size).toBe(alts.length);
  });

  it("has every screenshot it uses, light and dark, at every width", () => {
    const names = new Set<ShotName>([
      hero.shot,
      ...stories.map((s) => s.shot),
      ...steps.map((s) => s.shot),
    ]);
    for (const name of names)
      for (const theme of ["", "-dark"])
        for (const w of SHOT_WIDTHS) {
          const file = `${name}${theme}-${w}.webp`;
          expect(existsSync(shotsDir + file), file).toBe(true);
        }
    for (const file of [
      "attendance-mobile.webp",
      "attendance-mobile-dark.webp",
    ])
      expect(existsSync(shotsDir + file), file).toBe(true);
  });

  it("keeps no screenshot file the page does not use", () => {
    const used = new Set<string>([
      "attendance-mobile.webp",
      "attendance-mobile-dark.webp",
    ]);
    for (const name of [
      hero.shot,
      ...stories.map((s) => s.shot),
      ...steps.map((s) => s.shot),
    ])
      for (const theme of ["", "-dark"])
        for (const w of SHOT_WIDTHS) used.add(`${name}${theme}-${w}.webp`);
    for (const file of readdirSync(shotsDir))
      expect(used.has(file), `${file} is not used by the page`).toBe(true);
  });

  it("opens other sites only through OutsideLink, never a bare target=_blank", () => {
    for (const [file, src] of Object.entries(sources))
      expect(src, file).not.toContain('target="_blank"');
  });
});

// The live register mock (7.3, LR39): eight invented students, filled with Present, then one absent, one late and one
// sick, as its description says. Its marks must be real app marks, and no name may come from the demo school.
describe("live register", () => {
  const marks = register.students.map((s) => s.mark);
  const count = (m: string) => marks.filter((x) => x === m).length;

  it("has eight different students in A to Z order", () => {
    const names = register.students.map((s) => s.name);
    expect(names).toHaveLength(8);
    expect(new Set(names).size).toBe(8);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it("uses only the app's marks, and ends as its description says", () => {
    for (const m of [...marks, register.fillWith])
      expect(Object.keys(ATTENDANCE_STATE_LABELS)).toContain(m);
    expect(register.fillWith).toBe("P");
    expect([count("P"), count("A"), count("L"), count("S")]).toEqual([
      5, 1, 1, 1,
    ]);
    expect(register.description).toMatch(/one .*absent, one late and one sick/);
  });

  it("invents every name: none is in the demo school's data", () => {
    const seed = ["seedDemoPrimaryLogic.mjs", "seed-demo-primary-school.mjs"]
      .map((f) =>
        readFileSync(new URL(`../../../scripts/${f}`, import.meta.url), "utf8"),
      )
      .join("\n");
    for (const part of register.students.flatMap((s) => s.name.split(" ")))
      expect(new RegExp(`\\b${part}\\b`).test(seed), part).toBe(false);
  });

  it("says when it was saved the way the app does", () => {
    expect(register.saved).toBe(
      `${register.session} register for ${register.date} 2027 saved.`,
    );
  });
});
