import { describe, expect, it } from "vitest";
import { ALL, validChoice } from "../listFilters";
import {
  LETTERS,
  activeFilterCount,
  applyPeopleFilters,
  filterByGender,
  filterByLetter,
  filterBySearch,
  filterBySignIn,
  genderOf,
  initialOf,
  letterChip,
  lettersWithMatches,
  moveLetterFocus,
  signInOf,
  type PeopleRow,
} from "../peopleFilters";

// The people lists' filters (PEOPLE_LIST_FILTERS_SPEC.md, section 5): pure, on rows already loaded.

const row = (name: string, extra: Partial<PeopleRow> = {}): PeopleRow => ({
  name,
  ...extra,
});

const people: PeopleRow[] = [
  row("Carla Brown", {
    firstName: "Carla",
    gender: "Female",
    mustChangePassword: false,
  }),
  row("Chris Adams", {
    firstName: "Chris",
    gender: "Male",
    mustChangePassword: true,
  }),
  row("Ben Clarke", {
    firstName: "Ben",
    gender: "Male",
    mustChangePassword: false,
  }),
  row("Ava Davis", { firstName: "Ava", gender: null }),
  row("Émile Roy", { gender: "Female", mustChangePassword: true }),
];

const none = { search: "", gender: ALL, signIn: ALL, letter: ALL };

describe("genderOf", () => {
  it("keeps Male and Female and counts anything else as not recorded", () => {
    expect(genderOf({ gender: "Male" })).toBe("Male");
    expect(genderOf({ gender: "Female" })).toBe("Female");
    expect(genderOf({ gender: null })).toBe("none");
    expect(genderOf({})).toBe("none");
    expect(genderOf({ gender: "male" })).toBe("none");
  });
});

describe("signInOf", () => {
  it("reads the raw flag: false is signed in, true is not yet, missing is unknown", () => {
    expect(signInOf({ mustChangePassword: false })).toBe("signed_in");
    expect(signInOf({ mustChangePassword: true })).toBe("not_signed_in");
    expect(signInOf({})).toBe("unknown");
  });

  it("follows the badge state when the row carries one (sent and not sent are both not signed in)", () => {
    expect(signInOf({ loginState: "signed_in" })).toBe("signed_in");
    expect(signInOf({ loginState: "sent" })).toBe("not_signed_in");
    expect(signInOf({ loginState: "not_sent" })).toBe("not_signed_in");
  });
});

describe("initialOf", () => {
  it("uses the first name, or the first word of the name when there is none", () => {
    expect(initialOf(row("Ben Clarke", { firstName: "Ben" }))).toBe("B");
    expect(initialOf(row("Ben Clarke", { firstName: "" }))).toBe("B");
    expect(initialOf(row("ben clarke"))).toBe("B");
    expect(initialOf(row("  Zoe   Hall "))).toBe("Z");
  });

  it("skips a title typed into the name", () => {
    expect(initialOf(row("Mr. Brown"))).toBe("B");
    expect(initialOf(row("Dr Kim Lee"))).toBe("K");
    expect(initialOf(row("Mrs. Ann Ford", { firstName: "Ann" }))).toBe("A");
  });

  it("folds accents to the base letter", () => {
    expect(initialOf(row("Émile Roy"))).toBe("E");
    expect(initialOf(row("Ñora"))).toBe("N");
  });

  it("puts digits, symbols, other scripts and empty names under #", () => {
    expect(initialOf(row("3rd Student"))).toBe("#");
    expect(initialOf(row("-"))).toBe("#");
    expect(initialOf(row("—"))).toBe("#");
    expect(initialOf(row("李 小龙"))).toBe("#");
    expect(initialOf(row(""))).toBe("#");
  });
});

describe("single filters", () => {
  it("All leaves every row", () => {
    expect(filterByGender(people, ALL)).toBe(people);
    expect(filterBySignIn(people, ALL)).toBe(people);
    expect(filterByLetter(people, ALL)).toBe(people);
    expect(filterBySearch(people, "  ")).toBe(people);
  });

  it("each narrows to its own choice", () => {
    expect(filterByGender(people, "none").map((p) => p.name)).toEqual([
      "Ava Davis",
    ]);
    expect(filterBySignIn(people, "unknown").map((p) => p.name)).toEqual([
      "Ava Davis",
    ]);
    expect(filterByLetter(people, "C").map((p) => p.name)).toEqual([
      "Carla Brown",
      "Chris Adams",
    ]);
    expect(filterBySearch(people, "DAV").map((p) => p.name)).toEqual([
      "Ava Davis",
    ]);
  });
});

