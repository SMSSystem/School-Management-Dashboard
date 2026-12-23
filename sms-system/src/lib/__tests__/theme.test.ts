import { describe, expect, it } from "vitest";
import { resolveTheme } from "../theme";
import themeSrc from "../theme.ts?raw";
import headerSrc from "../../components/TopHeader.tsx?raw";
import { flat } from "./sourceText";

// Which theme every page shows (login redesign PR 4): the dashboard's saved theme, else the landing page's choice,
// else the device's setting. Before this the app ignored the device and started light.
describe("resolveTheme", () => {
  it("uses the saved theme first", () => {
    expect(resolveTheme("light", "dark", true)).toBe("light");
    expect(resolveTheme("dark", "light", false)).toBe("dark");
  });

  it("falls back to the landing page's choice", () => {
    expect(resolveTheme(null, "dark", false)).toBe("dark");
    expect(resolveTheme(null, "light", true)).toBe("light");
  });

  it("falls back to the device when nothing is saved", () => {
    expect(resolveTheme(null, null, true)).toBe("dark");
    expect(resolveTheme(null, null, false)).toBe("light");
    expect(resolveTheme(undefined, undefined, true)).toBe("dark");
  });

  it("ignores values that are not a theme, such as the landing page's 'system'", () => {
    expect(resolveTheme("purple", "system", true)).toBe("dark");
    expect(resolveTheme("", "system", false)).toBe("light");
  });
});

describe("theme wiring", () => {
  it("reads the landing page's key and follows the device while nothing is saved", () => {
    expect(themeSrc).toContain("'landing-theme'");
    expect(flat(themeSrc)).toContain(
      flat("if (!getStoredTheme()) applyTheme(currentTheme());"),
    );
  });

  it("toggles from the theme on screen", () => {
    expect(flat(themeSrc)).toContain(
      flat("document.documentElement.classList.contains('dark')"),
    );
  });

  it("shows the header's icon for the theme on screen, not only a saved one", () => {
    expect(headerSrc).toContain("useIsDark()");
    expect(headerSrc).not.toContain('getStoredTheme() ?? "light"');
  });
});
