import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { dismissTourIfPresent, forceLiveData, login } from "./helpers";

// The people lists' filters and tours (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, sections 10 and 13; PR C),
// driven against the live QA institution in Chromium. The cross-browser checks run on a test page with no Firebase
// (e2e/people/, npm run test:e2e:people). Nothing here writes school data: the only write is the account's own
// toursCompleted flag when a tour ends. Reads stay small: each list is the cached users list (Spectators: one listener),
// read once per sign-in.

const INSTITUTION_NAME = process.env.QA_INSTITUTION_NAME;
const ADMIN = {
  email: process.env.QA_ADMIN_EMAIL,
  password: process.env.QA_ADMIN_PASSWORD,
};
const TEACHER = {
  email: process.env.QA_TEACHER_EMAIL,
  password: process.env.QA_TEACHER_PASSWORD,
};
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// Each page, its heading, and how many steps an admin's tour has (lib/peopleTourSteps.ts: Class or Subject only on
// Students and Teachers).
const PAGES = [
  { path: "/dashboard/list/students", heading: "All Students", adminSteps: 10 },
  { path: "/dashboard/list/teachers", heading: "All Teachers", adminSteps: 10 },
  { path: "/dashboard/list/parents", heading: "All Parents", adminSteps: 9 },
  {
    path: "/dashboard/list/spectators",
    heading: "All Spectators",
    adminSteps: 9,
  },
] as const;

type Who = { email?: string; password?: string };

async function signIn(page: Page, who: Who) {
  await login(page, {
    institutionLabel: INSTITUTION_NAME!,
    email: who.email!,
    password: who.password!,
  });
  await dismissTourIfPresent(page);
}

// The page's own content, as specs 32 and 33 check it: the tour card is drawn inside main (NextStepViewport). The
// sidebar and the dev-only data-mode badge are outside it.
async function expectNoViolations(page: Page) {
  const result = await new AxeBuilder({ page })
    .include("main")
    .withTags(WCAG_TAGS)
    .analyze();
  expect(
    result.violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    ),
  ).toEqual([]);
}

/** Opens a list and waits for its rows. False when the list is empty, so it has no tour to take. */
async function openList(
  page: Page,
  path: string,
  heading: string,
): Promise<boolean> {
  await page.goto(path);
  await expect(
    page.getByRole("heading", { level: 1, name: heading }),
  ).toBeVisible({ timeout: 30_000 });
  const count = page.locator("#tour-people-count");
  await expect(count).not.toContainText("Loading", { timeout: 30_000 });
  await expect(count).toContainText(/\d|No /, { timeout: 30_000 });
  return (await page.locator("#tour-people-row").count()) > 0;
}

/** Walks a tour to the end, checking every card stays inside the screen; axe runs on the first card. */
async function walkTour(page: Page, steps: number, width: number) {
  await page.getByRole("button", { name: "Take a tour" }).click();
  for (let i = 0; i < steps; i++) {
    const next = page.getByRole("button", {
      name: i === steps - 1 ? "Finish Tour" : "Next →",
    });
    await expect(next, `step ${i + 1}`).toBeVisible();
    for (const button of [
      next,
      page.getByRole("button", { name: "Skip Tour" }),
    ]) {
      const box = await button.boundingBox();
      expect(box, `step ${i + 1}`).not.toBeNull();
      expect(box!.x, `step ${i + 1}`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `step ${i + 1}`).toBeLessThanOrEqual(width);
    }
    if (i === 0) await expectNoViolations(page);
    await next.click();
  }
  await expect(page.getByRole("button", { name: "Skip Tour" })).toBeHidden();
}

test.describe("admin", () => {
  test.beforeEach(() => {
    test.skip(
      !ADMIN.email || !ADMIN.password || !INSTITUTION_NAME,
      "QA_ADMIN_* or QA_INSTITUTION_NAME missing from .env.qa",
    );
  });

  test("stacks filters on Teachers and clears them all at once", async ({
    page,
    context,
  }) => {
    await forceLiveData(context);
    await signIn(page, ADMIN);
    test.skip(
      !(await openList(page, PAGES[1].path, PAGES[1].heading)),
      "the QA institution has no teachers",
    );
    const clearAll = page.getByRole("button", { name: /Clear all filters/ });
    await expect(clearAll).toHaveCount(0);
    await page.getByLabel("Gender").selectOption({ label: "Not recorded" });
    await expect(clearAll).toContainText("1 active");
    // The first letter anyone matches: enabled chips are named by the letter alone.
    const letter = page
      .getByRole("toolbar", { name: "Filter by first letter" })
      .getByRole("button", { name: /^[A-Z]$/ })
      .first();
    if ((await letter.count()) > 0) {
      await letter.click();
      await expect(letter).toHaveAttribute("aria-pressed", "true");
      await expect(clearAll).toContainText("2 active");
    }
    await clearAll.click();
    await expect(clearAll).toHaveCount(0);
    await expect(
      page.getByRole("searchbox", { name: "Search by name" }),
    ).toBeFocused();
  });

  for (const [label, width, height] of [
    ["a phone", 375, 812],
    ["a desktop", 1280, 800],
  ] as const) {
    test(`takes all four people tours on ${label}`, async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width, height });
      await forceLiveData(context);
      await signIn(page, ADMIN);
      let walked = 0;
      for (const { path, heading, adminSteps } of PAGES) {
        // An empty list offers no tour; the guard test pins that rule, so there is nothing to walk.
        if (!(await openList(page, path, heading))) {
          await expect(
            page.getByRole("button", { name: "Take a tour" }),
          ).toHaveCount(0);
          continue;
        }
        await walkTour(page, adminSteps, width);
        walked++;
      }
      expect(
        walked,
        "at least the Students and Teachers lists have people",
      ).toBeGreaterThanOrEqual(2);
    });
  }
});

test.describe("teacher", () => {
  test.beforeEach(() => {
    test.skip(
      !TEACHER.email || !TEACHER.password || !INSTITUTION_NAME,
      "QA_TEACHER_* or QA_INSTITUTION_NAME missing from .env.qa",
    );
  });

  test("is sent away from Teachers and Parents, and takes the Students tour on a phone without the admin steps", async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await forceLiveData(context);
    await signIn(page, TEACHER);
    for (const path of [
      "/dashboard/list/teachers",
      "/dashboard/list/parents",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 25_000 });
    }
    test.skip(
      !(await openList(page, PAGES[0].path, PAGES[0].heading)),
      "the teacher's Students list is empty",
    );
    await expect(page.getByLabel("Signed in")).toHaveCount(0);
    // Search, Class, Gender, letters, Filters add up, count, row (lib/peopleTourSteps.ts).
    await walkTour(page, 8, 375);
  });
});
