import { expect, test } from "@playwright/test";
import { scrollThrough } from "./helpers";

// The public landing page against its criteria (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md): what it loads, and the strict
// Content-Security-Policy.
// Runs against a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

test("loads nothing from other sites (no Firebase, reCAPTCHA or trackers)", async ({
  page,
}) => {
  const others: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:4180")) others.push(r.url());
  });
  await page.goto("/");
  await scrollThrough(page);
  expect(others).toEqual([]);
});

// The policy in section 10 of docs/miscellaneous-specs/LANDING_REDESIGN_SPEC.md (LR31): no inline scripts or styles.
// vercel.json sends only a report-only policy today, so the test adds this one itself.
const STRICT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

test("runs under a strict Content-Security-Policy with no violations", async ({
  page,
}) => {
  const html = await (await page.request.get("/")).text();
  expect(html, "a style attribute in the prerendered page").not.toMatch(
    /\sstyle="/,
  );
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { __cspViolations: seen });
    document.addEventListener("securitypolicyviolation", (e) =>
      seen.push(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`),
    );
  });
  await page.route("**/*", async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    if ((headers["content-type"] ?? "").includes("text/html"))
      headers["content-security-policy"] = STRICT_CSP;
    await route.fulfill({ response, headers });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await scrollThrough(page);
  await page
    .getByRole("radiogroup", { name: "Colour theme" })
    .first()
    .getByRole("radio", { name: "Dark theme" })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  // Hover the hero's Sign In so the hover styles are applied under the policy too.
  await page
    .locator(".ld-hero-card")
    .getByRole("link", { name: "Sign In" })
    .hover();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __cspViolations: string[] }).__cspViolations,
    ),
  ).toEqual([]);
});
