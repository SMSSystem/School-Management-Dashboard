import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

// landing.css writes the dark colour set twice: for `.dark` (JavaScript on) and for the device setting with
// JavaScript off. `light-dark()` would remove the copy, but it would drop dark mode on Safari 16.4–17.4 (LR14 in
// docs/miscellaneous-specs/LANDING_REDESIGN_SPEC.md), so the copy stays and this test keeps the two identical (P2).

// Read from disk: Vitest hands CSS files to its CSS pipeline, so `?raw` gives an empty string. Windows checkouts
// may have CRLF line endings.
const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("../landing.css");
// The drawn sections' styles, split out of landing.css in LR-D2b and loaded right after it (main.tsx).
const sections = read("../landing-sections.css");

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

// The motion rules live in landing-motion.css, loaded after landing.css and landing-sections.css, with the reduced-motion
// backstop last (LANDING_REDESIGN_SPEC.md, section 12). Neither of those sets an animation or transition, so nothing can
// sit after the backstop and slip past it.
describe("landing-motion.css", () => {
  const motion = read("../landing-motion.css");

  it("is imported after landing.css and landing-sections.css", () => {
    const main = read("../main.tsx");
    const imports = [...main.matchAll(/^import "\.\/([\w-]+\.css)";/gm)].map(
      (m) => m[1],
    );
    expect(imports).toEqual([
      "landing.css",
      "landing-sections.css",
      "landing-motion.css",
      "landing-contrast.css",
    ]);
  });

  it("ends with the reduced-motion backstop", () => {
    const last = motion.lastIndexOf("\n@media");
    expect(motion.slice(last)).toMatch(
      /^\n@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation-duration: 0\.01ms !important;/,
    );
  });

  it("holds every animation, transition and keyframe the landing page's CSS sets", () => {
    const rules = (css + sections).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(
      /@keyframes|^\s*(animation|transition)[\w-]*\s*:/m,
    );
    expect(rules).not.toMatch(/\bscroll-behavior/);
  });
});

// The high-contrast rules live in landing-contrast.css, loaded last (LANDING_REDESIGN_SPEC.md, 6.5): one block for a
// visitor asking for more contrast, one for Windows contrast themes, and nothing that opts out of forced colours.
describe("landing-contrast.css", () => {
  const contrast = read("../landing-contrast.css");

  it("holds both high-contrast blocks", () => {
    expect(contrast).toMatch(/^@media \(prefers-contrast: more\) \{/m);
    expect(contrast).toMatch(/^@media \(forced-colors: active\) \{/m);
  });

  it("never opts out of forced colours", () => {
    expect(contrast.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(
      /forced-color-adjust/,
    );
    expect(css).not.toMatch(/forced-color-adjust/);
    expect(sections).not.toMatch(/forced-color-adjust/);
    expect(read("../landing-motion.css")).not.toMatch(/forced-color-adjust/);
  });
});

// Two font families (LR6): Fraunces for display headings, Plus Jakarta Sans for everything else. landing.html
// preloads both, so a third family would load late, and a dropped one would leave a stale preload.
describe("landing fonts", () => {
  const faces = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => ({
    family: /font-family: "([^"]+)"/.exec(m[1])?.[1],
    file: /url\("\.\/assets\/fonts\/([^"]+)"\)/.exec(m[1])?.[1],
  }));

  it("declares exactly Fraunces and Plus Jakarta Sans", () => {
    expect(faces.map((f) => f.family)).toEqual([
      "Fraunces",
      "Plus Jakarta Sans",
    ]);
  });

  it("preloads exactly the declared font files", () => {
    const html = read("../../../landing.html");
    const preloads = [
      ...html.matchAll(
        /href="\/src\/landing\/assets\/fonts\/([^"]+)" as="font"/g,
      ),
    ].map((m) => m[1]);
    expect(preloads).toEqual(faces.map((f) => f.file));
  });

  it("names no family the page no longer ships", () => {
    expect(css).not.toMatch(/Inter|Manrope|--font-num/);
  });
});

// The 600-line cap (ENGINEERING_PRINCIPLES.md) for the landing page's stylesheets, counted as ESLint's max-lines counts
// TypeScript (blank lines and comments skipped). ESLint does not read CSS, so without this nothing would say when a
// stylesheet needs splitting, as landing.css did in LR-D2b (LANDING_REDESIGN_SPEC.md, section 12).
describe("landing stylesheets", () => {
  const files = readdirSync(new URL("..", import.meta.url)).filter((f) =>
    f.endsWith(".css"),
  );

  it("are all found", () => {
    expect(files).toEqual(
      expect.arrayContaining([
        "landing.css",
        "landing-sections.css",
        "landing-motion.css",
        "landing-contrast.css",
      ]),
    );
  });

  it.each(files)("%s stays under 600 lines", (file) => {
    const code = read(`../${file}`)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .filter((line) => line.trim() !== "");
    expect(code.length).toBeLessThanOrEqual(600);
  });
});
