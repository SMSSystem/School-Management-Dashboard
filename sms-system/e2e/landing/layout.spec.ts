import { expect, test } from "@playwright/test";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): layout on phones, laptops and wide
// screens.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

test.describe("on a touch phone", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 812 },
  });

  test("features become a swipe strip with snapping and buttons", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName === "firefox",
      "Firefox does not emulate mobile devices",
    );
    await page.goto("/");
    const strip = page.locator(".ld-story-list");
    await expect(strip).toHaveCSS("scroll-snap-type", /x mandatory/);
    expect(
      await strip.evaluate((el) => el.scrollWidth > el.clientWidth * 3),
    ).toBe(true);
    // A tab stop here, since it scrolls sideways; its icon-only buttons carry a title (P6).
    await expect(strip).toHaveAttribute("tabindex", "0");
    for (const name of ["Previous feature", "Next feature"])
      await expect(page.getByRole("button", { name })).toHaveAttribute(
        "title",
        name,
      );
    await page.getByRole("button", { name: "Next feature" }).click();
    await expect
      .poll(() => strip.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(0);
  });
});

test("on desktop the feature list is not a tab stop (it does not scroll)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  // Wait for hydration, which is when the list would become a tab stop. (Waiting for "networkidle" stalled in WebKit
  // under parallel runs once the Import section was added, though every request had finished; LR-D2a.)
  await expect(page.locator(".ld-flow")).toHaveAttribute("data-ready", "true");
  await expect(page.locator(".ld-story-list")).not.toHaveAttribute(
    "tabindex",
    /.*/,
  );
});

test("sizes grow with the screen beyond 1440px and never overflow sideways", async ({
  page,
}) => {
  for (const [width, minRoot] of [
    [320, 16],
    [1440, 16],
    [2560, 22],
    [3840, 29],
  ] as const) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const { root, overflow } = await page.evaluate(() => ({
      root: parseFloat(getComputedStyle(document.documentElement).fontSize),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    expect(root, `${width}px`).toBeGreaterThanOrEqual(minRoot);
    expect(overflow, `${width}px`).toBe(false);
  }
});

test("step cards stack on short laptop windows only where a whole card fits", async ({
  page,
}) => {
  const cases = [
    { width: 1280, height: 585, sticky: true },
    { width: 1366, height: 657, sticky: true },
    { width: 1280, height: 800, sticky: true },
    { width: 767, height: 740, sticky: true },
    { width: 1024, height: 500, sticky: false },
    { width: 375, height: 812, sticky: true },
    { width: 375, height: 667, sticky: false },
  ];
  for (const { width, height, sticky } of cases) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const cards = await page.locator(".ld-step").evaluateAll((els) =>
      els.map((el) => ({
        position: getComputedStyle(el).position,
        top: parseFloat(getComputedStyle(el).top),
        height: el.getBoundingClientRect().height,
      })),
    );
    for (const card of cards) {
      expect(card.position, `${width}x${height}`).toBe(
        sticky ? "sticky" : "static",
      );
      // A stuck card always fits below its offset, so the next card never covers part of it unseen.
      if (sticky)
        expect(
          card.top + card.height,
          `${width}x${height}`,
        ).toBeLessThanOrEqual(height);
    }
  }
});

// Container queries (6.2): the step and privacy cards follow the space they are given, not the window. Narrowing only
// their containers on a wide window must stack them, which a media query would not do.
test("step and privacy cards follow their container's width, not the window's", async ({
  page,
}) => {
  const columns = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      );
  for (const [width, step, privacy] of [
    [375, 1, 1],
    [768, 2, 2],
    [1280, 2, 4],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(await columns(".ld-step"), `steps at ${width}px`).toBe(step);
    expect(await columns(".ld-privacy-cards"), `privacy at ${width}px`).toBe(
      privacy,
    );
  }
  // Still 1280px wide: squeeze only the containers.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("#steps ol")!.style.width = "30rem";
    document.querySelector<HTMLElement>(
      ".ld-privacy-cards",
    )!.parentElement!.style.width = "30rem";
  });
  expect(await columns(".ld-step")).toBe(1);
  expect(await columns(".ld-privacy-cards")).toBe(1);
});

test("each step picture is a 4:3 crop with its space reserved", async ({
  page,
}) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const shots = page.locator(".ld-step-shot img:visible");
    await expect(shots).toHaveCount(3);
    for (const img of await shots.all()) {
      // Before the lazy file arrives, width and height already hold the space (no layout shift).
      expect(await img.getAttribute("width")).toBe("800");
      expect(await img.getAttribute("height")).toBe("600");
      const box = (await img.boundingBox())!;
      expect(box.width / box.height).toBeCloseTo(4 / 3, 1);
    }
  }
});

// The menu holds five links from LR-D3a (FAQ, LR43). At 64rem, the narrowest width with the desktop bar, all five sit
// on one line and the bar's buttons still fit beside them.
test("at 64rem the desktop bar fits all five menu links on one line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/");
  const links = page.locator(".ld-header-nav a");
  await expect(links).toHaveText([
    "Features",
    "Workflows",
    "Import",
    "Privacy",
    "FAQ",
  ]);
  for (const link of await links.all()) await expect(link).toBeVisible();
  const fit = await page.evaluate(() => {
    const bar = document.querySelector(".ld-header-bar")!;
    const tops = [...document.querySelectorAll(".ld-header-nav a")].map((a) =>
      Math.round(a.getBoundingClientRect().top),
    );
    return {
      oneLine: new Set(tops).size === 1,
      fits: bar.scrollWidth <= bar.clientWidth,
      inView: bar.getBoundingClientRect().right <= window.innerWidth,
    };
  });
  expect(fit).toEqual({ oneLine: true, fits: true, inView: true });
});
