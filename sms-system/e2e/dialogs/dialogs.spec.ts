import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// The shared dialog in the browser's top layer (docs/miscellaneous-specs/DIALOGS_SPEC.md), in Chromium, Firefox and
// WebKit, on the harness page (e2e/dialogs/harness/). No Firebase. Run: npm run test:e2e:dialogs

const HARNESS = "/e2e/dialogs/harness/index.html";
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const topDialog = (page: Page) => page.locator("dialog[open]").last();

async function openDialog(page: Page, button = "Open dialog") {
  await page.getByRole("button", { name: button }).click();
  await expect(topDialog(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
});

test("opens in the top layer, and the page behind can't be reached", async ({
  page,
}) => {
  await openDialog(page);
  expect(await topDialog(page).evaluate((d) => d.matches(":modal"))).toBe(true);
  await expect(topDialog(page)).toHaveAttribute("role", "dialog");
  // A click where the page's button is lands on the dialog's layer instead.
  const box = await page
    .getByRole("button", { name: "Page button", includeHidden: true })
    .boundingBox();
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest("dialog") !== null,
    [box!.x + 4, box!.y + 4],
  );
  expect(hit).toBe(true);
  // Focus never reaches the page while it's open.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    const onPage = await page.evaluate(() => {
      const el = document.activeElement;
      return !!el && el !== document.body && !el.closest("dialog");
    });
    expect(onPage).toBe(false);
  }
});

test("puts focus on the first field, and gives it back to the opener on close", async ({
  page,
}) => {
  // Opened from the keyboard: Safari doesn't focus a button that's clicked, so a click leaves nothing to give back.
  await page.getByRole("button", { name: "Open dialog" }).focus();
  await page.keyboard.press("Enter");
  await expect(topDialog(page)).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open dialog" })).toBeFocused();
});

test("Escape closes only the top dialog", async ({ page }) => {
  await openDialog(page);
  await page.getByRole("button", { name: "Open nested" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the first Escape in a search box only clears it", async ({ page }) => {
  await openDialog(page);
  const search = page.getByRole("searchbox", { name: "Search things" });
  await search.fill("maths");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await search.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("Escape doesn't close a busy dialog", async ({ page }) => {
  await openDialog(page, "Open busy dialog");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Close" })).toBeDisabled();
});

test("an alert is an alertdialog with no X, its marked button has focus, and Escape cancels it", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Open alert" }).click();
  const alert = page.getByRole("alertdialog", { name: "Delete this house?" });
  await expect(alert).toBeVisible();
  await expect(alert).toHaveAccessibleDescription("It can't be undone.");
  await expect(alert.getByRole("button", { name: "Close" })).toHaveCount(0);
  await expect(alert.getByRole("button", { name: "Keep it" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("a dialog whose first field is a select puts the focus on it", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Open select dialog" }).click();
  await expect(page.getByLabel("Class")).toBeFocused();
});

test("a toast shown while a dialog is open is drawn inside it, readable and clickable", async ({
  page,
}) => {
  await openDialog(page);
  await page.getByRole("button", { name: "Show toast" }).click();
  const toast = topDialog(page)
    .getByRole("status")
    .filter({ hasText: "Dialog toast" });
  await expect(toast).toBeVisible();
  await topDialog(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(toast).toHaveCount(0);
});

test("a toast shown before a dialog opens moves into it, still visible, without being announced again", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Page button" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Page toast" }),
  ).toBeVisible();
  await openDialog(page);
  const moved = topDialog(page)
    .locator("[data-toast-host]")
    .getByText("Page toast");
  await expect(moved).toBeVisible();
  // Read once, on the page: inside the dialog it's plain text, not a second live region.
  await expect(
    topDialog(page).getByRole("status").filter({ hasText: "Page toast" }),
  ).toHaveCount(0);
});

test("on a phone the dialog fits; on a very wide screen it grows in proportion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openDialog(page);
  const narrow = await topDialog(page).locator(".dialog-box").boundingBox();
  expect(narrow!.width).toBeLessThanOrEqual(375);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 3840, height: 2160 });
  await openDialog(page);
  const wide = await topDialog(page).locator(".dialog-box").boundingBox();
  // 28 units: 16px each up to 1440px wide, about 29px each at 3840px (448px became about 820px)
  expect(wide!.width).toBeGreaterThan(700);
  const title = await topDialog(page)
    .locator("h2")
    .evaluate((h) => parseFloat(getComputedStyle(h).fontSize));
  expect(title).toBeGreaterThan(18 * 1.5);
});

test("with reduced motion the dialog opens without a transition", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDialog(page);
  const seconds = await topDialog(page)
    .locator(".dialog-box")
    .evaluate((el) =>
      Math.max(
        ...getComputedStyle(el)
          .transitionDuration.split(",")
          .map((s) => parseFloat(s)),
      ),
    );
  expect(seconds).toBeLessThan(0.001);
});

