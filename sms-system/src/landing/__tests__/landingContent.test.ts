import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ATTENDANCE_STATE_LABELS } from "@/lib/attendanceStates";
import { IMPLEMENTED_TARGETS } from "@/lib/importConfig";
import { validateGradebookScores } from "@/lib/importGradebook";
import { flat } from "@/lib/__tests__/sourceText";
import uploadStepSrc from "../../scenes/(dashboard)/import/UploadStep.tsx?raw";
import summaryStepSrc from "../../scenes/(dashboard)/import/SummaryStep.tsx?raw";
import doneStepSrc from "../../scenes/(dashboard)/import/DoneStep.tsx?raw";
import sidebarNavSrc from "../../lib/sidebarNav.ts?raw";
import { ASSIGNMENT_VALUE_TYPE_LABELS } from "@/types/assessment";
import {
  SHOT_WIDTHS,
  hero,
  importData,
  nav,
  register,
  roles,
  stories,
  steps,
  trust,
  workflows,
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
      ...roles.items.map((r) => r.alt),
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
      ...roles.items.map((r) => r.shot),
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
      ...roles.items.map((r) => r.shot),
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
// The demo school's seed, so mock names can be checked against it: every name on the page is invented.
const seed = ["seedDemoPrimaryLogic.mjs", "seed-demo-primary-school.mjs"]
  .map((f) =>
    readFileSync(new URL(`../../../scripts/${f}`, import.meta.url), "utf8"),
  )
  .join("\n");
const inSeed = (part: string) => new RegExp(`\\b${part}\\b`).test(seed);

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
    for (const part of register.students.flatMap((s) => s.name.split(" ")))
      expect(inSeed(part), part).toBe(false);
  });

  it("says when it was saved the way the app does", () => {
    expect(register.saved).toBe(
      `${register.session} register for ${register.date} 2027 saved.`,
    );
  });
});

describe("workflow cards", () => {
  const { cards, mocks } = workflows;

  it("runs Plan, Assignments, Exams, Gradebook, Report cards, each feeding the next", () => {
    expect(cards.map((c) => c.label)).toEqual([
      "Plan",
      "Assignments",
      "Exams",
      "Gradebook",
      "Report cards",
    ]);
    // Assignments and exams both feed the Gradebook; every other card feeds the one after it.
    expect(cards.map((c) => c.next)).toEqual([
      "Assignments",
      "Gradebook",
      "Gradebook",
      "Report cards",
      undefined,
    ]);
    expect(cards[cards.length - 1].last).toBeTruthy();
  });

  it("gives every card its heading, text and mock description", () => {
    for (const c of cards) {
      expect(c.title.length, c.id).toBeGreaterThan(5);
      expect(c.body.length, c.id).toBeGreaterThan(40);
      expect(c.description.length, c.id).toBeGreaterThan(40);
    }
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  });

  it("counts the app's assignment types: fifteen, plus Other", () => {
    const labels = Object.values(ASSIGNMENT_VALUE_TYPE_LABELS);
    expect(labels).toContain("Other");
    expect(labels).toContain(mocks.assignment.type);
    expect(labels.length - 1).toBe(15);
    expect(cards[1].body).toMatch(/^Fifteen types, .* plus Other/);
  });

  it("marks only the lesson-notes line as not built yet", () => {
    expect(cards.filter((c) => c.unshipped).map((c) => c.id)).toEqual(["plan"]);
  });

  it("keeps each mock's numbers consistent with its description", () => {
    const a = mocks.assignment;
    expect(a.criteria.reduce((s, c) => s + c.levels[c.picked], 0)).toBe(18);
    expect(a.criteria.reduce((s, c) => s + Math.max(...c.levels), 0)).toBe(
      a.outOf,
    );
    expect(mocks.exam.answers.reduce((s, x) => s + x.got, 0)).toBe(9);
    expect(mocks.exam.answers.reduce((s, x) => s + x.of, 0)).toBe(10);
    expect(mocks.gradebook.columns.reduce((s, c) => s + c.weight, 0)).toBe(100);
    // Amara's Science grade on the report card is her Gradebook row, weighted.
    const [amara] = mocks.gradebook.rows;
    const science = mocks.gradebook.columns.reduce(
      (s, c, i) => s + (amara.scores[i] / c.outOf) * c.weight,
      0,
    );
    expect(`${Math.round(science)}%`).toBe(mocks.reportCard.subjects[0].grade);
  });

  it("uses only the live register's invented students", () => {
    const names = [
      mocks.assignment.subtitle,
      mocks.exam.subtitle,
      mocks.reportCard.subtitle,
      ...mocks.gradebook.rows.map((r) => r.name),
    ].map((s) => s.split(" · ")[0]);
    const students = register.students.map((s) => s.name);
    for (const n of names) expect(students, n).toContain(n);
    for (const part of names.flatMap((n) => n.split(" ")))
      expect(inSeed(part), part).toBe(false);
  });

  it("is linked from the menu", () => {
    expect(nav).toContainEqual({ label: "Workflows", href: "#workflows" });
  });
});

