import { ALL } from "./listFilters";
import { byName } from "./sortByName";
import { firstNameOf } from "./commentKey";
import type { LoginLinkState } from "./loginLinkStatus";

// The Students, Teachers, Parents and Spectators lists' filters
// (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, section 5). They run on rows the page already
// loaded (the cached users list, or super_admin's spectators listener), so filtering costs no Firestore
// reads, listeners, indexes or rules. Every filter stacks with the others (AND).
//
// "Signed in" means the person has replaced their first password (users/{uid}.mustChangePassword is
// false). It is not "online now": an admin password reset sets it back, and an older account with no
// flag at all is "unknown". The same rule drives the list badges (lib/loginLinkStatus.ts).

export type PeoplePage = "students" | "teachers" | "parents" | "spectators";

/** The fields the filters read from a list row. */
export type PeopleRow = {
  name: string;
  firstName?: string;
  gender?: string | null;
  /** The raw flag (Spectators rows carry this)... */
  mustChangePassword?: boolean;
  /** ...or the badge state worked out from it (lib/loginLinkStatus.ts; Students, Teachers, Parents). */
  loginState?: LoginLinkState;
};

export type GenderChoice = "Male" | "Female" | "none";
export type SignInChoice = "signed_in" | "not_signed_in" | "unknown";

export const GENDER_OPTIONS: { value: GenderChoice; label: string }[] = [
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "none", label: "Not recorded" },
];

export const SIGN_IN_OPTIONS: { value: SignInChoice; label: string }[] = [
  { value: "signed_in", label: "Signed in" },
  { value: "not_signed_in", label: "Not signed in yet" },
  { value: "unknown", label: "Unknown" },
];

/** The letter chips, in order: A to Z, then "#" for every other first character. */
export const LETTERS: readonly string[] = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "#",
];
const OTHER_LETTER = "#";

/** Any value other than Male or Female (null, missing, a bad import) is "not recorded", never hidden. */
export function genderOf(row: Pick<PeopleRow, "gender">): GenderChoice {
  return row.gender === "Male" || row.gender === "Female" ? row.gender : "none";
}

/** A row with a badge state follows it ("sent" and "not_sent" are both not signed in yet); else the raw flag. */
export function signInOf(
  row: Pick<PeopleRow, "mustChangePassword" | "loginState">,
): SignInChoice {
  if (row.loginState)
    return row.loginState === "signed_in" ? "signed_in" : "not_signed_in";
  if (row.mustChangePassword === false) return "signed_in";
  if (row.mustChangePassword === true) return "not_signed_in";
  return "unknown";
}

// A title typed into the name ("Mr. Brown") is skipped when there is no separate first name.
const HONORIFIC = /^(mr|mrs|ms|miss|mx|dr|rev|prof|sir|madam)\.?$/i;

/** The first name shown for the letter filter: firstName, or the first word of name after any title. */
function firstNameFor(row: Pick<PeopleRow, "name" | "firstName">): string {
  const own = row.firstName?.trim();
  if (own) return own;
  const words = (row.name ?? "").trim().split(/\s+/);
  if (words.length > 1 && HONORIFIC.test(words[0])) return words[1];
  return firstNameOf(row.name);
}

/**
 * The letter chip a row falls under: the first letter of the first name with accents folded away
 * ("Émile" is E), or "#" for a digit, a symbol, a non-Latin script or an empty name.
 */
export function initialOf(row: Pick<PeopleRow, "name" | "firstName">): string {
  const first = firstNameFor(row)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .charAt(0)
    .toUpperCase();
  return /^[A-Z]$/.test(first) ? first : OTHER_LETTER;
}

export function filterByGender<T extends PeopleRow>(
  rows: T[],
  choice: string,
): T[] {
  return choice === ALL ? rows : rows.filter((r) => genderOf(r) === choice);
}

export function filterBySignIn<T extends PeopleRow>(
  rows: T[],
  choice: string,
): T[] {
  return choice === ALL ? rows : rows.filter((r) => signInOf(r) === choice);
}

/** Case-insensitive match on the displayed name, as the lists have always searched. */
export function filterBySearch<T extends PeopleRow>(
  rows: T[],
  search: string,
): T[] {
  const q = search.trim().toLowerCase();
  return q
    ? rows.filter((r) => (r.name ?? "").toLowerCase().includes(q))
    : rows;
}

export function filterByLetter<T extends PeopleRow>(
  rows: T[],
  letter: string,
): T[] {
  return letter === ALL ? rows : rows.filter((r) => initialOf(r) === letter);
}

export type PeopleChoices = {
  search: string;
  gender: string;
  signIn: string;
  letter: string;
};

/**
 * Applies gender, sign-in, search and letter, in that order (the page's own Class or Subject dropdown
 * runs first, in the hook). `beforeLetter` is every row that passes all filters but the letter, so the
 * chips can show which letters would find someone. `filtered` is in plain A-Z order of the displayed
 * name (people lists keep `byName`, not natural order: ISSUES_AND_GAPS #55).
 */
export function applyPeopleFilters<T extends PeopleRow>(
  rows: T[],
  choices: PeopleChoices,
): { beforeLetter: T[]; filtered: T[] } {
  const beforeLetter = filterBySearch(
    filterBySignIn(filterByGender(rows, choices.gender), choices.signIn),
    choices.search,
  );
  const filtered = [...filterByLetter(beforeLetter, choices.letter)].sort(
    byName((r) => r.name ?? ""),
  );
  return { beforeLetter, filtered };
}

/** The letters that would find at least one row. */
export function lettersWithMatches(rows: readonly PeopleRow[]): Set<string> {
  return new Set(rows.map(initialOf));
}

/** How many filters differ from "All" (the search counts as one when it has text). */
export function activeFilterCount(
  choices: PeopleChoices & { extra?: string },
): number {
  return (
    [
      choices.extra ?? ALL,
      choices.gender,
      choices.signIn,
      choices.letter,
    ].filter((v) => v !== ALL).length + (choices.search.trim() ? 1 : 0)
  );
}

/**
 * The letter toolbar's roving focus: Left and Right step (stopping at the ends), Home and End jump.
 * Returns null for any other key, so the caller leaves it alone.
 */
export function moveLetterFocus(
  index: number,
  key: string,
  length: number,
): number | null {
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowRight":
      return Math.min(length - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return null;
  }
}

export type LetterChip = {
  look: "pressed" | "dimmed" | "normal";
  /** Marked aria-disabled: nobody matches and it is not the pressed chip. Still focusable. */
  inert: boolean;
  /** The accessible name: "C", "Other characters", "C, no matches". */
  label: string;
  /** The text on the chip. */
  text: string;
  /** The choice a press makes (pressing the pressed letter goes back to All), or null for none. */
  next: string | null;
};

/** How one letter chip looks, reads and behaves, given the current choice and the letters that match. */
export function letterChip(
  value: string,
  active: string,
  enabled: ReadonlySet<string>,
): LetterChip {
  const pressed = value === active;
  const empty = value !== ALL && !enabled.has(value);
  const name =
    value === ALL ? "All" : value === OTHER_LETTER ? "Other characters" : value;
  const inert = empty && !pressed;
  let next: string | null = value;
  if (inert) next = null;
  else if (pressed && value !== ALL) next = ALL;
  return {
    look: pressed ? "pressed" : empty ? "dimmed" : "normal",
    inert,
    label: empty ? `${name}, no matches` : name,
    text: value === ALL ? "All" : value,
    next,
  };
}