describe("applyPeopleFilters", () => {
  it("stacks every filter (AND) and sorts plain A-Z by the displayed name", () => {
    const { filtered } = applyPeopleFilters(people, {
      search: "",
      gender: "Male",
      signIn: "signed_in",
      letter: "B",
    });
    expect(filtered.map((p) => p.name)).toEqual(["Ben Clarke"]);
    expect(
      applyPeopleFilters(people, {
        ...none,
        gender: "Male",
        letter: "C",
      }).filtered.map((p) => p.name),
    ).toEqual(["Chris Adams"]);
    expect(
      applyPeopleFilters(people, {
        ...none,
        signIn: "not_signed_in",
        search: "r",
      }).filtered.map((p) => p.name),
    ).toEqual(["Chris Adams", "Émile Roy"]);
  });

  it("with nothing chosen returns everyone, in A-Z order, without changing the input", () => {
    const before = people.map((p) => p.name);
    expect(
      applyPeopleFilters(people, none).filtered.map((p) => p.name),
    ).toEqual([
      "Ava Davis",
      "Ben Clarke",
      "Carla Brown",
      "Chris Adams",
      "Émile Roy",
    ]);
    expect(people.map((p) => p.name)).toEqual(before);
  });

  it("works out the enabled letters from every filter but the letter itself", () => {
    const { beforeLetter, filtered } = applyPeopleFilters(people, {
      ...none,
      gender: "Male",
      letter: "B",
    });
    expect(filtered.map((p) => p.name)).toEqual(["Ben Clarke"]);
    expect([...lettersWithMatches(beforeLetter)].sort()).toEqual(["B", "C"]);
  });

  it("a letter that loses its matches leaves an empty list rather than dropping the choice", () => {
    const { beforeLetter, filtered } = applyPeopleFilters(people, {
      ...none,
      gender: "Female",
      letter: "B",
    });
    expect(filtered).toEqual([]);
    expect(lettersWithMatches(beforeLetter).has("B")).toBe(false);
  });
});

describe("activeFilterCount", () => {
  it("counts each filter that differs from All, and the search when it has text", () => {
    expect(activeFilterCount(none)).toBe(0);
    expect(
      activeFilterCount({
        ...none,
        search: " x ",
        gender: "Male",
        extra: "class1",
        letter: "#",
      }),
    ).toBe(4);
    expect(activeFilterCount({ ...none, search: "   " })).toBe(0);
  });
});

describe("the letter chips", () => {
  it("run A to Z then #", () => {
    expect(LETTERS).toHaveLength(27);
    expect(LETTERS[0]).toBe("A");
    expect(LETTERS[25]).toBe("Z");
    expect(LETTERS[26]).toBe("#");
  });

  it("move focus with Left, Right, Home and End, stopping at the ends", () => {
    expect(moveLetterFocus(3, "ArrowRight", 28)).toBe(4);
    expect(moveLetterFocus(3, "ArrowLeft", 28)).toBe(2);
    expect(moveLetterFocus(0, "ArrowLeft", 28)).toBe(0);
    expect(moveLetterFocus(27, "ArrowRight", 28)).toBe(27);
    expect(moveLetterFocus(9, "Home", 28)).toBe(0);
    expect(moveLetterFocus(9, "End", 28)).toBe(27);
    expect(moveLetterFocus(9, "Enter", 28)).toBeNull();
  });

  it("a remembered extra choice that no longer exists falls back to All (validChoice)", () => {
    expect(validChoice("gone", ["c1", "c2"])).toBe(ALL);
    expect(validChoice("c2", ["c1", "c2"])).toBe("c2");
  });

  it("a chip reads and behaves by its state: pressed toggles back to All, a letter with nobody does nothing", () => {
    const enabled = new Set(["A", "C"]);
    expect(letterChip("C", "C", enabled)).toEqual({
      look: "pressed",
      inert: false,
      label: "C",
      text: "C",
      next: ALL,
    });
    expect(letterChip("A", "C", enabled)).toEqual({
      look: "normal",
      inert: false,
      label: "A",
      text: "A",
      next: "A",
    });
    expect(letterChip("B", "C", enabled)).toEqual({
      look: "dimmed",
      inert: true,
      label: "B, no matches",
      text: "B",
      next: null,
    });
    expect(letterChip("#", ALL, enabled).label).toBe(
      "Other characters, no matches",
    );
    expect(letterChip(ALL, ALL, enabled)).toEqual({
      look: "pressed",
      inert: false,
      label: "All",
      text: "All",
      next: ALL,
    });
    // A pressed letter that lost its matches stays pressed and can still be pressed off.
    expect(letterChip("B", "B", enabled)).toMatchObject({
      look: "pressed",
      inert: false,
      next: ALL,
    });
  });
});