describe("import section", () => {
  const { mock, tiles } = importData;

  it("lists the app's six import targets, in its words", () => {
    // The app's labels, with "MDDS (Disciplinary Actions)" shown by the words in its brackets.
    const app = IMPLEMENTED_TARGETS.map(
      (t) => /\((.+)\)/.exec(t.label)?.[1] ?? t.label,
    );
    expect(tiles.map((t) => t.label).sort()).toEqual([...app].sort());
    for (const tile of tiles) expect(tile.body.length).toBeGreaterThan(30);
  });

  it("says rows are checked before saving, never all or nothing (LR23)", () => {
    const words = JSON.stringify(importData).toLowerCase();
    expect(importData.body).toContain("checked before anything is saved");
    expect(words).not.toMatch(/all or nothing|all-or-nothing/);
    // No promise of help with the move, and no time or volume figures (LR21).
    expect(words).not.toMatch(
      /we('ll| will) (help|move|migrate)|minutes|hours|\b\d+ (students|rows|records)\b/,
    );
  });

  it("flags the one score over the column's maximum, on the right row", () => {
    const typed = mock.rows.filter((r) => r.typed !== undefined);
    expect(typed).toHaveLength(1);
    const bad = typed[0];
    expect(bad.typed).toBeGreaterThan(mock.outOf);
    for (const r of mock.rows) expect(r.score).toBeLessThanOrEqual(mock.outOf);
    // Row numbers count the header as row 1, as the app's do.
    const row = mock.rows.indexOf(bad) + 2;
    expect(mock.error).toBe(
      `Row ${row}: score (${bad.typed}) exceeds max score (${mock.outOf}) for column "${mock.column}"`,
    );
    expect(mock.errorsLine).toMatch(/^1 row has errors/);
  });

  it("saves the fixed scores, which are the Gradebook mock's Quiz scores", () => {
    const gb = workflows.mocks.gradebook;
    const quiz = gb.columns.findIndex((c) => c.label === mock.column);
    expect(gb.columns[quiz].outOf).toBe(mock.outOf);
    expect(mock.rows.map((r) => [r.name, r.score])).toEqual(
      gb.rows.map((r) => [r.name, r.scores[quiz]]),
    );
    expect(mock.subtitle).toContain(gb.subtitle);
    const n = mock.rows.length;
    expect(mock.summary).toBe(
      `${n} results will be created, 0 will be updated.`,
    );
    expect(mock.done).toBe(`${n} of ${n} documents written successfully.`);
  });

  it("uses the import wizard's own wording, with the plurals written out (LR41)", () => {
    // The score message is the app's own check, run on the typed row.
    const index = mock.rows.findIndex((r) => r.typed !== undefined);
    const bad = mock.rows[index];
    const [error] = validateGradebookScores(
      [
        {
          row: {
            studentName: bad.name,
            className: "Grade 4B",
            subjectName: "Science",
            termName: "Term 2",
            columnLabel: mock.column,
            score: bad.typed!,
            studentId: "s",
            columnId: "c",
          },
          rowNumber: index + 2,
        },
      ],
      new Map([
        [
          "c",
          {
            id: "c",
            label: mock.column,
            maxScore: mock.outOf,
            columnWeight: 1,
            assessmentType: "coursework",
          },
        ],
      ]),
    );
    expect(mock.error).toBe(`Row ${error.row}: ${error.message}`);
    // The other lines, as the wizard writes them, with "(s)" where the mock writes the plural out.
    const pins: [string, string][] = [
      [
        uploadStepSrc,
        "{rowErrors.length} row(s) have errors — fix the file and re-upload:",
      ],
      [uploadStepSrc, "Row {e.row}: {e.message}"],
      [
        summaryStepSrc,
        "{createCount} result(s) will be created, {updateCount} will be updated.",
      ],
      [
        doneStepSrc,
        '{commitResult.done} of {commitResult.total}{" "} {target === "students" ? "student account(s) created" : "document(s) written"} successfully.',
      ],
      [sidebarNavSrc, 'label: "Import Data"'],
    ];
    for (const [src, app] of pins) expect(flat(src)).toContain(flat(app));
    expect(mock.errorsLine).toBe(
      "1 row has errors — fix the file and re-upload:",
    );
    expect(mock.title).toBe("Import Data");
  });

  it("uses only the register's invented students", () => {
    const students = register.students.map((s) => s.name);
    for (const r of mock.rows) expect(students, r.name).toContain(r.name);
    for (const part of mock.rows.flatMap((r) => r.name.split(" ")))
      expect(inSeed(part), part).toBe(false);
  });

  it("is linked from the menu, in place of How it works, and from the trust strip", () => {
    expect(nav.map((n) => n.label)).toEqual([
      "Features",
      "Workflows",
      "Import",
      "Privacy",
      "FAQ",
    ]);
    expect(nav).toContainEqual({ label: "Import", href: "#import" });
    expect(trust.filter((t) => t.href)).toEqual([
      { text: "Imports from your spreadsheets", href: "#import" },
    ]);
  });
});
