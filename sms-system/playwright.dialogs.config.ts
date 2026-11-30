import { defineConfig, devices } from "@playwright/test";

// Cross-browser checks for the shared dialog (docs/miscellaneous-specs/DIALOGS_SPEC.md): the top layer, keyboard,
// nesting, busy, toasts, scaling, reduced motion, the sheet's swipe and axe (WCAG 2.2 AA), in Chromium, Firefox and
// WebKit. They run against a small test page (e2e/dialogs/harness/) on the dev server and never touch Firebase, so
// they cost no Firestore reads. Separate from playwright.config.ts, which drives the real app against live Firebase.
//
// Run: npm run test:e2e:dialogs
export default defineConfig({
  testDir: "./e2e/dialogs",
  // Loads the harness once first, so the dev server's first-start bundling (and its reload) is over before any test.
  globalSetup: "./e2e/dialogs/warmup.ts",
  fullyParallel: true,
  // The dev server bundles the page's dependencies on its first visits; too many browsers at once time out.
  workers: 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  timeout: 120_000,
  use: {
    baseURL: "http://localhost:4181",
    trace: "retain-on-failure",
    navigationTimeout: 90_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Firefox can't emulate a phone (isMobile), so the touch-screen checks run in the other two.
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
      grepInvert: /@touch/,
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "npx vite --port 4181 --strictPort",
    url: "http://localhost:4181/e2e/dialogs/harness/index.html",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
