import { expect, test, type Page } from "@playwright/test";

// The workflow cards (LANDING_REDESIGN_SPEC.md, 7.5, LR17, LR18, LR40): five disclosures, one open at a time, opened
// only by the visitor; a row from 64rem, a stack below. Runs against a production build with the landing page on
// (playwright.landing.config.ts). No Firebase, no sign-in.

const LABELS = ["Plan", "Assignments", "Exams", "Gradebook", "Report cards"];

const buttons = (page: Page) => page.locator("#workflows .ld-flow-button");

/** Which cards say they are open (aria-expanded), as a string of 1s and 0s. */
const expanded = (page: Page) =>
  buttons(page).evaluateAll((els) =>
    els
      .map((b) => (b.getAttribute("aria-expanded") === "true" ? 1 : 0))
      .join(""),
  );

/** Which panels are showing, as a string of 1s and 0s. A hidden="until-found" panel is still in the layout, with no
 *  height, so this measures rather than asking checkVisibility(). */
const showing = (page: Page) =>
  page
    .locator("#workflows .ld-flow-panel")
    .evaluateAll((els) =>
      els.map((p) => (p.getBoundingClientRect().height > 1 ? 1 : 0)).join(""),
    );

const ready = (page: Page) =>
  expect(page.locator(".ld-flow")).toHaveAttribute("data-ready", "true");

const toCards = (page: Page) =>
  page
    .locator(".ld-flow")
    .evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );

/** How many of a panel's animated mock parts are fully shown. */
const shownParts = (page: Page, card: number) =>
  page
    .locator("#workflows .ld-flow-panel")
    .nth(card)
    .evaluate((panel) => {
      const parts = [...panel.querySelectorAll(".ld-wf-x, .ld-wf-slide")];
      return {
        all: parts.length,
        shown: parts.filter((p) => getComputedStyle(p).opacity === "1").length,
      };
    });

test.use({ viewport: { width: 1280, height: 900 } });

test("the first card is open, and each card opens only itself, by click", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await expect(buttons(page)).toHaveText(LABELS.map((l, i) => `${i + 1}${l}`));
  expect(await expanded(page)).toBe("10000");
  expect(await showing(page)).toBe("10000");
  await toCards(page);
  await buttons(page).nth(2).click();
  expect(await expanded(page)).toBe("00100");
  expect(await showing(page)).toBe("00100");
  // Pressing the open card again keeps it open: one card is always open.
  await buttons(page).nth(2).click();
  expect(await expanded(page)).toBe("00100");
  await expect(
    page.locator("#workflows .ld-flow-panel").nth(2),
  ).toHaveAccessibleName("3 Exams");
});

test("before the page's script runs, CSS alone shows only the first card (no flash)", async ({
  page,
}) => {
  // landing-boot.js still runs (it sets html.js), but the app bundle never loads, so this is the first paint.
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bjs\b/);
  expect(await page.locator(".ld-flow").getAttribute("data-ready")).toBeNull();
  expect(await showing(page)).toBe("10000");
  // Every button still says expanded until the script takes over; only what is shown changes.
  expect(await expanded(page)).toBe("11111");
});

test("arrows, Home and End move focus without opening; Enter and Space open", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await buttons(page).first().focus();
  const focused = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".ld-flow-button")].indexOf(
        document.activeElement as Element,
      ),
    );
  for (const [key, to] of [
    ["ArrowRight", 1],
    ["ArrowDown", 2],
    ["End", 4],
    ["ArrowRight", 0],
    ["ArrowLeft", 4],
    ["ArrowUp", 3],
    ["Home", 0],
  ] as const) {
    await page.keyboard.press(key);
    expect(await focused(), key).toBe(to);
    // Moving focus opens nothing: the first card stays the open one after every key.
    expect(await expanded(page), key).toBe("10000");
  }
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  expect(await expanded(page)).toBe("01000");
  await page.keyboard.press("End");
  await page.keyboard.press(" ");
  expect(await expanded(page)).toBe("00001");
});

test("hovering a card opens nothing, and nothing changes on its own", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await toCards(page);
  await buttons(page).nth(3).hover();
  await page.waitForTimeout(1500);
  expect(await expanded(page)).toBe("10000");
});

test("in the row, closed cards keep 7.5rem and show an inert peek of their mock", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  await toCards(page);
  await buttons(page).nth(1).click();
  await page.waitForTimeout(600); // the 0.42s grow
  const cards = await page.locator(".ld-flow-card").evaluateAll((els) =>
    els.map((c) => {
      const r = c.getBoundingClientRect();
      const peek = c.querySelector(".ld-flow-peek") as HTMLElement;
      return {
        width: r.width,
        top: Math.round(r.top),
        peek: peek.checkVisibility(),
        inert: peek.inert && peek.getAttribute("aria-hidden") === "true",
      };
    }),
  );
  expect(new Set(cards.map((c) => c.top)).size).toBe(1); // one row
  for (const [i, c] of cards.entries()) {
    expect(c.inert, `card ${i + 1}`).toBe(true);
    expect(c.peek, `card ${i + 1}`).toBe(i !== 1);
    if (i !== 1) expect(c.width, `card ${i + 1}`).toBeGreaterThanOrEqual(120);
  }
  expect(cards[1].width).toBeGreaterThan(cards[0].width * 2);
});

