import { expect, test, type Page } from "@playwright/test";

// The FAQ (LANDING_REDESIGN_SPEC.md 7.2, LR10, LR43): seven native <details>, all closed until the visitor opens one,
// with or without JavaScript. Runs against a production build with the landing page on (playwright.landing.config.ts).
// No Firebase, no sign-in.

const QUESTIONS = [
  "Can we try it before deciding?",
  "Who can see a student's information?",
  "Does it work when the internet drops?",
  "Which devices does it run on?",
  "Is our information used for advertising?",
  "How do we get started?",
  "Can we bring our existing records?",
];

const questions = (page: Page) => page.locator("#faq details");
const summary = (page: Page, i: number) => page.locator("#faq summary").nth(i);

/** Which questions are open, as a string of 1s and 0s. */
const opened = (page: Page) =>
  questions(page).evaluateAll((els) =>
    els.map((d) => ((d as HTMLDetailsElement).open ? 1 : 0)).join(""),
  );

/** Waits for the page's script to take over, so a check is not made too early. The FAQ has no state and so no ready
 *  mark of its own; Everything included's is borrowed, and a failure here may come from that section. */
const hydrated = (page: Page) =>
  expect(page.locator(".ld-included")).toHaveAttribute("data-ready", "true");

const NONE = "0".repeat(QUESTIONS.length);

test("seven questions under one heading, all closed, with no heading inside a summary", async ({
  page,
}) => {
  await page.goto("/");
  expect(await opened(page)).toBe(NONE);
  await hydrated(page);
  expect(await opened(page)).toBe(NONE);
  await expect(page.locator("#faq h2")).toHaveText("Questions schools ask");
  await expect(page.locator("#faq summary")).toHaveText(QUESTIONS);
  await expect(
    page.locator("#faq summary :is(h1, h2, h3, h4, h5, h6)"),
  ).toHaveCount(0);
  await expect(page.locator("#faq :is(h3, h4, h5, h6)")).toHaveCount(0);
});

test("a click, Enter and Space each open a question, and several stay open together", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  await summary(page, 0).click();
  await summary(page, 2).focus();
  await page.keyboard.press("Enter");
  await summary(page, 4).focus();
  await page.keyboard.press("Space");
  await expect.poll(() => opened(page)).toBe("1010100");
  await summary(page, 0).click();
  await expect.poll(() => opened(page)).toBe("0010100");
});

test("the summaries are the section's tab stops, plus the links in the answers that are open", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  const stops = () =>
    page
      .locator("#faq")
      .evaluate((el) =>
        [...el.querySelectorAll("a, button, summary, input, [tabindex]")]
          .filter((f) => f.tagName === "SUMMARY" || f.closest("details")?.open)
          .map((f) => f.textContent?.trim()),
      );
  expect(await stops()).toEqual(QUESTIONS);
  await summary(page, 0).click();
  await summary(page, 6).click();
  const open = await stops();
  expect(open).toHaveLength(QUESTIONS.length + 2);
  expect(open[1]).toMatch(/^The demo school/);
  expect(open[open.length - 1]).toBe("how importing works");
});

test("the answers link to the demo, in a new tab, and to the Import section", async ({
  page,
}) => {
  await page.goto("/");
  await hydrated(page);
  await summary(page, 0).click();
  const demo = page.locator("#faq details").first().getByRole("link");
  await expect(demo).toHaveAttribute("target", "_blank");
  await expect(demo).toHaveAttribute("rel", /noopener/);
  await expect(demo).toContainText("(opens in a new tab)");
  await summary(page, 6).click();
  await page.getByRole("link", { name: "how importing works" }).click();
  await expect(page).toHaveURL(/#import$/);
});

test("at 320px nothing scrolls sideways with every question open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await hydrated(page);
  await questions(page).evaluateAll((els) =>
    els.forEach((d) => ((d as HTMLDetailsElement).open = true)),
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the questions are there, closed, and open with a click", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("#faq summary")).toHaveText(QUESTIONS);
    expect(await opened(page)).toBe(NONE);
    await summary(page, 3).click();
    expect(await opened(page)).toBe("0001000");
    await expect(page.locator("#faq details").nth(3)).toContainText(
      "There is nothing to install.",
    );
  });
});
