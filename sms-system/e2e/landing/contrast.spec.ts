import { expect, test, type Page } from "@playwright/test";
import { axe, scrollThrough } from "./helpers";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): palette A's marks, and
// high contrast (LANDING_REDESIGN_SPEC.md, 6.1 and 6.5). Runs against a production build with the landing page on
// (playwright.landing.config.ts). No Firebase, no sign-in.

const GOLD = "rgb(232, 200, 114)";
const DEEP_AMBER = "rgb(138, 90, 0)";

const eyebrow = (page: Page) =>
  page.locator("#features-title").locator("xpath=preceding-sibling::p[1]");
const style = (page: Page, selector: string, prop: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

test("eyebrows are deep amber on light and gold on dark, and step numbers sit on gold badges", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(eyebrow(page)).toHaveCSS("color", DEEP_AMBER);
  await expect(page.locator(".ld-badge").first()).toHaveCSS(
    "background-color",
    GOLD,
  );
  await expect(page.locator(".ld-rule").first()).toHaveCSS(
    "background-color",
    GOLD,
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(eyebrow(page)).toHaveCSS("color", GOLD);
});

test.describe("when the visitor asks for more contrast", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`muted text is full strength, cards are outlined and decoration is gone, ${colorScheme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.emulateMedia({
        colorScheme,
        contrast: "more",
        reducedMotion: "reduce",
      });
      await page.goto("/");
      const body = await style(page, "body", "color");
      expect(await style(page, ".text-muted", "color")).toBe(body);
      for (const card of [".ld-step", ".ld-cta-zoom", ".ld-story-frame"]) {
        expect(
          parseFloat(await style(page, card, "border-top-width")),
          card,
        ).toBeGreaterThanOrEqual(2);
        expect(await style(page, card, "border-top-style"), card).toBe("solid");
      }
      for (const hidden of [".ld-rule", ".ld-glow-hero"])
        expect(await style(page, hidden, "display"), hidden).toBe("none");
      await scrollThrough(page);
      expect(await axe(page)).toEqual([]);
    });
  }
});

test("in a Windows contrast theme, cards keep their edges and only the current story is marked", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/");
  test.skip(
    !(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)),
    "this engine does not emulate forced colours",
  );
  // Every one of them, not just the first: the first step card has a border of its own.
  for (const card of [
    ".ld-hero-card",
    ".ld-step",
    ".ld-step-shot",
    ".ld-mock",
    ".ld-att:not(.ld-att-empty)",
    ".ld-cta-zoom",
    ".ld-badge",
    ".ld-flow-card",
    ".ld-import-tile",
    ".ld-imp-error",
    ".ld-inc-card",
    ".ld-faq-card",
    ".ld-role-shot",
  ]) {
    const edges = await page.locator(card).evaluateAll((els) =>
      els.map((el) => {
        const s = getComputedStyle(el);
        return (
          s.borderTopStyle === "solid" && parseFloat(s.borderTopWidth) >= 1
        );
      }),
    );
    expect(edges.length, card).toBeGreaterThan(0);
    expect(edges, card).not.toContain(false);
  }
  const bars = await page.locator(".ld-story-item").evaluateAll((els) =>
    els.map((el) => ({
      active: el.getAttribute("data-active") === "true",
      colour: getComputedStyle(el).borderLeftColor,
    })),
  );
  const current = bars.filter((b) => b.active);
  expect(current).toHaveLength(1);
  for (const other of bars.filter((b) => !b.active))
    expect(other.colour).not.toBe(current[0].colour);
  // The chosen role's tab loses its fill, so it keeps a thicker edge than the others.
  const tabEdges = await page
    .locator(".ld-role-tab")
    .evaluateAll((els) =>
      els.map((el) => parseFloat(getComputedStyle(el).borderTopWidth)),
    );
  expect(tabEdges[0]).toBeGreaterThanOrEqual(3);
  for (const w of tabEdges.slice(1)) expect(w).toBeLessThan(tabEdges[0]);
  await scrollThrough(page);
  // Without its colour-contrast rule: axe reads the page's own colours (gold text) against the system background that
  // replaces the band, while a real contrast theme replaces the text colour too. The owner's Windows check covers it.
  expect(await axe(page, ["color-contrast"])).toEqual([]);
});
