import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// landing.css writes the dark colour set twice: for `.dark` (JavaScript on) and for the device setting with
// JavaScript off. `light-dark()` would remove the copy, but it would drop dark mode on Safari 16.4–17.4 (LR14 in
// docs/miscellaneous-specs/LANDING_REDESIGN_SPEC.md), so the copy stays and this test keeps the two identical (P2).

// Read from disk: Vitest hands CSS files to its CSS pipeline, so `?raw` gives an empty string. Windows checkouts
// may have CRLF line endings.
const css = readFileSync(
  new URL("../landing.css", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

/** The declarations of the first `selector { ... }` block found at or after `from`, as sorted "name: value" lines. */
function declarations(selector: string, from = 0): string[] {
  const start = css.indexOf(`${selector} {`, from);
  if (start < 0) return [];
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css
    .slice(open + 1, close)
    .split(";")
    .map((d) =>
      d
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim()
        .replace(/\s+/g, " "),
    )
    .filter(Boolean)
    .sort();
}

describe("landing.css dark tokens", () => {
  const jsOn = declarations("\n.dark");
  const media = css.indexOf(
    "@media (prefers-color-scheme: dark) {\n  html:not(.js)",
  );
  const jsOff = declarations("html:not(.js)", media);

  it("finds both dark blocks", () => {
    expect(media).toBeGreaterThan(0);
    expect(jsOn.length).toBeGreaterThan(10);
    expect(jsOff.length).toBeGreaterThan(10);
  });

  it("sets the same tokens to the same values with JavaScript on and off", () => {
    expect(jsOff).toEqual(jsOn);
  });

  it("sets in dark every token the light theme sets", () => {
    const names = (lines: string[]) => lines.map((l) => l.split(":")[0]);
    expect(names(jsOn)).toEqual(names(declarations(":root")));
  });
});
