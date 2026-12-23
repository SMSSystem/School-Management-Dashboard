import { describe, expect, it } from "vitest";
import {
  HELP_TIP_CLOSED,
  helpTipReducer,
  type HelpTipEvent,
  type HelpTipState,
} from "../helpTip";
import helpTipSource from "../../components/HelpTip.tsx?raw";
import choiceView from "../../scenes/(auth)/login/ChoiceView.tsx?raw";
import { flat } from "./sourceText";

// The help tip's open and close rules (WCAG 1.4.13) and its wiring on the login page's first screen.

const run = (events: HelpTipEvent[], from: HelpTipState = HELP_TIP_CLOSED) =>
  events.reduce(helpTipReducer, from);

describe("help tip rules", () => {
  it("opens on mouse hover and closes when the mouse leaves", () => {
    expect(run(["hoverStart"]).open).toBe(true);
    expect(run(["hoverStart", "hoverEnd"]).open).toBe(false);
  });

  it("opens on keyboard focus and closes on blur", () => {
    expect(run(["keyboardFocus"]).open).toBe(true);
    expect(run(["keyboardFocus", "blur"]).open).toBe(false);
  });

  it("stays open on blur while the mouse is over the tip", () => {
    expect(run(["hoverStart", "keyboardFocus", "blur"]).open).toBe(true);
  });

  it("toggles on tap", () => {
    expect(run(["tap"]).open).toBe(true);
    expect(run(["tap", "tap"]).open).toBe(false);
  });

  it("keeps a tip open when the mouse clicks it after hover opened it", () => {
    expect(run(["hoverStart", "tap"]).open).toBe(true);
    expect(run(["hoverStart", "tap", "hoverEnd"]).open).toBe(true);
    expect(run(["hoverStart", "tap", "tap"]).open).toBe(false);
  });

  it("keeps a tip open when Enter is pressed after Tab opened it, and closes it on blur", () => {
    expect(run(["keyboardFocus", "tap"]).open).toBe(true);
    expect(run(["keyboardFocus", "tap", "blur"]).open).toBe(false);
  });

  it("closes on a tap on the bubble", () => {
    expect(run(["tap", "bubbleTap"]).open).toBe(false);
    expect(run(["hoverStart", "bubbleTap", "hoverStart"]).open).toBe(false);
  });

  it("closes on Escape and does not reopen under the mouse", () => {
    const closed = run(["hoverStart", "escape"]);
    expect(closed.open).toBe(false);
    expect(run(["hoverStart"], closed).open).toBe(false);
    expect(run(["hoverEnd", "hoverStart"], closed).open).toBe(true);
  });

  it("stays closed under the mouse after a second click closes it", () => {
    expect(run(["hoverStart", "tap", "tap", "hoverStart"]).open).toBe(false);
  });

  it("Escape reopens nothing when already closed", () => {
    expect(run(["escape"])).toEqual(HELP_TIP_CLOSED);
  });

  it("closes on a press outside", () => {
    expect(run(["tap", "outside"]).open).toBe(false);
  });

  it("opens again on keyboard focus after Escape", () => {
    expect(run(["keyboardFocus", "escape", "blur", "keyboardFocus"]).open).toBe(
      true,
    );
  });
});

describe("help tip wiring", () => {
  const tip = flat(helpTipSource);

  it("is a real button that says whether it is open", () => {
    expect(tip).toContain(flat('type="button"'));
    expect(tip).toContain(flat("aria-expanded={state.open}"));
    expect(tip).toContain(flat("aria-controls={bubbleId}"));
    expect(tip).toContain(flat("hidden={!state.open}"));
    expect(tip).toContain("min-h-11 min-w-11");
  });

  it("opens on hover only for a mouse, and on focus only from the keyboard", () => {
    expect(tip).toContain(flat('if (e.pointerType !== "mouse") return;'));
    expect(tip).toContain(flat('e.currentTarget.matches(":focus-visible")'));
  });

  it("does not use the Popover API", () => {
    expect(helpTipSource).not.toMatch(/\bpopover=|showPopover|togglePopover/);
  });

  it("gives each choice on the first screen its own tip, named apart from the buttons", () => {
    const choice = flat(choiceView);
    expect(choice).toContain(flat('<HelpTip label="More about signing in">'));
    expect(choice).toContain(flat('<HelpTip label="More about registering">'));
    // The e2e login() helper clicks a button by a loose "Sign In" match: no tip may be named with those words.
    expect(choiceView).not.toMatch(/label="[^"]*sign in[^"]*"/i);
  });
});
