import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import flipSource from "../../hooks/useFlip.ts?raw";
import editorSource from "../../scenes/(dashboard)/list/student-groups/[setId]/index.tsx?raw";
import { flat } from "./sourceText";

// The Student Groups motion (GROUP_WORK_SPEC.md 11.4, PR W1b): a moved row slides, new groups fade in, and nothing
// moves when reduced motion is asked for.

describe("student groups motion", () => {
  it("slides a moved row with transform and opacity only, about 150 ms, and only without reduced motion", () => {
    const src = flat(flipSource);
    expect(src).toContain(flat('"(prefers-reduced-motion: no-preference)"'));
    expect(src).toContain(flat("const DURATION_MS = 150;"));
    expect(src).toContain(
      flat("{ transform: `translate(${dx}px, ${dy}px)`, opacity: 0.6 },"),
    );
    expect(src).toContain(flat('{ transform: "none", opacity: 1 }'));
    expect(src).not.toMatch(/\b(top|left|width|height|margin)\s*:/);
  });

  it("measures from the editor's grid and tracks rows by student", () => {
    const src = flat(editorSource);
    expect(src).toContain(flat("rowRef={flip(student.uid)}"));
    expect(src).toContain(flat("ref={root}"));
  });

  it("fades new groups in only without reduced motion", () => {
    const css = flat(
      readFileSync(new URL("../../index.css", import.meta.url), "utf8"),
    );
    expect(css).toContain(
      flat(
        "@media (prefers-reduced-motion: no-preference) { .group-fade-in { animation: group-fade-in 0.15s ease-out both; } }",
      ),
    );
  });
});
