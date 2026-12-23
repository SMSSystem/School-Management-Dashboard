import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import shell from "../../components/PublicPageShell.tsx?raw";
import { flat } from "./sourceText";

// CSS imported with ?raw goes through Vite's CSS pipeline, so read the file itself, as dialogsTopLayer.test.ts does.
const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

// The signed-out pages scale with the screen past 1440px, on the dialogs' curve (login page redesign L11). Tailwind 4's
// utilities read its theme variables where they are used, so .public-scale re-sets them from --public-unit.

const block = (() => {
  const at = css.indexOf(".public-scale {");
  return flat(css.slice(at, css.indexOf("}", at)));
})();

describe("signed-out page scaling", () => {
  it("puts every signed-out page inside the scaled shell", () => {
    expect(shell).toContain('className="public-scale ');
  });

  // The same curve as the dialogs, written in dvw on these pages (the owner's choice, v2.121.0); the dialogs still use
  // vw until BACKLOG "Dialog and page sizes in dvw".
  it("uses the dialogs' curve, with no upper limit", () => {
    expect(block).toContain(
      flat("--public-unit: max(1rem, calc(0.5rem + 0.556dvw));"),
    );
    expect(flat(css)).toContain(
      flat("--dialog-unit: max(1rem, calc(0.5rem + 0.556vw));"),
    );
  });

  it.each([
    ["--spacing", "calc(var(--public-unit) * 0.25)"],
    ["--text-xs", "calc(var(--public-unit) * 0.75)"],
    ["--text-sm", "calc(var(--public-unit) * 0.875)"],
    ["--text-base", "var(--public-unit)"],
    ["--text-xl", "calc(var(--public-unit) * 1.25)"],
    ["--text-2xl", "calc(var(--public-unit) * 1.5)"],
    ["--radius-lg", "calc(var(--public-unit) * 0.5)"],
    ["--radius-2xl", "var(--public-unit)"],
    ["--container-xl", "calc(var(--public-unit) * 36)"],
    ["--container-2xl", "calc(var(--public-unit) * 42)"],
  ])("scales %s, equal to Tailwind's default at 16px", (name, value) => {
    expect(block).toContain(flat(`${name}: ${value};`));
  });
});
