import { expect, test, type Page } from "@playwright/test";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): finding your place,
// the header's section highlighting (LR12, LR27) and the feature story's rail and links (6.3).
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

/** Scrolls so the middle of the window is `part` of the way down the element. */
function centre(page: Page, selector: string, part = 0.5) {
  return page
    .locator(selector)
    .first()
    .evaluate((el, p) => {
      const r = el.getBoundingClientRect();
      window.scrollTo({
        top: r.top + window.scrollY + r.height * p - window.innerHeight / 2,
        behavior: "instant",
      });
    }, part);
}

/** The colour `Highlight` resolves to in this browser. */
const highlight = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "Highlight";
    document.body.append(probe);
    const h = getComputedStyle(probe).color;
    probe.remove();
    return h;
  });

const current = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".ld-header nav a[aria-current]")].map(
      (a) => `${a.getAttribute("href")}=${a.getAttribute("aria-current")}`,
    ),
  );

test("the header lights the link for the section on screen, and none elsewhere (LR12, LR27)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  // Over the hero: no link is current.
  await expect.poll(() => current(page)).toEqual([]);
  // Each linked section lights its link, in both the desktop bar and the menu (which is hidden at this width).
  for (const id of ["features", "workflows", "import", "privacy", "faq"]) {
    await centre(page, `#${id}`);
    await expect
      .poll(() => current(page))
      .toEqual([`#${id}=true`, `#${id}=true`]);
  }
  // The loop ends on the FAQ, so its link is the current one.
  const link = page.locator('.ld-header nav a[href="#faq"]').first();
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  // The live register sits between linked sections but has no menu link: none is current over it.
  await centre(page, "#register");
  await expect.poll(() => current(page)).toEqual([]);
  // Who it's for has no menu link either (the menu stays at five; LR44).
  await centre(page, "#roles");
  await expect.poll(() => current(page)).toEqual([]);
  // Everything included has no menu link (LR42): none is current over it.
  await centre(page, "#included");
  await expect.poll(() => current(page)).toEqual([]);
  // How it works gave its menu link to Import (LR41): none is current over it either.
  await centre(page, "#steps");
  await expect.poll(() => current(page)).toEqual([]);
  // The closing banner and the footer have no menu link: none is current there.
  await centre(page, ".ld-cta-zoom");
  await expect.poll(() => current(page)).toEqual([]);
});

test("the current link's underline uses the system highlight in forced colours (6.5)", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await centre(page, "#features");
  const link = page.locator('.ld-header nav a[href="#features"]').first();
  await expect(link).toHaveAttribute("aria-current", "true");
  // Polled: the colour fades in (transition-colors).
  const system = await highlight(page);
  await expect
    .poll(() => link.evaluate((el) => getComputedStyle(el).textDecorationColor))
    .toBe(system);
});

test.describe("the feature story on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the rail under the picture has one segment per feature and follows the scroll (6.3)", async ({
    page,
  }) => {
    await page.goto("/");
    const items = page.locator(".ld-story-item");
    const segments = page.locator(".ld-rail-seg");
    const count = await items.count();
    await expect(segments).toHaveCount(count);
    // Decoration only: inside the picture's aria-hidden wrapper, with nothing to click or focus.
    await expect(page.locator(".ld-story-sticky")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(page.locator(".ld-rail a, .ld-rail button")).toHaveCount(0);
    for (const i of [0, 2, count - 1]) {
      await centre(page, `.ld-story-item >> nth=${i}`);
      await expect(items.nth(i)).toHaveAttribute("data-active", "true");
      await expect(
        page.locator('.ld-rail-seg[data-current="true"]'),
      ).toHaveCount(1);
      await expect(segments.nth(i)).toHaveAttribute("data-current", "true");
    }
  });

  test("each feature title links to its own item, which becomes the current one", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); // jump, so the check needs no waiting for smooth scrolling
    await page.goto("/");
    await centre(page, ".ld-story-item >> nth=0");
    const items = page.locator(".ld-story-item");
    const last = (await items.count()) - 1;
    const link = items.nth(last).locator("h3 a");
    const id = await items.nth(last).getAttribute("id");
    await expect(link).toHaveAttribute("href", `#${id}`);
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(items.nth(last)).toHaveAttribute("data-active", "true");
    await expect(items.nth(last)).toBeInViewport();
  });

  test("in forced colours the current rail segment uses the system highlight (6.5)", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/");
    await centre(page, ".ld-story-item >> nth=1");
    const seg = page.locator('.ld-rail-seg[data-current="true"]');
    await expect(seg).toHaveCount(1);
    // Polled: the fill fades in (transition-colors).
    const system = await highlight(page);
    await expect
      .poll(() => seg.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe(system);
    const outlines = await page
      .locator(".ld-rail-seg")
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).outlineStyle));
    expect(new Set(outlines)).toEqual(new Set(["solid"]));
  });
});
