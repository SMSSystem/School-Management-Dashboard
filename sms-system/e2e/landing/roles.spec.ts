import { expect, test, type Page } from "@playwright/test";

// Who it's for (LANDING_REDESIGN_SPEC.md 7.1, LR44): a tab per role, the APG tabs pattern with selection following
// focus. Without JavaScript the roles are stacked. Runs against a production build with the landing page on
// (playwright.landing.config.ts). No Firebase, no sign-in.

const TABS = ["Administrators", "Teachers", "Parents", "Students"];
const IDS = ["admin", "teacher", "parent", "student"];

const tab = (page: Page, i: number) =>
  page.locator("#roles .ld-role-tab").nth(i);
const panels = (page: Page) => page.locator("#roles .ld-role-panel");
const ready = (page: Page) =>
  expect(page.locator(".ld-roles")).toHaveAttribute("data-ready", "true");

/** Which panels show, as a string of 1s and 0s. */
const showing = (page: Page) =>
  panels(page).evaluateAll((els) =>
    els.map((el) => (getComputedStyle(el).display === "none" ? 0 : 1)).join(""),
  );
/** Which tab is selected, as a string of 1s and 0s. */
const selected = (page: Page) =>
  page
    .locator("#roles [role=tab]")
    .evaluateAll((els) =>
      els
        .map((el) => (el.getAttribute("aria-selected") === "true" ? 1 : 0))
        .join(""),
    );

test("four tabs; Administrators is chosen first and only its panel shows; a click chooses another", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await expect(page.locator("#roles h2")).toHaveText(
    "Made for everyone at your school",
  );
  await expect(page.getByRole("tablist", { name: "Roles" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveText(TABS);
  expect(await selected(page)).toBe("1000");
  expect(await showing(page)).toBe("1000");
  await tab(page, 2).click();
  expect(await selected(page)).toBe("0010");
  expect(await showing(page)).toBe("0010");
  await expect(page.getByRole("tabpanel")).toContainText(
    "Keep up with each of your children at school.",
  );
});

test("the tabs, panels and their labels point at each other", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  for (const [i, id] of IDS.entries()) {
    await expect(tab(page, i)).toHaveAttribute("id", `role-tab-${id}`);
    await expect(tab(page, i)).toHaveAttribute(
      "aria-controls",
      `role-panel-${id}`,
    );
    await expect(panels(page).nth(i)).toHaveAttribute("role", "tabpanel");
    await expect(panels(page).nth(i)).toHaveAttribute(
      "aria-labelledby",
      `role-tab-${id}`,
    );
  }
  // The panel is named by its tab, and its h3 stays for heading navigation, hidden visually.
  await expect(
    page.getByRole("tabpanel", { name: "Administrators" }),
  ).toBeVisible();
  const h3 = panels(page).first().locator("h3");
  await expect(h3).toHaveText("Administrators");
  expect(
    await h3.evaluate((el) => el.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(1);
});

test("arrow keys (wrapping), Home and End move the choice with the focus, and only the chosen tab is a tab stop", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await tab(page, 0).focus();
  const step = async (key: string, want: string) => {
    await page.keyboard.press(key);
    expect(await selected(page), key).toBe(want);
    expect(await showing(page), key).toBe(want);
    await expect(tab(page, want.indexOf("1"))).toBeFocused();
  };
  await step("ArrowRight", "0100");
  await step("ArrowLeft", "1000");
  await step("ArrowLeft", "0001");
  await step("ArrowRight", "1000");
  await step("End", "0001");
  await step("Home", "1000");
  const stops = await page
    .locator("#roles [role=tab]")
    .evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).tabIndex).join(","),
    );
  expect(stops).toBe("0,-1,-1,-1");
});

test("Tab moves from the chosen tab to its panel, then out of the section", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "WebKit's Tab key skips buttons unless the system setting is on",
  );
  await page.goto("/");
  await ready(page);
  await tab(page, 1).click();
  await page.keyboard.press("Tab");
  await expect(panels(page).nth(1)).toBeFocused();
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => !!document.activeElement?.closest("#roles")),
  ).toBe(false);
});

test("switching roles does not move the picture at desktop width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await ready(page);
  await page.locator("#roles").scrollIntoViewIfNeeded();
  const box = () =>
    page.locator("#roles .ld-role-shot:visible").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.width), Math.round(r.height)];
    });
  const first = await box();
  for (const i of [1, 2, 3]) {
    await tab(page, i).click();
    expect(await box(), TABS[i]).toEqual(first);
  }
});

for (const scheme of ["light", "dark"] as const)
  test(`loads only the chosen role's ${scheme} picture, and only near the section`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    const shots: string[] = [];
    page.on("request", (r) => {
      const name = new URL(r.url()).pathname.split("/").pop() ?? "";
      if (/^role-/.test(name)) shots.push(name);
    });
    await page.goto("/");
    // Wait for hydration, not "networkidle", which stalls in WebKit under parallel runs (layout.spec.ts, LR-D2a).
    await ready(page);
    expect(shots).toEqual([]);
    await page.locator("#roles").scrollIntoViewIfNeeded();
    const img = page.locator("#roles .ld-role-shot img:visible");
    await expect(img).toHaveCount(1);
    await expect(img).toHaveJSProperty("complete", true);
    expect(shots.length).toBe(1);
    expect(shots[0]).toMatch(/^role-admin/);
    expect(shots[0].includes("-dark")).toBe(scheme === "dark");
    await context.close();
  });

test("on phones the tabs sit two by two, at least 44px tall, and nothing scrolls sideways", async ({
  page,
}) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await ready(page);
    const boxes = await page
      .locator("#roles .ld-role-tab")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    for (const b of boxes)
      expect(b.height, `${width}px`).toBeGreaterThanOrEqual(44);
    expect(Math.round(boxes[0].top)).toBe(Math.round(boxes[1].top));
    expect(boxes[2].top).toBeGreaterThan(boxes[0].bottom - 1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      `${width}px`,
    ).toBe(false);
  }
});

test("before the page's script runs, CSS alone shows the tab row and only the first role (no flash)", async ({
  page,
}) => {
  // landing-boot.js still runs (it sets html.js), but the app bundle never loads, so this is the first paint.
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bjs\b/);
  expect(await page.locator(".ld-roles").getAttribute("data-ready")).toBeNull();
  await expect(page.locator("#roles .ld-roles-tabs")).toBeVisible();
  await expect(page.locator("#roles [role]")).toHaveCount(0);
  expect(await showing(page)).toBe("1000");
  await expect(tab(page, 0)).toHaveAttribute("data-selected", "true");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the four roles are stacked under their own headings, with no tab row", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#roles .ld-roles-tabs")).toBeHidden();
    expect(await showing(page)).toBe("1111");
    await expect(page.locator("#roles h3")).toHaveText(TABS);
    for (const h3 of await page.locator("#roles h3").all())
      expect(
        await h3.evaluate((el) => el.getBoundingClientRect().width),
      ).toBeGreaterThan(50);
    await expect(page.locator("#roles [role]")).toHaveCount(0);
  });
});
