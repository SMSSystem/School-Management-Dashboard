import { expect, test, type Page } from "@playwright/test";

// The live register (LANDING_REDESIGN_SPEC.md, 7.3, LR39): a copy of the app's register being marked, played once
// when it comes on screen, with Replay afterwards. Runs against a production build with the landing page on
// (playwright.landing.config.ts). No Firebase, no sign-in.

const DESCRIPTION =
  "A class register being marked: the morning session filled with Present, then one student marked absent, one late and one sick, then saved.";
const FINAL = "PPAPLPPS"; // Amara to Nadia: Dwayne absent, Felix late, Nadia sick
const SAVED = "AM register for 3 Feb 2027 saved.";

/**
 * What the visible copy of the mock shows: each row's top mark (the last one drawn with any opacity), "-" for a row
 * with no mark showing, and whether the save line is showing.
 */
function shown(page: Page) {
  return page.evaluate(() => {
    const copy = [
      ...document.querySelectorAll<HTMLElement>(
        ".ld-register :is(.ld-reg-phone, .ld-reg-laptop)",
      ),
    ].find((el) => getComputedStyle(el).display !== "none");
    if (!copy) return { marks: "", saved: false };
    const visible = (el: Element) =>
      parseFloat(getComputedStyle(el).opacity) > 0.5;
    const marks = [...copy.querySelectorAll(".ld-reg-row")]
      .map((row) => {
        const on = [...row.querySelectorAll(".ld-reg-p, .ld-reg-x")].filter(
          visible,
        );
        return on.length ? (on.at(-1)?.textContent ?? "?") : "-";
      })
      .join("");
    const saved = copy.querySelector(".ld-reg-saved");
    return { marks, saved: !!saved && visible(saved) };
  });
}

const state = (page: Page) =>
  page.locator(".ld-register").getAttribute("data-state");

const toRegister = (page: Page) =>
  page
    .locator(".ld-register")
    .evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );

const replay = (page: Page) =>
  page.getByRole("button", { name: "Replay the register animation" });

test.use({ viewport: { width: 1280, height: 900 } });

test("with JavaScript, the register is empty until it comes on screen", async ({
  page,
}) => {
  await page.goto("/");
  expect(await state(page)).toBeNull();
  expect(await shown(page)).toEqual({ marks: "--------", saved: false });
});

test("it plays once on screen and ends marked and saved, with Replay (7.3)", async ({
  page,
}) => {
  await page.goto("/");
  await toRegister(page);
  await expect.poll(() => state(page)).toBe("playing");
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(await shown(page)).toEqual({ marks: FINAL, saved: true });
  await expect(page.locator(".ld-reg-laptop .ld-reg-saved")).toHaveText(SAVED);
  await expect(page.locator(".ld-reg-laptop .ld-reg-picker")).toContainText(
    "P — Present",
  );
  await expect(replay(page)).toBeVisible();
  // Away and back: it does not play again on its own.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await toRegister(page);
  await page.waitForTimeout(500);
  expect(await state(page)).toBe("done");
});

test("Replay plays it again from empty, and focus stays on the button", async ({
  page,
}) => {
  await page.goto("/");
  await toRegister(page);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  // Tag the drawn mock. Replay must replace it (its `key`), which is what restarts every animation from empty. Checking
  // for empty marks instead raced the animation: in WebKit under parallel runs, more than 2 s can pass between the
  // click and the check, and the first marks are back by then.
  await page
    .locator(".ld-register .ld-mock")
    .evaluateAll((els) => els.forEach((el) => el.setAttribute("data-old", "")));
  await replay(page).click();
  expect(await state(page)).toBe("playing");
  await expect(replay(page)).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".ld-register [data-old]")).toHaveCount(0);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(await shown(page)).toEqual({ marks: FINAL, saved: true });
  await expect(replay(page)).toBeFocused();
  await expect(replay(page)).not.toHaveAttribute("aria-disabled");
});

test("it is one picture with a description, and only Replay can take focus", async ({
  page,
}) => {
  await page.goto("/");
  const picture = page.locator(".ld-register [role=img]");
  await expect(picture).toHaveAttribute("aria-label", DESCRIPTION);
  expect(
    await page
      .locator(".ld-register")
      .evaluate(
        (el) =>
          el.querySelectorAll("a, button, input, select, textarea, [tabindex]")
            .length,
      ),
  ).toBe(0);
  await toRegister(page);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  expect(
    await page
      .locator(".ld-register")
      .evaluate((el) =>
        [...el.querySelectorAll("a, button, [tabindex]")].map(
          (f) => f.getAttribute("aria-label") ?? f.textContent,
        ),
      ),
  ).toEqual(["Replay the register animation"]);
});

test("with reduced motion it is simply marked and saved, with no Replay", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await shown(page)).toEqual({ marks: FINAL, saved: true });
  await toRegister(page);
  await expect.poll(() => state(page)).toBe("done");
  await page.waitForTimeout(300);
  await expect(replay(page)).toHaveCount(0);
  expect(await shown(page)).toEqual({ marks: FINAL, saved: true });
});

test("Replay's room is held, so nothing below moves when it appears (CLS)", async ({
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
  await toRegister(page);
  await expect.poll(() => state(page), { timeout: 10_000 }).toBe("done");
  await expect(replay(page)).toBeVisible();
  expect(await stepsTop()).toBeCloseTo(before, 0);
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the register is marked and saved, with no Replay", async ({ page }) => {
    await page.goto("/");
    await toRegister(page);
    expect(await shown(page)).toEqual({ marks: FINAL, saved: true });
    await expect(page.locator(".ld-register button")).toHaveCount(0);
  });
});

for (const [width, frame] of [
  [375, "phone"],
  [767, "phone"],
  [768, "laptop"],
  [1280, "laptop"],
] as const) {
  test(`at ${width}px it sits in the ${frame} frame, with no sideways scroll`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator(`.ld-reg-${frame}`)).toBeVisible();
    await expect(
      page.locator(`.ld-reg-${frame === "phone" ? "laptop" : "phone"}`),
    ).toBeHidden();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });
}
