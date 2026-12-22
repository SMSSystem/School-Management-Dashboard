import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import htmlRaw from "../../../index.html?raw";
import themeRaw from "../theme.ts?raw";
import printRaw from "../../hooks/usePrintInLightMode.ts?raw";
import { flat } from "./sourceText";

// Built-in controls (radios, checkboxes, selects, scrollbars) draw in the app's theme, not the device's. The meta tag
// in index.html says "light dark", so without a rule of its own the page followed the device: a light app on a dark
// device drew unselected radios dark grey on white forms. src/index.css sets color-scheme from the `dark` class on
// <html>, the same class the theme switch (theme.ts) and printing (usePrintInLightMode) set.

const css = flat(
  readFileSync(new URL("../../index.css", import.meta.url), "utf8"),
);

describe("native controls follow the app's theme", () => {
  it("sets color-scheme from the dark class on <html>", () => {
    expect(css).toContain(flat(":root { color-scheme: light; }"));
    expect(css).toContain(flat(":root.dark { color-scheme: dark; }"));
  });

  it("keeps the meta tag, so the page follows the device until the stylesheet loads", () => {
    expect(flat(htmlRaw)).toContain(
      flat('<meta name="color-scheme" content="light dark" />'),
    );
  });

  it("is driven by the same class the theme switch and printing set", () => {
    const theme = flat(themeRaw);
    expect(theme).toContain(flat("root.classList.add('dark')"));
    expect(theme).toContain(flat("root.classList.remove('dark')"));
    const print = flat(printRaw);
    expect(print).toContain(flat('root.classList.remove("dark")'));
    expect(print).toContain(flat('root.classList.add("dark")'));
  });
});
