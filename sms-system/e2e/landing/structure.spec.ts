import { expect, test } from "@playwright/test";
import { axe, cardStates, ctaScale, scrollCta, scrollThrough } from "./helpers";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): accessibility, structure, keyboard,
// the theme switch and the page without JavaScript.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [375, 768, 1280, 2560]) {
    test(`no WCAG 2.2 AA violations, ${colorScheme}, ${width}px`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await scrollThrough(page);
      // Scan the settled state: back at the top, with the header split over the hero.
      await expect(page.locator(".ld-header")).toHaveAttribute(
        "data-at-top",
        "true",
      );
      expect(await axe(page)).toEqual([]);
    });
  }
}

test("the page hydrates with no React error or warning (7.9)", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (
      (m.type() === "error" || m.type() === "warning") &&
      /hydrat|did not match|Minified React error #(418|419|421|422|423|425)/i.test(
        m.text(),
      )
    )
      problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  await scrollThrough(page);
  await page.waitForTimeout(300);
  expect(problems).toEqual([]);
});

test("one h1, the landmarks, and the footer outside main", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("header")).toHaveCount(1);
  await expect(page.locator("main#main")).toHaveCount(1);
  await expect(page.locator("main footer")).toHaveCount(0);
  await expect(
    page.locator("body > #landing-root > footer, #landing-root > footer"),
  ).toHaveCount(1);
});

test("the skip link is the first stop and moves focus to the main content", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "Safari moves focus with Tab to links only when its setting is on",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("keyboard order runs through the header, then the hero", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "Safari moves focus with Tab to links only when its setting is on",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const names: string[] = [];
  // Skip link, brand, the five menu links (FAQ is the fifth from LR-D3a), the theme button, Sign In, Try the demo.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    names.push(
      await page.evaluate(() =>
        (
          document.activeElement?.getAttribute("aria-label") ||
          document.activeElement?.textContent ||
          ""
        ).trim(),
      ),
    );
  }
  expect(names[0]).toBe("Skip to content");
  expect(names).toContain("Features");
  expect(names.some((n) => n.startsWith("Try the demo"))).toBe(true);
  expect(names).toContain("Sign In");
});

test("theme switch: arrow keys choose, the choice is kept, and the page follows it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const group = page.getByRole("radiogroup", { name: "Colour theme" }).first();
  await group.getByRole("radio", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(
    group.getByRole("radio", { name: "Dark theme" }),
  ).toHaveAttribute("aria-checked", "true");
  await group.getByRole("radio", { name: "Dark theme" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(
    group.getByRole("radio", { name: "Light theme" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("all content and links are there, the menu opens, and JavaScript-only controls are hidden", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Run your whole school");
    await expect(page.locator("#features h3")).toHaveCount(5);
    await expect(page.locator("#steps h3")).toHaveCount(3);
    await expect(page.locator("noscript")).toHaveCount(1);
    expect(await cardStates(page)).toEqual(
      Array(4).fill({ opacity: 1, x: 0, y: 0 }),
    );
    // The call-to-action zoom is CSS only, so it still follows the scroll where supported; on screen it is full size.
    await scrollCta(page, 1);
    await expect.poll(() => ctaScale(page)).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.getByRole("radiogroup")).toHaveCount(0);
    await page.locator(".ld-menu > summary").click();
    await expect(
      page.locator(".ld-menu").getByRole("link", { name: "Features" }),
    ).toBeVisible();
  });

  test.describe("on a touch phone", () => {
    // axe cannot run here: it injects a script, which a page with JavaScript off refuses. The two checks below cover
    // what it would flag (a sideways scroller that is not a tab stop).
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 375, height: 812 },
    });

    test("the feature list stays stacked, with no sideways scroll and no tab stop", async ({
      page,
    }) => {
      await page.goto("/");
      const list = page.locator(".ld-story-list");
      expect(
        await list.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const [first, second] = await page
        .locator(".ld-story-item")
        .evaluateAll((els) =>
          els.slice(0, 2).map((el) => el.getBoundingClientRect()),
        );
      expect(second.top).toBeGreaterThanOrEqual(first.bottom);
      await expect(list).not.toHaveAttribute("tabindex", /.*/);
    });
  });

  test("follows the device theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const bg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(bg).toBe("rgb(11, 21, 48)");
  });
});
