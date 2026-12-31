import { describe, expect, it } from "vitest";
import { moveRovingFocus } from "../rovingFocus";

// Roving focus for toolbars: the people lists' letter filter and the document viewer's toolbar.

describe("moveRovingFocus", () => {
  it("moves with Left, Right, Home and End, stopping at the ends", () => {
    expect(moveRovingFocus(3, "ArrowRight", 28)).toBe(4);
    expect(moveRovingFocus(3, "ArrowLeft", 28)).toBe(2);
    expect(moveRovingFocus(0, "ArrowLeft", 28)).toBe(0);
    expect(moveRovingFocus(27, "ArrowRight", 28)).toBe(27);
    expect(moveRovingFocus(9, "Home", 28)).toBe(0);
    expect(moveRovingFocus(9, "End", 28)).toBe(27);
  });

  it("leaves every other key to the caller", () => {
    expect(moveRovingFocus(9, "Enter", 28)).toBeNull();
    expect(moveRovingFocus(9, "ArrowDown", 28)).toBeNull();
  });
});
