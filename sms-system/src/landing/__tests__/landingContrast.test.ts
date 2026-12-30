import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Palette A's text and ring pairs keep their WCAG 2.2 contrast in both themes (LANDING_REDESIGN_SPEC.md, 6.1; the text
// and ring pairs from the swatch page the owner approved on 2026-12-29). axe in the e2e tests checks what is on
// screen; this checks every pair a later token edit could break, including ones axe never sees (hover shades, focus).

// Read from disk: Vitest hands CSS files to its CSS pipeline, so `?raw` gives an empty string.
const css = readFileSync(
  new URL("../landing.css", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

/** The `--name: value` declarations of the first `selector {` block, as a map. */
function tokens(selector: string): Record<string, string> {
  const open = css.indexOf("{", css.indexOf(`${selector} {`));
  const body = css
    .slice(open + 1, css.indexOf("}", open))
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [
      m[1],
      m[2].trim(),
    ]),
  );
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const theme = tokens("@theme");
const gold = theme["--color-gold"];
const goldHover = theme["--color-gold-hover"];
const night = theme["--color-night"];
const TEXT = 4.5; // WCAG 1.4.3
const MARK = 3; // WCAG 1.4.11: focus rings and indicators

describe.each([
  ["light", tokens(":root")],
  ["dark", tokens("\n.dark")],
])("landing.css %s colours", (_name, t) => {
  const pairs: [string, string, string, number][] = [
    ["text on surface", t["--text"], t["--surface"], TEXT],
    ["text on surface-2", t["--text"], t["--surface-2"], TEXT],
    ["text on surface-3", t["--text"], t["--surface-3"], TEXT],
    ["muted on surface", t["--text-muted"], t["--surface"], TEXT],
    ["muted on surface-2", t["--text-muted"], t["--surface-2"], TEXT],
    ["muted on surface-3", t["--text-muted"], t["--surface-3"], TEXT],
    ["heading on surface", t["--heading"], t["--surface"], TEXT],
    ["heading on surface-2", t["--heading"], t["--surface-2"], TEXT],
    ["links on surface", t["--primary"], t["--surface"], TEXT],
    ["links on surface-2", t["--primary"], t["--surface-2"], TEXT],
    ["button text on primary", t["--on-primary"], t["--primary"], TEXT],
    [
      "button text on primary hover",
      t["--on-primary"],
      t["--primary-hover"],
      TEXT,
    ],
    ["accent text on surface", t["--accent-text"], t["--surface"], TEXT],
    ["accent text on surface-2", t["--accent-text"], t["--surface-2"], TEXT],
    ["indicator on surface", t["--accent"], t["--surface"], MARK],
    ["text on the blue tint", t["--on-pastel"], t["--pastel-blue"], TEXT],
    [
      "text on the lavender tint",
      t["--on-pastel"],
      t["--pastel-lavender"],
      TEXT,
    ],
    ["text on the mint tint", t["--on-pastel"], t["--pastel-mint"], TEXT],
    ["badge number on gold", t["--on-mark"], t["--mark"], TEXT],
    ["white on the band, dark end", "#ffffff", t["--hero-from"], TEXT],
    ["white on the band, light end", "#ffffff", t["--hero-to"], TEXT],
    ["gold on the band, dark end", gold, t["--hero-from"], TEXT],
    ["gold on the band, light end", gold, t["--hero-to"], TEXT],
    ["white on the privacy band", "#ffffff", t["--privacy-bg"], TEXT],
    ["gold on the privacy band", gold, t["--privacy-bg"], TEXT],
    ["white on a navy step card", "#ffffff", t["--step-dark"], TEXT],
    ["night on the gold button", night, gold, TEXT],
    ["night on the gold button hover", night, goldHover, TEXT],
    ["focus ring on surface", t["--focus"], t["--surface"], MARK],
    ["focus ring on surface-2", t["--focus"], t["--surface-2"], MARK],
    ["focus ring on the blue tint", t["--focus"], t["--pastel-blue"], MARK],
    ["gold focus ring on the band, light end", gold, t["--hero-to"], MARK],
    // The live register mock's marks and save line (LR39).
    ["present mark", t["--att-p"], t["--att-p-bg"], TEXT],
    ["absent mark", t["--att-a"], t["--att-a-bg"], TEXT],
    ["late mark", t["--att-l"], t["--att-l-bg"], TEXT],
    ["sick mark", t["--att-s"], t["--att-s-bg"], TEXT],
  ];

  it("finds every colour it checks", () => {
    for (const [label, fg, bg] of pairs)
      expect(`${label}: ${fg} ${bg}`).toMatch(/#[0-9a-f]{6} #[0-9a-f]{6}$/i);
  });

  it.each(pairs)("%s", (_label, fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

// With `prefers-contrast: more`, lines become real edges: 3:1 on both surfaces (landing-contrast.css).
describe("landing-contrast.css lines", () => {
  const contrast = readFileSync(
    new URL("../landing-contrast.css", import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
  // A line's value, with `var(--color-…)` looked up in landing.css's @theme.
  const line = (selector: string) => {
    const open = contrast.indexOf("{", contrast.indexOf(`${selector} {`));
    const value =
      /--line:\s*([^;]+);/.exec(
        contrast.slice(open, contrast.indexOf("}", open)),
      )?.[1] ?? "";
    const ref = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    return ref ? (theme[ref] ?? "") : value;
  };
  it.each([
    ["light", line(":root"), tokens(":root")],
    ["dark", line("  .dark"), tokens("\n.dark")],
    ["dark, JavaScript off", line("html:not(.js)"), tokens("\n.dark")],
  ])("%s lines reach 3:1", (_name, hc, t) => {
    expect(hc).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(hc, t["--surface"])).toBeGreaterThanOrEqual(MARK);
    expect(ratio(hc, t["--surface-2"])).toBeGreaterThanOrEqual(MARK);
  });
});

describe("privacy card spotlight", () => {
  // landing-motion.css draws a gold light under the card text at the pointer. At its brightest (the centre of the
  // gradient), the card's white text and its 75% white body text must still pass on every privacy background.
  const motion = readFileSync(
    new URL("../landing-motion.css", import.meta.url),
    "utf8",
  );
  const rule = motion.slice(motion.indexOf(".ld-spotlight::before"));
  const [, r, g, b, alpha] = rule.match(
    /rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/,
  )!;

  /** `top` at `a` opacity over the opaque `under`, as #rrggbb. */
  const over = (top: number[], a: number, under: string) =>
    "#" +
    [1, 3, 5]
      .map((i, k) =>
        Math.round(top[k] * a + parseInt(under.slice(i, i + 2), 16) * (1 - a))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const white = [255, 255, 255];

  it("is the theme's gold", () => {
    expect(over([+r, +g, +b], 1, "#000000")).toBe(gold.toLowerCase());
  });

  it.each([
    ["light", tokens(":root")["--privacy-bg"]],
    ["dark", tokens("\n.dark")["--privacy-bg"]],
  ])("keeps the card text readable at its brightest (%s)", (_n, bg) => {
    // The band, then the card's 4% white, then the light.
    const lit = over([+r, +g, +b], +alpha, over(white, 0.04, bg));
    expect(ratio("#ffffff", lit)).toBeGreaterThanOrEqual(TEXT);
    expect(ratio(over(white, 0.75, lit), lit)).toBeGreaterThanOrEqual(TEXT);
  });
});
