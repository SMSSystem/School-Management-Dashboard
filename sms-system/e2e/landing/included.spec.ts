import { expect, test, type Page } from "@playwright/test";

// Everything included (LANDING_REDESIGN_SPEC.md 7.7, LR20, LR24, LR42): every sidebar page in 11 native <details>
// groups; open in columns from 64rem, closed below it once JavaScript runs, all open without JavaScript. Runs against
// a production build with the landing page on (playwright.landing.config.ts). No Firebase, no sign-in.

const GROUPS = [
  "People",
  "Attendance",
  "Timetable",
  "Teaching",
  "Assessment",
  "Outcomes",
  "Conduct",
  "Reports",
  "Collectives",
  "Admissions",
  "Administration",
];

const groups = (page: Page) => page.locator("#included details");

/** Which groups are open, as a string of 1s and 0s. */
const opened = (page: Page) =>
  groups(page).evaluateAll((els) =>
    els.map((d) => ((d as HTMLDetailsElement).open ? 1 : 0)).join(""),
  );

/** Which groups show their list, as a string of 1s and 0s: what the visitor sees, whatever `open` says. Measured as
 *  each group's height beyond its summary, since a closed group's list can keep its own box in some browsers. */
const showing = (page: Page) =>
  groups(page).evaluateAll((els) =>
    els
      .map((d) =>
        d.getBoundingClientRect().height -
          d.querySelector("summary")!.getBoundingClientRect().height >
        8
          ? 1
          : 0,
      )
      .join(""),
  );

const ready = (page: Page) =>
  expect(page.locator(".ld-included")).toHaveAttribute("data-ready", "true");

const ALL = "1".repeat(11);
const NONE = "0".repeat(11);

test("11 groups and 34 pages, each summary naming its group and count", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await expect(page.locator("#included h2")).toHaveText(
    "Every page, for every role",
  );
  await expect(groups(page)).toHaveCount(11);
  await expect(page.locator("#included li")).toHaveCount(34);
  const summaries = await page
    .locator("#included summary")
    .evaluateAll((els) => els.map((s) => s.textContent?.trim() ?? ""));
  expect(summaries.map((s) => s.replace(/\s*,?\s*\d+\s*pages?$/, ""))).toEqual(
    GROUPS,
  );
  // Each group's name is also a heading, for screen readers that move by heading.
  await expect(page.locator("#included h3")).toHaveText(GROUPS);
});

test.describe("at 1280px", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("every group is open, in three columns, none split across two", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    expect(await opened(page)).toBe(ALL);
    expect(await showing(page)).toBe(ALL);
    const boxes = await page
      .locator("#included .ld-inc-card")
      .evaluateAll((els) =>
        els.map((c) => {
          const r = c.getBoundingClientRect();
          return { left: Math.round(r.left), rects: c.getClientRects().length };
        }),
      );
    expect(new Set(boxes.map((b) => b.left)).size).toBe(3);
    expect(boxes.every((b) => b.rects === 1)).toBe(true);
  });

  test("closing a group moves no group in another column", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const boxes = () =>
      page.locator("#included .ld-inc-card").evaluateAll((els) =>
        els.map((c) => {
          const r = c.getBoundingClientRect();
          return `${Math.round(r.left)},${Math.round(r.top + window.scrollY)}`;
        }),
      );
    const before = await boxes();
    // The first column's last group: closing it may only shorten that column, so nothing else may move.
    await page
      .locator("#included .ld-inc-col")
      .first()
      .locator("summary")
      .last()
      .click();
    expect(await opened(page)).toBe("11101111111");
    expect(await boxes()).toEqual(before);
  });

  test("the summaries and the Import Data link are the section's only tab stops", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    const stops = await page
      .locator("#included")
      .evaluate((el) =>
        [...el.querySelectorAll("a, button, summary, input, [tabindex]")].map(
          (f) => f.textContent?.trim().split(/\s/)[0],
        ),
      );
    expect(stops).toEqual([...GROUPS, "Import"]);
  });
});

test.describe("at 375px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("every group starts closed, and a tap opens only its own", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    expect(await opened(page)).toBe(NONE);
    expect(await showing(page)).toBe(NONE);
    await page.locator("#included summary").nth(1).click();
    expect(await opened(page)).toBe("01000000000");
    expect(await showing(page)).toBe("01000000000");
    await page.locator("#included summary").nth(1).click();
    expect(await opened(page)).toBe(NONE);
  });

  test("Enter and Space open and close a group from the keyboard", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    const summary = page.locator("#included summary").nth(4);
    await summary.focus();
    await page.keyboard.press("Enter");
    expect(await opened(page)).toBe("00001000000");
    await page.keyboard.press("Space");
    expect(await opened(page)).toBe(NONE);
  });

  test("before the page's script runs, CSS alone shows every group closed (no flash)", async ({
    page,
  }) => {
    // landing-boot.js still runs (it sets html.js), but the app bundle never loads, so this is the first paint.
    await page.route("**/assets/*.js", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/\bjs\b/);
    expect(
      await page.locator(".ld-included").getAttribute("data-ready"),
    ).toBeNull();
    // The prerendered groups are open; only what is shown changes until the script takes over.
    expect(await opened(page)).toBe(ALL);
    expect(await showing(page)).toBe(NONE);
  });

  test("the Import Data link leads to the import section", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await page.locator("#included summary").last().click();
    await page.getByRole("link", { name: "Import Data" }).click();
    await expect(page).toHaveURL(/#import$/);
  });
});

test("crossing 64rem opens and closes the groups, except one the visitor chose", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await ready(page);
  expect(await opened(page)).toBe(NONE);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(() => opened(page)).toBe(ALL);
  // The visitor closes Timetable on a wide screen; narrowing closes the rest, and widening keeps Timetable closed.
  await page.locator("#included summary").nth(2).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => opened(page)).toBe(NONE);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(() => opened(page)).toBe("11011111111");
});

test("a group opened without a click, as find-in-page opens one, also keeps its state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await ready(page);
  // Chromium's find-in-page sets `open` on a closed <details> holding a match; no click happens.
  await groups(page)
    .nth(4)
    .evaluate((d) => ((d as HTMLDetailsElement).open = true));
  await expect.poll(() => opened(page)).toBe("00001000000");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(() => opened(page)).toBe(ALL);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => opened(page)).toBe("00001000000");
});

test("at 320px nothing scrolls sideways with every group open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await ready(page);
  await groups(page).evaluateAll((els) =>
    els.forEach((d) => ((d as HTMLDetailsElement).open = true)),
  );
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });

  test("every group is open, even on a phone", async ({ page }) => {
    await page.goto("/");
    expect(await opened(page)).toBe(ALL);
    expect(await showing(page)).toBe(ALL);
    await expect(page.locator("#included li")).toHaveCount(34);
  });
});
