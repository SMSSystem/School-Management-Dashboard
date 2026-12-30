import { type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Shared helpers for the landing page's e2e tests (one file per topic in this folder). They run against a production
// build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function axe(page: Page, skipRules: string[] = []) {
  const result = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .disableRules(skipRules)
    .analyze();
  return result.violations.flatMap((v) =>
    v.nodes.map(
      (n) =>
        `${v.id}: ${n.target.join(" ")} -- ${n.any[0]?.message ?? n.failureSummary ?? ""}`,
    ),
  );
}

export async function scrollThrough(page: Page) {
  // Bring every section on screen once, so lazy images load and scroll effects settle before scanning.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
  });
}

// Each privacy card's opacity and offset (px), rounded, for the slide-in checks.
export function cardStates(page: Page) {
  return page.locator(".ld-privacy-cards > li").evaluateAll((els) => {
    return els.map((el) => {
      const s = getComputedStyle(el);
      const m = new DOMMatrixReadOnly(
        s.transform === "none" ? "" : s.transform,
      );
      return {
        opacity: Math.round(parseFloat(s.opacity) * 100) / 100,
        x: Math.round(m.m41),
        y: Math.round(m.m42),
      };
    });
  });
}

// Scrolls so `shown` of the call-to-action card is on screen from the bottom edge (1 = all of it, centred). Uses the
// layout box, since the drawn box is scaled, and scrolls instantly, since the page otherwise scrolls smoothly.
export function scrollCta(page: Page, shown: number) {
  return page.locator(".ld-cta-zoom").evaluate((el, part) => {
    let top = 0;
    for (
      let n = el as HTMLElement | null;
      n;
      n = n.offsetParent as HTMLElement | null
    )
      top += n.offsetTop;
    const h = (el as HTMLElement).offsetHeight;
    const y =
      part >= 1
        ? top - (window.innerHeight - h) / 2
        : top - window.innerHeight + h * part;
    window.scrollTo({ top: y, behavior: "instant" });
  }, shown);
}

// The call-to-action card's current scale, to two places.
export function ctaScale(page: Page) {
  return page.locator(".ld-cta-zoom").evaluate((el) => {
    const t = getComputedStyle(el).transform;
    return (
      Math.round(new DOMMatrixReadOnly(t === "none" ? "" : t).a * 100) / 100
    );
  });
}
