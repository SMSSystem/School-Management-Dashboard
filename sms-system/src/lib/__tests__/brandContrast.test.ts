import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MIN_TEXT_CONTRAST,
  buttonColorFor,
  contrastWithWhite,
  isBrandColorUsable,
} from "../brandContrast";
import applicatorRaw from "../../components/BrandApplicator.tsx?raw";
import { flat } from "./sourceText";

// Buttons in the school's colour carry white text, which needs 4.5:1 (WCAG 1.4.3). lib/brandContrast.ts deepens a
// colour just enough; components/BrandApplicator.tsx uses it for --brand-button-bg.

describe("the brand button colour", () => {
  it("deepens a colour that falls short until white text reaches 4.5:1, keeping its hue", () => {
    expect(contrastWithWhite("#0284c7")).toBeLessThan(MIN_TEXT_CONTRAST); // the default sky-600: 4.09:1
    expect(buttonColorFor("#0284c7")).toBe("#027cbb");
    for (const colour of [
      "#0284c7",
      "#7cc2ec",
      "#16a34a",
      "#facc15",
      "#a3e635",
      "#e2e8f0",
    ])
      expect(
        contrastWithWhite(buttonColorFor(colour)),
        colour,
      ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it("leaves a colour that already passes as it is, and anything that isn't #rrggbb alone", () => {
    expect(buttonColorFor("#dc2626")).toBe("#dc2626");
    expect(buttonColorFor("#1e3a8a")).toBe("#1e3a8a");
    expect(buttonColorFor("teal")).toBe("teal");
    expect(contrastWithWhite("teal")).toBe(0);
  });

  it("is what BrandApplicator sets for buttons, while the accent keeps the school's own colour", () => {
    expect(flat(applicatorRaw)).toContain(
      flat(
        "root.style.setProperty('--brand-button-bg', buttonColorFor(brand));",
      ),
    );
    expect(flat(applicatorRaw)).toContain(
      flat("root.style.setProperty('--brand-accent', brand);"),
    );
  });

  it("accepts the same school colours as before it moved here from BrandApplicator", () => {
    // Answers recorded from BrandApplicator's own copy (v2.70.0) for these colours.
    const before: Record<string, boolean> = {
      "#0284c7": true,
      "#7cc2ec": true,
      "#16a34a": true,
      "#facc15": true,
      "#dc2626": true,
      "#1e3a8a": true,
      "#64748b": true,
      "#7c3aed": true,
      "0284c7": true,
      "#ffffff": false,
      "#f8fafc": false,
      "#fef9c3": false,
      "#000000": false,
      "#111111": false,
      "#808080": false,
      "#abc": false,
    };
    for (const [colour, usable] of Object.entries(before))
      expect(isBrandColorUsable(colour), colour).toBe(usable);
    // The old copy let six letters that aren't hex digits through (NaN failed every comparison); not any more.
    expect(isBrandColorUsable("#ZZZZZZ")).toBe(false);
    expect(flat(applicatorRaw)).toContain(
      flat(
        "import { buttonColorFor, isBrandColorUsable } from '@/lib/brandContrast';",
      ),
    );
  });

  it("has a passing default before a school's colour is known", () => {
    const css = readFileSync(
      new URL("../../index.css", import.meta.url),
      "utf8",
    );
    expect(css).toContain("--brand-button-bg: #027cbb;");
    expect(buttonColorFor("#0284c7")).toBe("#027cbb");
  });
});
