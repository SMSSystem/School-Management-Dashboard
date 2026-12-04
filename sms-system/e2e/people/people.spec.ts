import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The people-list filters and tour (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, sections 7, 10 and 13) in
// Chromium, Firefox and WebKit, on the harness page (e2e/people/harness/): a Teachers-shaped list of 30 made-up
// people, as an admin sees it. No Firebase. Run: npm run test:e2e:people

const HARNESS = "/e2e/people/harness/index.html";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TOUR_STEPS = 10; // the Teachers tour for an admin (lib/peopleTourSteps.ts)

const count = (page: Page) => page.locator("#tour-people-count");
const letters = (page: Page) =>
  page.getByRole("toolbar", { name: "Filter by first letter" });
const clearAll = (page: Page) =>
  page.getByRole("button", { name: /Clear all filters/ });
// A chip is named by its letter, with ", no matches" when nobody matches; "#" is named "Other characters".
const chip = (page: Page, letter: string) =>
  letters(page).getByRole("button", {
    name: new RegExp(`^${letter}(, no matches)?$`),
  });
const other = (page: Page) =>
  letters(page).getByRole("button", { name: /^Other characters/ });

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(
    results.violations.map(
      (v) =>
        `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} (${n.any[0]?.message ?? ""})`).join(", ")}`,
    ),
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(
    page.getByRole("heading", { name: "All Teachers" }),
  ).toBeVisible();
  // Choices are remembered for the browser session; start each test clean.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(count(page)).toContainText("of 30");
});

test("filters stack, and Clear all resets them and puts focus back in the search box", async ({
  page,
}) => {
  await page.getByLabel("Subject").selectOption({ label: "Maths" });
  await expect(count(page)).toContainText("15");
  await page.getByLabel("Gender").selectOption({ label: "Female" });
  const afterGender = await count(page).innerText();
  // Ben Brown is the one Maths teacher who is Female and starts with B.
  await chip(page, "B").click();
  await expect(count(page)).not.toHaveText(afterGender);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(clearAll(page)).toContainText("3 active");
  await clearAll(page).click();
  await expect(count(page)).toContainText("of 30");
  await expect(clearAll(page)).toHaveCount(0);
  await expect(
    page.getByRole("searchbox", { name: "Search by name" }),
  ).toBeFocused();
});

test("a name that starts with a digit is under #, and a letter nobody matches is dimmed", async ({
  page,
}) => {
  await other(page).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("3rd Year Rep");
  await expect(chip(page, "Z")).toHaveAttribute("aria-disabled", "true");
});

test("the letter row is one Tab stop, and arrows, Home and End move through it", async ({
  page,
}) => {
  const all = letters(page).getByRole("button", { name: "All" });
  await all.focus();
  await page.keyboard.press("ArrowRight");
  await expect(chip(page, "A")).toBeFocused();
  await page.keyboard.press("End");
  await expect(other(page)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(all).toBeFocused();
  const tabbable = await letters(page)
    .getByRole("button")
    .evaluateAll(
      (els) => els.filter((el) => el.getAttribute("tabindex") !== "-1").length,
    );
  expect(tabbable).toBe(1);
});

async function walkTour(page: Page, width: number) {
  await page.getByRole("button", { name: "Take a tour" }).click();
  for (let i = 0; i < TOUR_STEPS; i++) {
    const next = page.getByRole("button", {
      name: i === TOUR_STEPS - 1 ? "Finish Tour" : "Next →",
    });
    await expect(next, `step ${i + 1}`).toBeVisible();
    // The card fits the screen: its buttons are inside its width.
    for (const button of [
      next,
      page.getByRole("button", { name: "Skip Tour" }),
    ]) {
      const box = await button.boundingBox();
      expect(box, `step ${i + 1}`).not.toBeNull();
      expect(box!.x, `step ${i + 1}`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `step ${i + 1}`).toBeLessThanOrEqual(width);
    }
    await next.click();
  }
  await expect(page.getByRole("button", { name: "Skip Tour" })).toBeHidden();
}

for (const [label, width, height] of [
  ["a phone", 375, 812],
  ["a desktop", 1280, 800],
] as const) {
  test(`the tour walks every step with each card on screen, on ${label}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await walkTour(page, width);
  });
}

test("the tour also walks with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 812 });
  await walkTour(page, 375);
});

for (const theme of ["light", "dark"] as const) {
  test(`the list and the first tour card pass axe in ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(`${HARNESS}?theme=${theme}`);
    await chip(page, "B").click();
    await expectNoViolations(page);
    await page.getByRole("button", { name: "Take a tour" }).click();
    await expect(page.getByRole("button", { name: "Next →" })).toBeVisible();
    await expectNoViolations(page);
  });
}

// Tagged @touch: Firefox can't emulate a phone (isMobile), so its project leaves these out (playwright.people.config.ts).
test.describe("on a touch screen @touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });

  test("the chips are 44 px and the row scrolls sideways without blocking the page", async ({
    page,
  }) => {
    expect(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    ).toBe(true);
    const m = chip(page, "M");
    const box = await m.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    const row = letters(page);
    expect(await row.evaluate((el) => getComputedStyle(el).touchAction)).toBe(
      "auto",
    );
    expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    await m.tap();
    await expect(m).toHaveAttribute("aria-pressed", "true");
  });
});
