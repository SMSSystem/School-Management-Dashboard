import { describe, expect, it } from "vitest";
import {
  IN_FILTER_LIMIT,
  inFilterGroups,
  resultsSubjectIds,
} from "../resultsQuery";

// Which subjects the Results page asks for (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL17).

describe("resultsSubjectIds", () => {
  it("asks for the picked subject, whoever is looking", () => {
    expect(resultsSubjectIds("regular_teacher", "maths", ["art"])).toEqual([
      "maths",
    ]);
    expect(resultsSubjectIds("institution_admin", "maths", [])).toEqual([
      "maths",
    ]);
  });

  it("limits a regular teacher's All my subjects to the subjects they teach in the class", () => {
    expect(resultsSubjectIds("regular_teacher", "", ["maths", "art"])).toEqual([
      "maths",
      "art",
    ]);
  });

  it("asks for nothing when a regular teacher teaches no subject in the class", () => {
    expect(resultsSubjectIds("regular_teacher", "", [])).toEqual([]);
  });

  it("asks for every subject for everyone else, a senior teacher's homeroom class included", () => {
    expect(resultsSubjectIds("institution_admin", "", ["maths"])).toBeNull();
    expect(resultsSubjectIds("senior_teacher", "", ["maths"])).toBeNull();
    expect(resultsSubjectIds("spectator", "", [])).toBeNull();
  });
});

describe("inFilterGroups", () => {
  it("keeps up to 30 ids in one group, and splits more", () => {
    const ids = Array.from({ length: 65 }, (_, i) => `s${i}`);
    expect(inFilterGroups(ids.slice(0, 2))).toEqual([["s0", "s1"]]);
    expect(inFilterGroups(ids).map((g) => g.length)).toEqual([
      IN_FILTER_LIMIT,
      IN_FILTER_LIMIT,
      5,
    ]);
    expect(inFilterGroups(ids).flat()).toEqual(ids);
  });

  it("gives no group for no ids", () => {
    expect(inFilterGroups([])).toEqual([]);
  });
});
