// Session changes PR SC-C1 (SESSION_CHANGES_SPEC.md sections 5 and 6.1): reading the sessionChanges collection, and
// what block-date edits do with its docs.
import { describe, expect, it } from "vitest";
import { splitSessionDocs } from "@/lib/sessions";
import { blockDatesRefusals, subjectEndsReached } from "@/lib/blockDates";

const change = {
  institutionId: "i1",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-12-01",
  newDate: "2027-01-12",
  reason: "Exams",
};
const end = {
  institutionId: "i1",
  kind: "end",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  endDate: "2027-01-12",
  changeId: "sc_s1_c1_2026-12-01",
};

describe("splitSessionDocs", () => {
  it("parts changes from subject ends, keeps the ids, and drops any other kind", () => {
    const out = splitSessionDocs([
      { id: "sc_s1_c1_2026-12-01", data: change },
      { id: "se_s1_c1_t1", data: end },
      { id: "x", data: { kind: "other" } },
    ]);
    expect(out.changes).toEqual([{ ...change, id: "sc_s1_c1_2026-12-01" }]);
    expect(out.ends).toEqual([{ ...end, id: "se_s1_c1_t1" }]);
  });
});

describe("subjectEndsReached", () => {
  it("lists the subject ends the new block end reaches or passes", () => {
    const ends = [
      { id: "a", endDate: "2027-01-10" },
      { id: "b", endDate: "2027-01-12" },
      { id: "c", endDate: "2027-01-13" },
    ];
    expect(subjectEndsReached(ends, "2027-01-12").map((e) => e.id)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("blockDatesRefusals with session changes", () => {
  const next = { startDate: "2026-10-05", endDate: "2026-12-18" };
  const moved = (newDate: string) => ({
    kind: "postponed" as const,
    originalDate: "2026-12-01",
    newDate,
  });

  it("lets a custom block's session run up to 120 days past the new end, and no further (SC18)", () => {
    expect(
      blockDatesRefusals({
        registersOutside: [],
        sessionChanges: [moved("2027-04-17")],
        next,
      }),
    ).toEqual([]);
    expect(
      blockDatesRefusals({
        registersOutside: [],
        sessionChanges: [moved("2027-04-18")],
        next,
      }),
    ).toEqual([
      "A session moved to 18 Apr 2027 would fall outside the new dates.",
    ]);
  });

  it("refuses any session past a standard term's end (daysPastEnd 0)", () => {
    expect(
      blockDatesRefusals({
        registersOutside: [],
        sessionChanges: [moved("2026-12-19")],
        next,
        daysPastEnd: 0,
      }),
    ).toHaveLength(1);
  });

  it("ignores a TBD postponement's missing date, but not its original date", () => {
    const tbd = {
      kind: "postponed" as const,
      originalDate: "2026-12-01",
      newDate: null,
    };
    expect(
      blockDatesRefusals({ registersOutside: [], sessionChanges: [tbd], next }),
    ).toEqual([]);
    expect(
      blockDatesRefusals({
        registersOutside: [],
        sessionChanges: [tbd],
        next: { startDate: "2026-10-05", endDate: "2026-11-30" },
      }),
    ).toEqual([
      "A session change on 1 Dec 2026 would fall outside the new dates.",
    ]);
  });
});
