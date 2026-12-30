import { expect, test, type Locator, type Page } from "@playwright/test";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): the pointer effects
// (6.3), the hero laptop's tilt and the privacy cards' spotlight. Mouse only, with motion allowed.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

const vars = (el: Locator, names: string[]) =>
  el.evaluate(
    (node, list) =>
      list.map((n) => (node as HTMLElement).style.getPropertyValue(n)),
    names,
  );

async function overHero(page: Page, x: number, y: number) {
  const box = (await page.locator("#top").boundingBox())!;
  await page.mouse.move(box.x + box.width * x, box.y + 200 * y + 100);
}

test("the hero laptop leans towards the mouse, up to 4 degrees, and back when it leaves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const hero = page.locator("#top");
  await overHero(page, 0.95, 0);
  await expect
    .poll(async () => (await vars(hero, ["--tilt-y"]))[0])
    .toMatch(/deg$/);
  const [x, y] = (await vars(hero, ["--tilt-x", "--tilt-y"])).map(parseFloat);
  // Right of centre and near the top: it turns to face up and right.
  expect(y).toBeGreaterThan(2);
  expect(x).toBeGreaterThan(0);
  for (const a of [x, y]) expect(Math.abs(a)).toBeLessThanOrEqual(4);
  await expect
    .poll(() =>
      page.locator(".ld-tilt").evaluate((el) => getComputedStyle(el).transform),
    )
    .not.toBe("none");
  // Leaving the hero removes the variables, so it eases back to rest.
  await page.mouse.move(640, 790);
  await page.evaluate(() =>
    window.scrollTo({ top: 3000, behavior: "instant" }),
  );
  await page.mouse.move(600, 400);
  await expect.poll(async () => (await vars(hero, ["--tilt-y"]))[0]).toBe("");
});

test("nothing tilts with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await overHero(page, 0.9, 0.1);
  await overHero(page, 0.8, 0.2);
  await page.waitForTimeout(200);
  expect(await vars(page.locator("#top"), ["--tilt-x"])).toEqual([""]);
  expect(
    await page
      .locator(".ld-tilt")
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe("none");
});

test.describe("on a touch tablet", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1024, height: 768 },
  });

  test("nothing tilts", async ({ page, browserName }) => {
    test.skip(
      browserName === "firefox",
      "Firefox does not emulate mobile devices",
    );
    await page.goto("/");
    await page.locator("#top").tap({ position: { x: 900, y: 200 } });
    await page.waitForTimeout(200);
    expect(await vars(page.locator("#top"), ["--tilt-x"])).toEqual([""]);
  });
});

test("a soft light follows the mouse inside each privacy card", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const card = page.locator(".ld-privacy-cards > li").nth(1);
  await card.scrollIntoViewIfNeeded();
  await expect(card).toHaveCSS("opacity", "1");
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.75);
  await expect
    .poll(async () => (await vars(card, ["--x", "--y"])).map(parseFloat))
    .toEqual([expect.closeTo(25, 0), expect.closeTo(75, 0)]);
  const glow = () =>
    card.evaluate((el) => getComputedStyle(el, "::before").opacity);
  await expect.poll(glow).toBe("1");
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.25);
  await expect
    .poll(async () => (await vars(card, ["--x"])).map(parseFloat))
    .toEqual([expect.closeTo(75, 0)]);
  // Leaving the card dims the light and removes the variables.
  await page.mouse.move(box.x - 40, box.y - 40);
  await expect.poll(glow).toBe("0");
  expect(await vars(card, ["--x"])).toEqual([""]);
});