for (const width of [375, 768]) {
  test(`at ${width}px the cards stack, with no peeks`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await ready(page);
    const cards = await page.locator(".ld-flow-card").evaluateAll((els) =>
      els.map((c) => ({
        left: Math.round(c.getBoundingClientRect().left),
        // Peeks are drawn only near the section, and never show in the stack.
        peek: !!(
          c.querySelector(".ld-flow-peek") as HTMLElement | null
        )?.checkVisibility(),
      })),
    );
    expect(new Set(cards.map((c) => c.left)).size).toBe(1);
    expect(cards.every((c) => !c.peek)).toBe(true);
  });
}

test("at 320px nothing scrolls sideways, whichever card is open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await ready(page);
  for (const i of [0, 1, 2, 3, 4]) {
    await buttons(page).nth(i).click();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
      LABELS[i],
    ).toBe(true);
  }
});

test("each mock is one picture with a description, and only the five buttons take focus", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  const pictures = page.locator("#workflows .ld-flow-panel [role=img]");
  await expect(pictures).toHaveCount(5);
  for (const label of await pictures.evaluateAll((els) =>
    els.map((e) => e.getAttribute("aria-label") ?? ""),
  ))
    expect(label.length).toBeGreaterThan(40);
  expect(
    await page
      .locator("#workflows")
      .evaluate((el) =>
        [...el.querySelectorAll("a, button, input, [tabindex]")].map(
          (f) => f.textContent,
        ),
      ),
  ).toEqual(LABELS.map((l, i) => `${i + 1}${l}`));
});

test("the first card's mock waits empty until on screen, then plays; an opened card plays its own", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);
  expect((await shownParts(page, 0)).shown).toBe(0);
  await toCards(page);
  await expect(page.locator(".ld-flow-panel").first()).toHaveAttribute(
    "data-play",
    "true",
  );
  // Under 2s (7.5).
  await page.waitForTimeout(2000);
  const first = await shownParts(page, 0);
  expect(first.shown).toBe(first.all);
  await buttons(page).nth(2).click();
  await expect(page.locator(".ld-flow-panel").nth(2)).toHaveAttribute(
    "data-play",
    "true",
  );
  expect((await shownParts(page, 2)).shown).toBeLessThan(
    (await shownParts(page, 2)).all,
  );
  await page.waitForTimeout(2000);
  const third = await shownParts(page, 2);
  expect(third.shown).toBe(third.all);
});

test("with reduced motion every mock is still, in its final state", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await ready(page);
  await toCards(page);
  await buttons(page).nth(3).click();
  await expect(page.locator(".ld-flow-panel[data-play]")).toHaveCount(0);
  const parts = await shownParts(page, 3);
  expect(parts.shown).toBe(parts.all);
  expect(
    await page.locator("#workflows").evaluate(
      (el) =>
        document.getAnimations().filter(
          // As motion.spec.ts: the backstop leaves 0.01ms ones, which Playwright's WebKit can stall.
          (a) =>
            a.playState === "running" &&
            (a.effect?.getTiming().duration ?? 0) > 1 &&
            el.contains((a.effect as KeyframeEffect).target as Node),
        ).length,
    ),
  ).toBe(0);
});

test("a closed card opens when the browser reveals it, as find-in-page does (hidden=until-found)", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "hidden=until-found is Chromium-only among the engines here",
  );
  await page.goto("/");
  await ready(page);
  const panel = page.locator(".ld-flow-panel").nth(3);
  await expect(panel).toHaveAttribute("hidden", "until-found");
  // Going to an element inside a closed panel runs the same reveal as find-in-page, which tests cannot drive: the
  // browser removes `hidden` and fires `beforematch`, and the card opens.
  await page.evaluate(() => {
    location.hash = "#flow-gradebook-panel";
  });
  await expect.poll(() => expanded(page)).toBe("00010");
  await expect(panel).not.toHaveAttribute("hidden");
  await expect(page.locator(".ld-flow-panel").first()).toHaveAttribute(
    "hidden",
    "until-found",
  );
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("every card is open and stacked, each mock in its final state", async ({
    page,
  }) => {
    await page.goto("/");
    expect(await expanded(page)).toBe("11111");
    expect(await showing(page)).toBe("11111");
    const lefts = await page
      .locator(".ld-flow-card")
      .evaluateAll((els) =>
        els.map((c) => Math.round(c.getBoundingClientRect().left)),
      );
    expect(new Set(lefts).size).toBe(1);
    for (const i of [0, 1, 2, 3, 4]) {
      const parts = await shownParts(page, i);
      expect(parts.shown, LABELS[i]).toBe(parts.all);
    }
  });
});
