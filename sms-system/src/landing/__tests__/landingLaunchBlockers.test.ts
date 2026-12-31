import { describe, expect, it } from "vitest";
import {
  findLaunchBlockers,
  readLandingSources,
} from "../../../scripts/landingLaunchBlockers.mjs";
import buildSrc from "../../../scripts/landingBuild.mjs?raw";
import { flat } from "../../lib/__tests__/sourceText";

// The launch guard (LANDING_REDESIGN_SPEC.md, 7.8): the production build fails while landing source still has copy
// marked as not yet true ("UNSHIPPED: <feature-id>") or not yet approved ("OWNER REVIEW").

describe("findLaunchBlockers", () => {
  it("finds both markers in every comment form, mid-sentence too, with the line", () => {
    const text = [
      "// UNSHIPPED: lesson-notes-to-assignments",
      "/* drafts, OWNER REVIEW: all copy */",
      "const a = 1;",
      "{/* UNSHIPPED: some-feature */}",
      " * a block comment line, OWNER REVIEW mid-sentence",
    ].join("\n");
    expect(findLaunchBlockers([{ path: "src/landing/x.tsx", text }])).toEqual([
      { path: "src/landing/x.tsx", line: 1, marker: "UNSHIPPED" },
      { path: "src/landing/x.tsx", line: 2, marker: "OWNER REVIEW" },
      { path: "src/landing/x.tsx", line: 4, marker: "UNSHIPPED" },
      { path: "src/landing/x.tsx", line: 5, marker: "OWNER REVIEW" },
    ]);
  });

  it("counts lines the same with Windows line endings", () => {
    const text = "a\r\nb\r\n// OWNER REVIEW\r\n";
    expect(findLaunchBlockers([{ path: "src/landing/y.ts", text }])).toEqual([
      { path: "src/landing/y.ts", line: 3, marker: "OWNER REVIEW" },
    ]);
  });

  it("skips files under __tests__, which may name the markers", () => {
    expect(
      findLaunchBlockers([
        { path: "src/landing/__tests__/a.test.ts", text: "// UNSHIPPED" },
        { path: "src\\landing\\__tests__\\b.test.ts", text: "OWNER REVIEW" },
        { path: "src/landing/clean.ts", text: "export const ok = 1;" },
      ]),
    ).toEqual([]);
  });

  it("finds today's three markers, and no others: content.ts's header, the unshipped lesson-notes line and the FAQ's contact route", () => {
    const sources = readLandingSources(process.cwd());
    expect(sources.some((s) => s.path === "src/landing/content.ts")).toBe(true);
    expect(sources.every((s) => !/\.woff2$/.test(s.path))).toBe(true);
    const blockers = findLaunchBlockers(sources);
    expect(blockers).toContainEqual({
      path: "src/landing/content.ts",
      line: 2,
      marker: "OWNER REVIEW",
    });
    expect(blockers).toContainEqual(
      expect.objectContaining({
        path: "src/landing/content/workflows.ts",
        marker: "UNSHIPPED",
      }),
    );
    // LR-D3a: "How do we get started?" waits for the contact route, which comes at launch (LR43).
    expect(blockers).toContainEqual(
      expect.objectContaining({
        path: "src/landing/content/faq.ts",
        marker: "OWNER REVIEW",
      }),
    );
    // A new marker is a deliberate change: add it here, with the reason, so a launch blocker never slips in unseen.
    expect(blockers).toHaveLength(3);
  });
});

describe("the landing build", () => {
  it("runs the guard on production builds only, and fails the build on any marker", () => {
    const src = flat(buildSrc);
    expect(src).toContain(
      flat(`import {
  findLaunchBlockers,
  readLandingSources,
} from "./landingLaunchBlockers.mjs";`),
    );
    expect(src).toContain(
      flat(`if (process.env.VERCEL_ENV === "production") {
        const blockers = findLaunchBlockers(readLandingSources(root));
        if (blockers.length) {`),
    );
    // The list is printed before the build fails, since vite-plugin-pwa's own error would otherwise hide it.
    expect(src).toContain(
      flat(`console.error(message);
          this.error(message);`),
    );
  });
});
