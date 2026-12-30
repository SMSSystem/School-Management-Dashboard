import { expect, test, type Page } from "@playwright/test";

// The Import section (LANDING_REDESIGN_SPEC.md 7.6, LR21, LR41): a copy of the app's Import Data page taking a
// Gradebook file, played once when it comes on screen, with Replay afterwards, like the live register. Runs against a
// production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

const DESCRIPTION =
  "A Gradebook import for Science, Grade 4B, Term 2: one score over the column's maximum is flagged before anything is saved, corrected, and the three scores are saved.";
const ERROR = 'Row 4: score (17) exceeds max score (10) for column "Quiz"';
const DONE = "3 of 3 documents written successfully.";
const FINAL = { score: "7", error: false, summary: false, done: true };

/** What the mock shows: Dwayne's score (the top one drawn), and whether the error, summary and done line show. */
function shown(page: Page) {
  return page.evaluate(() => {
    const on = (el: Element | null) => {
      if (!el) return false;
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && parseFloat(s.opacity) > 0.5;
    };
    const root = document.querySelector(".ld-import")!;
    const fixed = root.querySelector(".ld-imp-fixed");
    return {
      score: on(fixed)
        ? fixed!.textContent
        : root.querySelector(".ld-imp-bad")?.textContent,
      error: on(root.querySelector(".ld-imp-error")),
      summary: on(root.querySelector(".ld-imp-summary")),
      done: on(root.querySelector(".ld-imp-done")),
    };
  });
}

const state = (page: Page) =>
  page.locator(".ld-import").getAttribute("data-state");

const toMock = (page: Page) =>
  page
    .locator(".ld-import")
    .evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );

const replay = (page: Page) =>
  page.getByRole("button", { name: "Replay the import" });

test.use({ viewport: { width: 1280, height: 900 } });

test("with JavaScript, the mock shows the first upload until it comes on screen", async ({
  page,
}) => {
  await page.goto("/");
  expect(await state(page)).toBeNull();
  expect(await shown(page)).toEqual({
    score: "17",
    error: false,
    summary: false,
    done: false,
  });
});

test("it plays once: the check flags the row before anything is saved, then the fix is saved (7.6)", async ({
  page,
}) => {
  await page.goto("/");
  await toMock(page);
  await expect.poll(() => state(page)).toBe("playing");
  // The error shows while the score is still 17, and before the done line. That lasts about 1.4 s, so check often:
  // the default back-off (up to 1 s between checks) can miss it on a slow run.
  await expect
    .poll(() => shown(page), { intervals: [50] })
    .toEqual({ score: "17", error: true, summary: false, done: false });
  await expect(page.locator(".ld-imp-error")).toContainText(ERROR);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(await shown(page)).toEqual(FINAL);
  await expect(page.locator(".ld-imp-done")).toHaveText(DONE);
  await expect(replay(page)).toBeVisible();
  // Away and back: it does not play again on its own.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await toMock(page);
  await page.waitForTimeout(500);
  expect(await state(page)).toBe("done");
});

test("Replay plays it again from the first upload, and focus stays on the button", async ({
  page,
}) => {
  await page.goto("/");
  await toMock(page);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  // Replay must replace the drawn mock (its `key`), which restarts every animation from the first upload; the first
  // upload itself is checked by the first test. (Checking for 17 here raced the animation in WebKit, as in
  // register.spec.ts.)
  await page
    .locator(".ld-import .ld-mock")
    .evaluateAll((els) => els.forEach((el) => el.setAttribute("data-old", "")));
  await replay(page).click();
  expect(await state(page)).toBe("playing");
  await expect(replay(page)).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".ld-import [data-old]")).toHaveCount(0);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(await shown(page)).toEqual(FINAL);
  await expect(replay(page)).toBeFocused();
  await expect(replay(page)).not.toHaveAttribute("aria-disabled");
});

test("it is one picture with a description, and only Replay can take focus", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".ld-import [role=img]")).toHaveAttribute(
    "aria-label",
    DESCRIPTION,
  );
  await toMock(page);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(
    await page
      .locator(".ld-import")
      .evaluate((el) =>
        [...el.querySelectorAll("a, button, input, [tabindex]")].map(
          (f) => f.getAttribute("aria-label") ?? f.textContent,
        ),
      ),
  ).toEqual(["Replay the import"]);
});

test("the six import targets are listed, each with a heading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#import h3")).toHaveText([
    "Students",
    "General Attendance",
    "Subject Attendance",
    "Gradebook",
    "Results",
    "Disciplinary Actions",
  ]);
});

test("with reduced motion it is simply imported, with no Replay", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await shown(page)).toEqual(FINAL);
  await toMock(page);
  await expect.poll(() => state(page)).toBe("done");
  await page.waitForTimeout(300);
  await expect(replay(page)).toHaveCount(0);
  expect(await shown(page)).toEqual(FINAL);
});

test("nothing below moves while it plays or when Replay appears (CLS)", async ({
  page,
}) => {
  await page.goto("/");
  const stepsTop = () =>
    page
      .locator("#steps")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await stepsTop();
  // Within half a pixel: Firefox adds a fraction of a pixel of rounding to top + scrollY once the page has scrolled,
  // and a real shift is at least a pixel.
  await toMock(page);
  await expect
    .poll(() => shown(page), { intervals: [50] })
    .toMatchObject({ error: true });
  expect(await stepsTop()).toBeCloseTo(before, 0);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  await expect(replay(page)).toBeVisible();
  expect(await stepsTop()).toBeCloseTo(before, 0);
});

test("the trust strip's import item links to the section", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", {
    name: "Imports from your spreadsheets",
  });
  await expect(link).toHaveAttribute("href", "#import");
  await link.click();
  await expect(page).toHaveURL(/#import$/);
  await expect(page.locator("#import-title")).toBeInViewport();
});

test("at 320px nothing scrolls sideways, while it plays or after", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  const sideways = () =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
  await toMock(page);
  await expect
    .poll(() => shown(page), { intervals: [50] })
    .toMatchObject({ error: true });
  expect(await sideways()).toBe(0);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(await sideways()).toBe(0);
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the mock is imported, with no Replay", async ({ page }) => {
    await page.goto("/");
    await toMock(page);
    expect(await shown(page)).toEqual(FINAL);
    await expect(page.locator(".ld-import button")).toHaveCount(0);
  });
});
