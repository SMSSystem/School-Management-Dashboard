import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The signed-out pages' colour tokens (login page redesign PR 4): every token has a light and a dark value, and the
// pairs the pages draw text and icons with meet WCAG 2.2 AA in both themes. The CSS is read from disk: CSS imported
// with ?raw goes through Vite.
const css = readFileSync(resolve(__dirname, "../../public-theme.css"), "utf8");

// Tailwind's palette, as hex (Tailwind 4 writes it in oklch; these are the same colours).
const PALETTE: Record<string, string> = {
  white: "#ffffff",
  "slate-50": "#f8fafc",
  "slate-100": "#f1f5f9",
  "slate-200": "#e2e8f0",
  "slate-300": "#cbd5e1",
  "slate-400": "#94a3b8",
  "slate-500": "#64748b",
  "slate-600": "#475569",
  "slate-700": "#334155",
  "slate-800": "#1e293b",
  "slate-900": "#0f172a",
  "slate-950": "#020617",
  "red-50": "#fef2f2",
  "red-200": "#fecaca",
  "red-400": "#f87171",
  "red-500": "#ef4444",
  "red-600": "#dc2626",
  "red-700": "#b91c1c",
  "red-800": "#991b1b",
  "red-950": "#450a0a",
  "amber-50": "#fffbeb",
  "amber-200": "#fde68a",
  "amber-300": "#fcd34d",
  "amber-700": "#b45309",
  "amber-800": "#92400e",
  "amber-950": "#451a03",
};

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} block`).toBeGreaterThan(-1);
  const body = css.slice(start, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--color-([a-z-]+):\s*([^;]+);/g))
    out[m[1]] = m[2].trim();
  return out;
}

const light = block("@theme");
const dark = block(":root.dark");

function hex(theme: Record<string, string>, token: string): string {
  const value = theme[token];
  const m = value?.match(/^var\(--color-([a-z0-9-]+)\)$/);
  expect(m, `--color-${token} is a plain palette colour`).toBeTruthy();
  const out = PALETTE[m![1]];
  expect(out, `${m![1]} is in the test's palette`).toBeTruthy();
  return out;
}

function luminance(h: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum]: 4.5:1 for text, 3:1 for icons and other non-text marks (WCAG 1.4.3, 1.4.11).
const PAIRS: [string, string, number][] = [
  ["ink", "card", 4.5],
  ["ink", "panel", 4.5],
  ["ink", "field", 4.5],
  ["ink", "field-raised", 4.5],
  ["ink-soft", "card", 4.5],
  ["ink-soft", "panel", 4.5],
  ["ink-muted", "card", 4.5],
  ["ink-muted", "panel", 4.5],
  ["ink-muted", "page", 4.5],
  ["ink-faint", "card", 4.5],
  ["ink-faint", "field", 4.5],
  ["ink-faint", "panel", 3],
  ["tile-ink", "tile", 3],
  ["on-primary", "primary", 4.5],
  ["on-primary", "primary-hover", 4.5],
  ["danger", "card", 4.5],
  ["danger", "panel", 4.5],
  ["alert-ink", "alert", 4.5],
  ["notice-ink", "notice", 4.5],
  ["danger-line", "field", 3],
];

describe("signed-out colour tokens", () => {
  it("gives every token a dark value, and nothing else", () => {
    expect(Object.keys(light).length).toBeGreaterThan(20);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });

  it("is loaded by index.css", () => {
    const index = readFileSync(resolve(__dirname, "../../index.css"), "utf8");
    expect(index).toContain('@import "./public-theme.css";');
  });

  for (const [themeName, theme] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    for (const [fg, bg, min] of PAIRS) {
      it(`${themeName}: ${fg} on ${bg} is at least ${min}:1`, () => {
        expect(contrast(hex(theme, fg), hex(theme, bg))).toBeGreaterThanOrEqual(
          min,
        );
      });
    }
  }

  it("keeps the logo tile light in both themes", () => {
    expect(dark.tile).toBe(light.tile);
  });
});

// The signed-out pages' files: the shared pieces and every file under the signed-out scenes.
const SRC = resolve(__dirname, "../..");
const SHARED = [
  "PublicCard",
  "PublicPageShell",
  "PublicFooter",
  "InstitutionSelect",
  "PasswordField",
  "NewPasswordFields",
  "HelpTip",
  "ForgotPasswordLink",
  "ButtonSpinner",
].map((name) => join(SRC, "components", `${name}.tsx`));
// Class helpers kept in plain modules (React fast refresh).
SHARED.push(join(SRC, "components", "iconInputClass.ts"));
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? walk(join(dir, e.name))
      : /\.tsx?$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );
}
const SCENES = [
  "login",
  "register",
  "forgot-password",
  "change-password",
  "password-change-link",
].flatMap((d) => walk(join(SRC, "scenes", "(auth)", d)));

describe("the signed-out pages use the colour tokens", () => {
  const RAW =
    /(?<![\w-])(?:[a-z-]+:)*(?:bg|text|border|ring|divide|placeholder|outline|accent|fill|stroke|from|to|via)-(?:white|black|slate|gray|zinc|neutral|red|amber|yellow|green|emerald|sky|blue|indigo)(?:-\d+)?(?:\/\d+)?(?![\w-])/g;

  it("covers the scenes", () => {
    expect(SCENES.length).toBeGreaterThan(15);
  });

  for (const file of [...SHARED, ...SCENES]) {
    const name = file.slice(SRC.length + 1).replace(/\\/g, "/");
    it(`${name} has no raw colour classes or hex colours`, () => {
      const text = readFileSync(file, "utf8");
      expect(text.match(RAW) ?? []).toEqual([]);
      expect(text.match(/#[0-9a-fA-F]{6}\b/g) ?? []).toEqual([]);
    });
  }
});
