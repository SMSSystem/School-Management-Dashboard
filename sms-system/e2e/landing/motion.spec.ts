import { expect, test } from "@playwright/test";
import { cardStates, ctaScale, scrollCta } from "./helpers";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): motion, and motion turned off.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

test("with reduced motion nothing animates", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  // Hover effects change colour at once: the `motion-safe:` fades are not set up at all.
  const heroDemo = page.locator("#main a[href*='sms-demo']").first();
  await heroDemo.hover();
  expect(
    await heroDemo.evaluate((el) => getComputedStyle(el).transitionProperty),
  ).toBe("all");
  await page.locator("footer a").first().hover();
  await page.mouse.wheel(0, 400);
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === "running" &&
            (a.effect?.getTiming().duration ?? 0) > 1,
        ).length,
  );
  expect(running).toBe(0);
  const hero = await page.evaluate(
    () =>
      getComputedStyle(document.querySelector(".ld-hero-card")!).animationName,
  );
  expect(hero).toBe("none");
  expect(await cardStates(page)).toEqual(
    Array(4).fill({ opacity: 1, x: 0, y: 0 }),
  );
  expect(await ctaScale(page)).toBe(1);
});

test.describe("privacy cards slide in one after another", () => {
  for (const { width, height, from } of [
    { width: 1280, height: 585, from: "right" },
    { width: 375, height: 812, from: "below" },
  ] as const) {
    test(`from the ${from} at ${width}px, once`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/");
      const cards = page.locator(".ld-privacy-cards > li");
      // Not reached yet: hidden and offset, with growing delays.
      for (const state of await cardStates(page)) {
        expect(state.opacity).toBe(0);
        if (from === "right") expect(state.x).toBeGreaterThan(0);
        else expect(state.y).toBeGreaterThan(0);
      }
      expect(
        await cards.evaluateAll((els) =>
          els.map((el) => getComputedStyle(el).transitionDelay),
        ),
      ).toEqual(["0s", "0.15s", "0.3s", "0.45s"]);
      await page.locator(".ld-privacy-cards").scrollIntoViewIfNeeded();
      await expect(page.locator(".ld-privacy-cards")).toHaveAttribute(
        "data-revealed",
        "true",
      );
      if (browserName === "webkit") {
        // Playwright's WebKit on Windows stalls transitions part-way (Safari itself does not), so jump any still
        // running to their end; the end state below is what is checked.
        await cards.evaluateAll((els) =>
          els.forEach((el) => {
            el.getBoundingClientRect(); // applies styles, so pending transitions exist now
            el.getAnimations().forEach((a) => a.finish());
          }),
        );
      }
      await expect
        .poll(() => cardStates(page), { timeout: 5000 })
        .toEqual(Array(4).fill({ opacity: 1, x: 0, y: 0 }));
      // Once: scrolling away and back does not hide them again.
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      expect(await cardStates(page)).toEqual(
        Array(4).fill({ opacity: 1, x: 0, y: 0 }),
      );
    });
  }
});

test("the call-to-action card zooms in as it comes on screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 585 });
  await page.goto("/");
  const scrollLinked = await page.evaluate(() =>
    CSS.supports("animation-timeline: view()"),
  );
  const partWay = async () => {
    const scale = await ctaScale(page);
    return scale > 0.92 && scale < 0.99;
  };
  if (scrollLinked) {
    // Tied to the scroll: part-way while half on screen, full size once it is all on screen, smaller again on the
    // way back.
    await scrollCta(page, 0.5);
    await expect.poll(partWay).toBe(true);
    await scrollCta(page, 1);
    await expect.poll(() => ctaScale(page)).toBe(1);
    await scrollCta(page, 0.5);
    await expect.poll(partWay).toBe(true);
  } else {
    // Fallback: small until first seen, then one zoom to full size that stays.
    expect(await ctaScale(page)).toBe(0.92);
    await scrollCta(page, 1);
    await expect.poll(() => ctaScale(page), { timeout: 3000 }).toBe(1);
    await scrollCta(page, 0.5);
    await page.waitForTimeout(200);
    expect(await ctaScale(page)).toBe(1);
  }
});

test("scroll-linked effects have a duration and play where supported (P1)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  test.skip(
    !(await page.evaluate(() => CSS.supports("animation-timeline: scroll()"))),
    "no scroll-driven animations in this engine",
  );
  // landing-motion.css sets 1ms as a guard for engines that skip a scroll-linked animation whose duration is 0s (MDN).
  const durations = await page.evaluate(() =>
    [".ld-hero-card", ".ld-reveal", ".ld-cta-zoom"].map(
      (s) => getComputedStyle(document.querySelector(s)!).animationDuration,
    ),
  );
  for (const d of durations) expect(d).not.toBe("0s");
  const heroScale = () =>
    page.locator(".ld-hero-card").evaluate((el) => {
      const t = getComputedStyle(el).transform;
      return new DOMMatrixReadOnly(t === "none" ? "" : t).a;
    });
  expect(await heroScale()).toBe(1);
  await page.evaluate(() => window.scrollTo({ top: 208, behavior: "instant" }));
  await expect.poll(heroScale).toBeLessThan(1);
});

test("the hero headline rises into place once, inside its own box, and is never hidden (6.3)", async ({
  page,
}) => {
  await page.goto("/");
  const rise = page.locator("#hero-title .ld-rise");
  await expect(rise).toHaveText(/\S/);
  // It ends where it would be with no motion at all, fully inside the h1's box.
  await expect
    .poll(() => rise.evaluate((el) => getComputedStyle(el).transform))
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  const box = await page.locator("#hero-title").boundingBox();
  const text = await rise.boundingBox();
  expect(text!.y).toBeGreaterThanOrEqual(box!.y - 1);
  expect(text!.y + text!.height).toBeLessThanOrEqual(box!.y + box!.height + 1);
  // With reduced motion there is no rise and no clipping.
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page
      .locator("#hero-title")
      .evaluate((el) => getComputedStyle(el).clipPath),
  ).toBe("none");
});

test("the progress bar fills with the scroll, gold over the dark bands, and is gone with reduced motion (6.3)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const bar = page.locator(".ld-progress");
  const supported = await page.evaluate(() =>
    CSS.supports("animation-timeline: scroll()"),
  );
  if (!supported) {
    // Not drawn at all where scroll-driven animations are unsupported.
    await expect(bar).toBeHidden();
    return;
  }
  await expect(bar).toHaveAttribute("aria-hidden", "true");
  const width = () =>
    bar.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  expect(await width()).toBe(0);
  // Over a light section it takes the accent; over the dark privacy band, gold.
  const scrollInto = (id: string) =>
    page.locator(`#${id}`).evaluate((el) =>
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY + 40,
        behavior: "instant",
      }),
    );
  const colour = () =>
    bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  await scrollInto("steps");
  await expect(bar).toHaveAttribute("data-on-dark", "false");
  await expect.poll(width).toBeGreaterThan(100);
  const accent = await colour();
  await scrollInto("privacy");
  await expect(bar).toHaveAttribute("data-on-dark", "true");
  expect(await colour()).not.toBe(accent);
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect.poll(width).toBe(1280);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(bar).toBeHidden();
});
