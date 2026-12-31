import { expect, test } from "@playwright/test";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): what loads first.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

// The hero's screenshot is the page's largest paint (LCP). public/landing-boot.js preloads the current theme's copy
// before the first paint; the <img> tags stay lazy, so the other theme's copy must never load.
for (const [label, width, file] of [
  ["phone", 375, /attendance-mobile(-dark)?\.webp$/],
  ["laptop", 1280, /dashboard(-dark)?-\d+\.webp$/],
] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`preloads only the ${scheme} hero screenshot on a ${label} (LCP, section 11)`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width, height: 800 },
        colorScheme: scheme,
      });
      const page = await context.newPage();
      const hero: string[] = [];
      page.on("request", (r) => {
        const name = new URL(r.url()).pathname.split("/").pop() ?? "";
        if (file.test(name)) hero.push(name);
      });
      await page.goto("/");
      const shown = page.locator("#top img:visible").first();
      await expect(shown).toHaveJSProperty("complete", true);
      const src = await shown.evaluate(
        (img: HTMLImageElement) =>
          new URL(img.currentSrc).pathname.split("/").pop() ?? "",
      );
      expect(src.includes("-dark")).toBe(scheme === "dark");
      // Before any scrolling, the hero's file is the only one of its kind, and only in the current theme.
      expect(new Set(hero)).toEqual(new Set([src]));
      // It came from the preload whose media matches this width (the boot script adds one per hero picture). Only the
      // hero shots count: React also preloads the header logo in the prerendered HTML.
      const preloaded = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLLinkElement>(
            'link[rel="preload"][as="image"][href^="/landing/shots/"]',
          ),
        ]
          .filter((l) => matchMedia(l.media).matches)
          .map(
            (l) =>
              `${l.getAttribute("href")} ${l.getAttribute("imagesrcset") ?? ""}`,
          ),
      );
      expect(preloaded).toHaveLength(1);
      expect(preloaded[0]).toContain(`/landing/shots/${src}`);
      await context.close();
    });
  }
}

// The step pictures (6.2) are lazy: none loads before the steps come near the screen, and then only the current
// theme's copies, at one width each.
for (const scheme of ["light", "dark"] as const) {
  test(`loads only the ${scheme} step pictures, and only near the steps (6.2)`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    const steps: string[] = [];
    page.on("request", (r) => {
      const name = new URL(r.url()).pathname.split("/").pop() ?? "";
      if (/^step-/.test(name)) steps.push(name);
    });
    await page.goto("/");
    // Wait for hydration, not "networkidle", which stalls in WebKit under parallel runs (layout.spec.ts, LR-D2a).
    await expect(page.locator(".ld-flow")).toHaveAttribute(
      "data-ready",
      "true",
    );
    expect(steps).toEqual([]);
    await page.locator("#steps").scrollIntoViewIfNeeded();
    const shots = page.locator(".ld-step-shot img:visible");
    await expect(shots).toHaveCount(3);
    for (const img of await shots.all())
      await expect(img).toHaveJSProperty("complete", true);
    expect(steps.length).toBe(3);
    for (const name of steps)
      expect(name.includes("-dark"), name).toBe(scheme === "dark");
    await context.close();
  });
}