for (const theme of ["light", "dark"] as const) {
  test(`an open dialog passes axe (WCAG 2.2 AA), ${theme}`, async ({
    page,
  }) => {
    await page.goto(`${HARNESS}?theme=${theme}`);
    await page.emulateMedia({ colorScheme: theme });
    await openDialog(page);
    await page.getByRole("button", { name: "Open nested" }).click();
    const result = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .include("dialog[open]")
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test(`an open fullscreen viewer passes axe (WCAG 2.2 AA), ${theme}`, async ({
    page,
  }) => {
    await page.goto(`${HARNESS}?theme=${theme}`);
    await page.emulateMedia({ colorScheme: theme });
    await page.getByRole("button", { name: "Open viewer" }).click();
    const result = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .include("dialog[open]")
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test(`an open alert passes axe (WCAG 2.2 AA), ${theme}`, async ({ page }) => {
    await page.goto(`${HARNESS}?theme=${theme}`);
    await page.emulateMedia({ colorScheme: theme });
    await page.getByRole("button", { name: "Open alert" }).click();
    const result = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      .include("dialog[open]")
      .analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test("a sheetOnPhone dialog is a card on a wide screen", async ({ page }) => {
  await openDialog(page, "Open note");
  await expect(topDialog(page).locator(".dialog-box")).toHaveAttribute(
    "data-variant",
    "card",
  );
  await expect(topDialog(page)).not.toHaveAttribute("data-sheet", "true");
});

test("a fullscreen dialog fills the screen under a bar with its buttons, and Escape closes it", async ({
  page,
}) => {
  await openDialog(page, "Open viewer");
  const box = await topDialog(page).locator(".dialog-box").boundingBox();
  const size = page.viewportSize()!;
  expect(Math.round(box!.width)).toBe(size.width);
  expect(Math.round(box!.height)).toBe(size.height);
  await expect(
    topDialog(page).getByRole("button", { name: "Download PDF" }),
  ).toBeVisible();
  await expect(
    topDialog(page).getByRole("button", { name: "Close" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

// Tagged @touch: Firefox can't emulate a phone (isMobile), so its project leaves these out (playwright.dialogs.config.ts).
test.describe("on a touch screen @touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });

  test("a downward swipe on the sheet's handle closes it", async ({ page }) => {
    expect(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    ).toBe(true);
    await openDialog(page, "Open sheet");
    const handle = topDialog(page)
      .locator('.dialog-box > div[aria-hidden="true"]')
      .first();
    const at = await handle.boundingBox();
    const x = at!.x + at!.width / 2;
    const y = at!.y + at!.height / 2;
    const pointer = {
      pointerId: 7,
      pointerType: "touch",
      isPrimary: true,
      clientX: x,
    };
    await handle.dispatchEvent("pointerdown", { ...pointer, clientY: y });
    await handle.dispatchEvent("pointermove", { ...pointer, clientY: y + 60 });
    await handle.dispatchEvent("pointerup", { ...pointer, clientY: y + 160 });
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });

  test("a short drag springs back and leaves it open", async ({ page }) => {
    await openDialog(page, "Open sheet");
    const handle = topDialog(page)
      .locator('.dialog-box > div[aria-hidden="true"]')
      .first();
    const at = await handle.boundingBox();
    const pointer = {
      pointerId: 8,
      pointerType: "touch",
      isPrimary: true,
      clientX: at!.x + 10,
    };
    await handle.dispatchEvent("pointerdown", {
      ...pointer,
      clientY: at!.y + 5,
    });
    await page.waitForTimeout(400);
    await handle.dispatchEvent("pointerup", {
      ...pointer,
      clientY: at!.y + 25,
    });
    await expect(page.locator("dialog[open]")).toHaveCount(1);
  });

  test("a sheetOnPhone dialog is a sheet on a phone, and its handle swipes it closed", async ({
    page,
  }) => {
    await openDialog(page, "Open note");
    await expect(topDialog(page).locator(".dialog-box")).toHaveAttribute(
      "data-variant",
      "sheet",
    );
    const handle = topDialog(page).locator(".sheet-handle");
    const at = await handle.boundingBox();
    const pointer = {
      pointerId: 9,
      pointerType: "touch",
      isPrimary: true,
      clientX: at!.x + at!.width / 2,
    };
    await handle.dispatchEvent("pointerdown", {
      ...pointer,
      clientY: at!.y + 10,
    });
    await handle.dispatchEvent("pointermove", {
      ...pointer,
      clientY: at!.y + 70,
    });
    await handle.dispatchEvent("pointerup", {
      ...pointer,
      clientY: at!.y + 170,
    });
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
});
