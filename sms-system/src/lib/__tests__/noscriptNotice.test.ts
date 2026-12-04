import { describe, expect, it } from "vitest";
import htmlRaw from "../../../index.html?raw";
import { flat } from "./sourceText";

// The notice shown with JavaScript turned off (index.html). It follows the device's light or dark setting, since the
// app's own theme switch needs JavaScript, keeps its text readable in both, and grows with very wide screens.

const html = flat(htmlRaw);
const noscript = html.slice(
  html.indexOf("<noscript>"),
  html.indexOf("</noscript>"),
);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("the no-JavaScript notice", () => {
  it("is there, and says what to do", () => {
    expect(noscript).toContain("JavaScript Required");
    expect(noscript).toContain("enable JavaScript");
    // The forgot-password pages need JavaScript too, so the notice says where to turn instead.
    expect(noscript).toContain("Forgot your password? Contact your school");
  });

  it("has a dark version that follows the device, and the page tells the browser both are supported", () => {
    expect(noscript).toContain("@media (prefers-color-scheme: dark)");
    expect(html).toContain(
      flat('<meta name="color-scheme" content="light dark" />'),
    );
  });

  it("keeps text at 4.5:1 or better in both themes", () => {
    expect(contrast("#475569", "#ffffff")).toBeGreaterThanOrEqual(4.5); // light: the body text on the card
    expect(contrast("#0f172a", "#ffffff")).toBeGreaterThanOrEqual(4.5); // light: the heading
    expect(contrast("#cbd5e1", "#1f2937")).toBeGreaterThanOrEqual(4.5); // dark: the body text
    expect(contrast("#f1f5f9", "#1f2937")).toBeGreaterThanOrEqual(4.5); // dark: the heading
    for (const colour of [
      "#475569",
      "#0f172a",
      "#cbd5e1",
      "#f1f5f9",
      "#1f2937",
    ])
      expect(noscript).toContain(colour);
  });

  it("grows with very wide screens on the same curve as the app's dialogs", () => {
    expect(noscript).toContain(
      flat("font-size: max(1rem, calc(0.5rem + 0.556vw));"),
    );
  });
});
