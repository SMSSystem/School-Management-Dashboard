import { useRef, type ReactNode } from "react";
import SearchBox from "@/components/SearchBox";
import FilterSelect from "@/components/FilterSelect";
import LetterFilter from "@/components/LetterFilter";
import ResultCount from "@/components/ResultCount";
import {
  GENDER_OPTIONS,
  SIGN_IN_OPTIONS,
  type PeopleRow,
} from "@/lib/peopleFilters";
import type {
  PeopleFilterShow,
  PeopleListFilters,
} from "@/hooks/usePeopleListFilters";

// The top of every people list (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md, 7.1), phone first:
//   1. the heading, visible at every width (it used to be hidden on phones, which left them with no heading,
//      for screen readers too);
//   2. the search box;
//   3. the page's own dropdown (Class or Subject), Gender and Signed in, then the page's "+" link;
//   4. the first-letter chips;
//   5. the count line and Clear all filters.
// The state and the filtering live in hooks/usePeopleListFilters.ts; this only draws them. Every filter
// stacks with the others, and the count line (a polite live region) announces each change.
export default function PeopleFilterBar<T extends PeopleRow>({
  list,
  heading,
  singular,
  plural,
  loading,
  show,
  extra,
  action,
  tour,
}: {
  list: PeopleListFilters<T>;
  heading: string;
  singular: string;
  plural: string;
  loading: boolean;
  show: PeopleFilterShow;
  /** The page's own dropdown: Class on Students, Subject on Teachers. */
  extra?: ReactNode;
  /** The page's "+" link, for the roles that may add people. */
  action?: ReactNode;
  /** The page's "Take a tour" button, once the list has a row to point at (lib/peopleTourSteps.ts). */
  tour?: ReactNode;
}) {
  const { filteredData, total, page } = list;
  const searchArea = useRef<HTMLDivElement>(null);
  const clearAll = () => {
    list.clearAll();
    searchArea.current?.querySelector("input")?.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">{heading}</h1>
        {tour}
      </div>
      {/* The tour-people-* ids are the page tours' targets (lib/peopleTourSteps.ts). */}
      <div
        ref={searchArea}
        id="tour-people-search-row"
        className="flex items-center gap-3"
      >
        <div
          id="tour-people-search"
          className="flex flex-1 min-w-0 md:max-w-xs"
        >
          <SearchBox
            label="Search by name"
            placeholder="Search by name…"
            value={list.search}
            onChange={list.setSearch}
            className="flex-1 min-w-0"
          />
        </div>
        {action}
      </div>
      {(extra || show.gender || show.signIn) && (
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:flex md:flex-wrap md:items-center md:gap-4">
          {extra && <div id="tour-people-extra">{extra}</div>}
          {show.gender && (
            <div id="tour-people-gender">
              <FilterSelect
                label="Gender"
                allLabel="All genders"
                options={GENDER_OPTIONS}
                value={list.gender}
                onChange={list.setGender}
              />
            </div>
          )}
          {show.signIn && (
            <div id="tour-people-signin">
              <FilterSelect
                label="Signed in"
                allLabel="Anyone"
                options={SIGN_IN_OPTIONS}
                value={list.signIn}
                onChange={list.setSignIn}
              />
            </div>
          )}
        </div>
      )}
      {show.letters && (
        <LetterFilter
          id="tour-people-letters"
          active={list.letter}
          enabled={list.enabledLetters}
          onChange={list.setLetter}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div id="tour-people-count" className="min-w-0 flex-1">
          <ResultCount
            matching={filteredData.length}
            total={total}
            page={page}
            singular={singular}
            plural={plural}
            loading={loading}
          />
        </div>
        {list.activeCount > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="min-h-11 rounded-md border border-gray-400 px-3 text-sm font-medium text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 dark:border-gray-500 dark:text-gray-100 dark:hover:bg-gray-700 dark:focus-visible:outline-sky-300"
          >
            Clear all filters ({list.activeCount} active)
          </button>
        )}
      </div>
    </div>
  );
}
