import { useMemo, useState } from "react";
import { ALL, validChoice } from "@/lib/listFilters";
import {
  getPersistedFilter,
  setPersistedFilter,
} from "@/lib/filterPersistence";
import {
  GENDER_OPTIONS,
  LETTERS,
  SIGN_IN_OPTIONS,
  activeFilterCount,
  applyPeopleFilters,
  lettersWithMatches,
  type PeoplePage,
  type PeopleRow,
} from "@/lib/peopleFilters";
import { PAGE_SIZE } from "@/lib/utils";

// The one filter pipeline behind the Students, Teachers, Parents and Spectators lists
// (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, section 5). It holds the search, the page's own
// dropdown (Class or Subject), gender, sign-in, the first letter and the page number, and returns the rows
// to show. Everything runs on rows already loaded: no reads.
//
// Choices are remembered for the browser session (lib/filterPersistence.ts, cleared at sign-out) under
// sms_filter_<page>_<key>, where key is the extra dropdown's own key ("class", "subject"), "gender",
// "signin" or "letter". The search is not remembered. A remembered value that is no longer valid, or a
// filter the viewer is not shown (a non-admin's old sign-in choice), counts as "All".

export type PeopleExtraFilter<T> = {
  /** The storage key: "class" on Students, "subject" on Teachers. */
  key: string;
  /** The ids that exist; null while they are still loading, so a remembered choice is kept, not dropped. */
  validIds: string[] | null;
  apply: (rows: T[], choice: string) => T[];
};

export type PeopleFilterShow = {
  gender: boolean;
  signIn: boolean;
  letters: boolean;
};

const GENDER_IDS = GENDER_OPTIONS.map((o) => o.value);
const SIGN_IN_IDS = SIGN_IN_OPTIONS.map((o) => o.value);

/** A remembered fixed choice (gender, sign-in, letter) that is not one of the choices counts as "All". */
const oneOf = (value: string, ids: readonly string[]) =>
  ids.includes(value) ? value : ALL;

export function usePeopleListFilters<T extends PeopleRow>({
  page: list,
  rows,
  extra,
  show,
}: {
  page: PeoplePage;
  rows: T[];
  extra?: PeopleExtraFilter<T>;
  show: PeopleFilterShow;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearchText] = useState("");
  const [extraChoice, setExtraChoice] = useState(() =>
    extra ? getPersistedFilter(list, extra.key) : ALL,
  );
  const [genderChoice, setGenderChoice] = useState(() =>
    getPersistedFilter(list, "gender"),
  );
  const [signInChoice, setSignInChoice] = useState(() =>
    getPersistedFilter(list, "signin"),
  );
  const [letterChoice, setLetterChoice] = useState(() =>
    getPersistedFilter(list, "letter"),
  );

  const extraValue = !extra
    ? ALL
    : extra.validIds === null
      ? extraChoice
      : validChoice(extraChoice, extra.validIds);
  const gender = show.gender ? oneOf(genderChoice, GENDER_IDS) : ALL;
  const signIn = show.signIn ? oneOf(signInChoice, SIGN_IN_IDS) : ALL;
  const letter = show.letters ? oneOf(letterChoice, LETTERS) : ALL;

  const { beforeLetter, filtered } = useMemo(() => {
    const narrowed = extra ? extra.apply(rows, extraValue) : rows;
    return applyPeopleFilters(narrowed, { search, gender, signIn, letter });
  }, [rows, extra, extraValue, search, gender, signIn, letter]);

  const enabledLetters = useMemo(
    () => lettersWithMatches(beforeLetter),
    [beforeLetter],
  );

  const setSearch = (value: string) => {
    setSearchText(value);
    setPage(1);
  };
  const setExtra = (v: string) => {
    setExtraChoice(v);
    if (extra) setPersistedFilter(list, extra.key, v);
    setPage(1);
  };
  const setGender = (v: string) => {
    setGenderChoice(v);
    setPersistedFilter(list, "gender", v);
    setPage(1);
  };
  const setSignIn = (v: string) => {
    setSignInChoice(v);
    setPersistedFilter(list, "signin", v);
    setPage(1);
  };
  const setLetter = (v: string) => {
    setLetterChoice(v);
    setPersistedFilter(list, "letter", v);
    setPage(1);
  };
  const clearAll = () => {
    setSearchText("");
    if (extra) setExtra(ALL);
    setGender(ALL);
    setSignIn(ALL);
    setLetter(ALL);
  };

  return {
    page,
    setPage,
    search,
    setSearch,
    extra: extraValue,
    setExtra,
    gender,
    setGender,
    signIn,
    setSignIn,
    letter,
    setLetter,
    clearAll,
    activeCount: activeFilterCount({
      search,
      extra: extraValue,
      gender,
      signIn,
      letter,
    }),
    enabledLetters,
    filteredData: filtered,
    paginatedData: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: rows.length,
  };
}

export type PeopleListFilters<T extends PeopleRow> = ReturnType<
  typeof usePeopleListFilters<T>
>;
