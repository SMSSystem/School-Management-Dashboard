import { afterEach, describe, expect, it, vi } from "vitest";
import { setThemePref } from "../theme";

// theme.ts: a theme switch cross-fades through a view transition where the browser has one and motion is allowed
// (LR15), and switches at once everywhere else. The page's theme itself is set by public/landing-boot.js
// (`window.landingTheme`), tested in landingBoot.test.ts.

function stubPage({
  reduce = false,
  transitions = true,
}: { reduce?: boolean; transitions?: boolean } = {}) {
  const set = vi.fn();
  const start = vi.fn((update: () => void) => update());
  vi.stubGlobal("window", {
    landingTheme: { read: () => "system", set },
    matchMedia: (q: string) => ({
      matches: q.includes("no-preference") ? !reduce : reduce,
    }),
  });
  vi.stubGlobal("document", transitions ? { startViewTransition: start } : {});
  return { set, start };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("landing theme switch", () => {
  it("cross-fades through a view transition when motion is allowed", () => {
    const { set, start } = stubPage();
    setThemePref("dark");
    expect(start).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith("dark");
  });

  it("switches at once with reduced motion", () => {
    const { set, start } = stubPage({ reduce: true });
    setThemePref("light");
    expect(start).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith("light");
  });

  it("switches at once where the browser has no view transitions", () => {
    const { set } = stubPage({ transitions: false });
    setThemePref("system");
    expect(set).toHaveBeenCalledWith("system");
  });
});
