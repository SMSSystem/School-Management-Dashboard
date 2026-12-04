import { chromium, type FullConfig } from "@playwright/test";

// Runs once before the people-list checks (playwright.people.config.ts). On a fresh start the dev server bundles the
// page's dependencies on the first visit and then reloads the page, which would land in the middle of a test. Loading
// the harness here, and waiting until it has settled, means every test gets a warm server.
export default async function warmup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:4182";
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const ready = () =>
    page
      .getByRole("heading", { name: "All Teachers" })
      .waitFor({ timeout: 180_000 });
  try {
    await page.goto(`${baseURL}/e2e/people/harness/index.html`, {
      timeout: 180_000,
    });
    await ready();
    // A reload after bundling can still come; wait it out, then make sure the page is there again.
    await page.waitForTimeout(3000);
    await ready();
  } finally {
    await browser.close();
  }
}
