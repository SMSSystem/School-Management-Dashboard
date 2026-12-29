import { expect, test } from "@playwright/test";
import { scrollThrough } from "./helpers";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): fonts and type sizes.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

test("uses only its two font families, Fraunces and Plus Jakarta Sans (LR6)", async ({
  page,
}) => {
  const fonts: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "font") fonts.push(r.url());
  });
  await page.goto("/");
  await scrollThrough(page);
  const families = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((f) => f.status === "loaded")
      .map((f) => f.family.replace(/"/g, ""))
      .sort();
  });
  expect(families).toEqual(["Fraunces", "Plus Jakarta Sans"]);
  // WebKit fetches a preloaded font a second time when it is used, so compare the set of files.
  const files = new Set(
    fonts.map((u) => u.replace(/^.*\/|-[\w-]{8}\.woff2$/g, "")),
  );
  expect([...files].sort()).toEqual([
    "fraunces-latin-opsz-normal",
    "plus-jakarta-sans-latin-wght-normal",
  ]);
});

test("headings follow the fluid type scale, and eyebrows are bold upper case (5.2)", async ({
  page,
}) => {
  // [window width, h1, h2, card title], in px at the browser's 16px root: the 375px and 1440px ends of each clamp(),
  // a point between them, and past 1440px, where they follow the growing root. The eyebrow above each h2 stays
  // 0.8125rem (13px) at every width.
  for (const [width, hero, section, card] of [
    [375, 44, 32, 26],
    [900, 59.8, 39.9, 30.9],
    [1440, 76, 48, 36],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const sizes = await page.evaluate(() => {
      const h2 = document.querySelector("#features-title")!;
      return [
        document.querySelector("h1")!,
        h2,
        document.querySelector('section[aria-labelledby="steps-title"] ol h3')!,
        h2.previousElementSibling!,
      ].map((el) => parseFloat(getComputedStyle(el).fontSize));
    });
    expect(sizes[0], `h1 at ${width}px`).toBeCloseTo(hero, 0);
    expect(sizes[1], `h2 at ${width}px`).toBeCloseTo(section, 0);
    expect(sizes[2], `card title at ${width}px`).toBeCloseTo(card, 0);
    expect(sizes[3], `eyebrow at ${width}px`).toBeCloseTo(13, 0);
  }

  await page.setViewportSize({ width: 2560, height: 900 });
  await page.goto("/");
  const wide = await page.evaluate(() => {
    const px = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
    return {
      root: px(document.documentElement),
      h1: px(document.querySelector("h1")!),
    };
  });
  expect(wide.h1 / wide.root).toBeCloseTo(4.75, 2);

  const eyebrow = page
    .locator("#features-title")
    .locator("xpath=preceding-sibling::p[1]");
  await expect(eyebrow).toHaveCSS("text-transform", "uppercase");
  await expect(eyebrow).toHaveCSS("font-weight", "700");
  await expect(page.locator("h1")).toHaveCSS("text-wrap", /balance/);
});
