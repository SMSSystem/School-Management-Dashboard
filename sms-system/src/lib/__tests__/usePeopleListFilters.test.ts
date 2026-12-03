import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  usePeopleListFilters,
  type PeopleExtraFilter,
  type PeopleFilterShow,
  type PeopleListFilters,
} from "../../hooks/usePeopleListFilters";
import { ALL } from "../listFilters";
import { PAGE_SIZE } from "../utils";
import type { PeopleRow } from "../peopleFilters";

// The people lists' filter hook (PEOPLE_LIST_FILTERS_SPEC.md, sections 5 and 13), rendered once on the
// server: what it restores from the session, what it falls back to, and what it returns. Tests run without
// a DOM, so the setters' page reset is covered by source pins in listFilters.test.ts instead; clearAll is
// called during the first render here, which React allows for a component's own state.

type Row = PeopleRow & { id: string; classId: string };

function installFakeSessionStorage() {
  const store = new Map<string, string>();
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { sessionStorage: Storage }).sessionStorage =
    fake as unknown as Storage;
  return store;
}

const names = [
  "Ava Davis",
  "Ben Clarke",
  "Carla Brown",
  "Chris Adams",
  "Dan Ford",
  "Eve Grant",
];
const rows: Row[] = names.map((name, i) => ({
  id: String(i),
  name,
  gender: i % 2 ? "Male" : "Female",
  mustChangePassword: i % 3 === 0,
  classId: i < 3 ? "c1" : "c2",
}));
const many: Row[] = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => ({
  id: `m${i}`,
  name: `Pupil ${String(i).padStart(2, "0")}`,
  classId: "c1",
}));

const byClass: PeopleExtraFilter<Row>["apply"] = (list, choice) =>
  choice === ALL ? list : list.filter((r) => r.classId === choice);
const extra = (validIds: string[] | null): PeopleExtraFilter<Row> => ({
  key: "class",
  validIds,
  apply: byClass,
});
const everything: PeopleFilterShow = {
  gender: true,
  signIn: true,
  letters: true,
};

function run(
  opts: {
    rows?: Row[];
    extra?: PeopleExtraFilter<Row>;
    show?: PeopleFilterShow;
  } = {},
  during?: (list: PeopleListFilters<Row>) => void,
): PeopleListFilters<Row> {
  let result: PeopleListFilters<Row> | undefined;
  let done = false;
  function Probe() {
    const list = usePeopleListFilters<Row>({
      page: "students",
      rows: opts.rows ?? rows,
      extra: opts.extra,
      show: opts.show ?? everything,
    });
    if (during && !done) {
      done = true;
      during(list);
    }
    result = list;
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  return result!;
}

let store: Map<string, string>;
beforeEach(() => {
  store = installFakeSessionStorage();
});

describe("usePeopleListFilters", () => {
  it("with nothing remembered shows everyone, A-Z, on page 1", () => {
    const list = run({ extra: extra(["c1", "c2"]) });
    expect(list.page).toBe(1);
    expect(list.activeCount).toBe(0);
    expect(list.total).toBe(6);
    expect(list.filteredData.map((r) => r.name)).toEqual(names);
  });

  it("restores remembered choices for this list and stacks them", () => {
    store.set("sms_filter_students_class", "c1");
    store.set("sms_filter_students_gender", "Female");
    store.set("sms_filter_students_letter", "C");
    const list = run({ extra: extra(["c1", "c2"]) });
    expect([list.extra, list.gender, list.letter]).toEqual([
      "c1",
      "Female",
      "C",
    ]);
    expect(list.filteredData.map((r) => r.name)).toEqual(["Carla Brown"]);
    expect(list.activeCount).toBe(3);
  });

  it("enables only the letters the other filters leave", () => {
    store.set("sms_filter_students_class", "c2");
    store.set("sms_filter_students_letter", "A");
    const list = run({ extra: extra(["c1", "c2"]) });
    expect([...list.enabledLetters].sort()).toEqual(["C", "D", "E"]);
    expect(list.filteredData).toEqual([]);
  });

  it("treats a remembered value that is not a choice, or a class that is gone, as All", () => {
    store.set("sms_filter_students_class", "deleted-class");
    store.set("sms_filter_students_gender", "male");
    store.set("sms_filter_students_signin", "online");
    store.set("sms_filter_students_letter", "Ä");
    const list = run({ extra: extra(["c1", "c2"]) });
    expect([list.extra, list.gender, list.signIn, list.letter]).toEqual([
      ALL,
      ALL,
      ALL,
      ALL,
    ]);
    expect(list.filteredData).toHaveLength(6);
  });

  it("keeps a remembered class while the class list is still loading", () => {
    store.set("sms_filter_students_class", "c2");
    const list = run({ extra: extra(null) });
    expect(list.extra).toBe("c2");
    expect(list.filteredData.map((r) => r.classId)).toEqual(["c2", "c2", "c2"]);
  });

  it("ignores a remembered choice for a filter the viewer is not shown", () => {
    store.set("sms_filter_students_signin", "signed_in");
    store.set("sms_filter_students_gender", "Male");
    const list = run({
      show: { gender: false, signIn: false, letters: true },
    });
    expect([list.signIn, list.gender]).toEqual([ALL, ALL]);
    expect(list.activeCount).toBe(0);
    expect(list.filteredData).toHaveLength(6);
  });

  it("returns one page of rows and the full count", () => {
    const list = run({ rows: many });
    expect(list.paginatedData).toHaveLength(PAGE_SIZE);
    expect(list.filteredData).toHaveLength(PAGE_SIZE + 5);
  });

  it("Clear all resets every filter and forgets them for the session", () => {
    store.set("sms_filter_students_class", "c1");
    store.set("sms_filter_students_gender", "Female");
    store.set("sms_filter_students_signin", "signed_in");
    store.set("sms_filter_students_letter", "C");
    store.set("sms_filter_teachers_subject", "s1");
    const list = run({ extra: extra(["c1", "c2"]) }, (l) => l.clearAll());
    expect(list.activeCount).toBe(0);
    expect(list.filteredData).toHaveLength(6);
    expect([...store.keys()]).toEqual(["sms_filter_teachers_subject"]);
  });
});
