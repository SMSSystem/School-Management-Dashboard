// Public holidays PR B2b (PUBLIC_HOLIDAYS_SPEC.md 7.4, H5, H6, H11): the register warning's dates and words, the
// limit(1) checks, the term flag written in the change's own batch, and where the notice shows and is cleared.
import { beforeEach, describe, expect, it, vi } from "vitest";
import sectionSrc from "../../scenes/(dashboard)/academic-calendar/NonSchoolDaysSection.tsx?raw";
import noticeSrc from "../../scenes/(dashboard)/academic-calendar/RebuildNotices.tsx?raw";
import guardSrc from "../../scenes/(dashboard)/academic-calendar/useHolidayChangeGuard.ts?raw";
import rebuildSrc from "../../scenes/(dashboard)/admin/rebuild-attendance-summaries/index.tsx?raw";
import { flat } from "./sourceText";

type Write = { op: string; path: string; data?: Record<string, unknown> };
let writes: Write[] = [];
let commits = 0;
/** Which `collection:field:value` queries find a doc. */
let hits = new Set<string>();
let reads: string[] = [];

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/lib/paths", () => ({
  institutionCollection: vi.fn((_i: string, name: string) => ({ name })),
  institutionDoc: vi.fn((_i: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  })),
}));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  where: vi.fn((field: string, _op: string, value: string) => ({
    field,
    value,
  })),
  limit: vi.fn((n: number) => ({ limit: n })),
  query: vi.fn(
    (
      c: { name: string },
      w: { field: string; value: string },
      l: { limit: number },
    ) => ({ key: `${c.name}:${w.field}:${w.value}`, limit: l.limit }),
  ),
  getDocs: vi.fn(async (q: { key: string; limit: number }) => {
    reads.push(`${q.key}|${q.limit}`);
    return { empty: !hits.has(q.key) };
  }),
  serverTimestamp: vi.fn(() => "TS"),
  doc: vi.fn((c: { name: string }) => ({ path: `${c.name}/auto` })),
  writeBatch: vi.fn(() => ({
    set: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "set", path: ref.path, data }),
    update: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "update", path: ref.path, data }),
    delete: (ref: { path: string }) =>
      writes.push({ op: "delete", path: ref.path }),
    commit: async () => void commits++,
  })),
}));

const {
  addedDates,
  datesToCheck,
  sameSpan,
  termsTouched,
  registerWarning,
  spanOf,
} = await import("../holidayAttendanceLogic");
const { datesWithRegisters, termsNeedingRebuild } =
  await import("../holidayAttendanceChecks");
const { addNonSchoolDay, setNonSchoolDayActive, setRebuildPending } =
  await import("../nonSchoolDaysSave");

beforeEach(() => {
  writes = [];
  commits = 0;
  hits = new Set();
  reads = [];
});

describe("the dates the register warning checks (H6)", () => {
  it("expands ranges, drops future dates and repeats, and caps at 31", () => {
    expect(
      datesToCheck(
        [
          { start: "2026-12-08", end: "2026-12-12" },
          { start: "2026-12-10", end: "2026-12-10" },
        ],
        "2026-12-10",
      ),
    ).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(
      datesToCheck([{ start: "2026-01-01", end: "2026-12-31" }], "2026-12-31"),
    ).toHaveLength(31);
    expect(
      datesToCheck([{ start: "2027-01-01", end: "2027-01-02" }], "2026-12-10"),
    ).toEqual([]);
  });

  it("reads a single day or a range", () => {
    expect(spanOf({ type: "single", date: "2026-05-25" })).toEqual({
      start: "2026-05-25",
      end: "2026-05-25",
    });
    expect(
      spanOf({ type: "range", startDate: "2026-12-21", endDate: "2027-01-01" }),
    ).toEqual({ start: "2026-12-21", end: "2027-01-01" });
    expect(spanOf({ type: "range" })).toBeNull();
  });

  it("names the dates, and the first three and how many more", () => {
    expect(registerWarning(["2026-05-25"])).toBe(
      "Registers were taken on Mon 25 May 2026. They will be kept but stop counting. Make it a holiday?",
    );
    expect(registerWarning(["2026-05-25", "2026-05-26"])).toContain(
      "on Mon 25 May 2026 and Tue 26 May 2026.",
    );
    expect(
      registerWarning([
        "2026-05-25",
        "2026-05-26",
        "2026-05-27",
        "2026-05-28",
        "2026-05-29",
      ]),
    ).toContain("Wed 27 May 2026 and 2 more.");
  });
});

describe("an edit asks only about the dates it adds (H6)", () => {
  it("skips dates the day's old span already made holidays", () => {
    expect(
      addedDates(
        [{ start: "2026-12-07", end: "2026-12-10" }],
        { start: "2026-12-07", end: "2026-12-08" },
        "2026-12-10",
      ),
    ).toEqual(["2026-12-09", "2026-12-10"]);
    expect(
      addedDates(
        [{ start: "2026-12-07", end: "2026-12-07" }],
        null,
        "2026-12-10",
      ),
    ).toEqual(["2026-12-07"]);
  });

  it("knows an edit that keeps the dates", () => {
    const span = { start: "2026-05-25", end: "2026-05-25" };
    expect(sameSpan(span, { ...span })).toBe(true);
    expect(sameSpan(span, { start: "2026-05-25", end: "2026-05-26" })).toBe(
      false,
    );
    expect(sameSpan(span, null)).toBe(false);
  });

  it("a name-only edit neither asks nor marks a term, and a save reads the terms from the cache", () => {
    const guard = flat(guardSrc);
    expect(guard).toContain(flat("sameSpan(spanOf(input), old)"));
    expect(guard).toContain(flat("await fetchInstitutionTerms(institutionId)"));
  });
});

describe("the terms a change touches (H5)", () => {
  const terms = [
    {
      id: "t1",
      academicYearId: "y1",
      startDate: "2026-09-01",
      endDate: "2026-12-18",
    },
    {
      id: "t2",
      academicYearId: "y1",
      startDate: "2027-01-05",
      endDate: "2027-04-01",
    },
    {
      id: "t3",
      academicYearId: "y1",
      startDate: "2027-04-19",
      endDate: "2027-07-02",
      holidayRebuildPending: true,
    },
    {
      id: "b1",
      academicYearId: "block",
      startDate: "2026-09-01",
      endDate: "2027-07-02",
    },
  ];
  it("keeps the scope's overlapping terms not already marked", () => {
    const ids = (spans: { start: string; end: string }[]) =>
      termsTouched(terms, "y1", spans).map((t) => t.id);
    expect(ids([{ start: "2026-12-18", end: "2027-01-05" }])).toEqual([
      "t1",
      "t2",
    ]);
    expect(ids([{ start: "2027-05-24", end: "2027-05-24" }])).toEqual([]);
    expect(ids([{ start: "2026-12-25", end: "2026-12-25" }])).toEqual([]);
  });
});

describe("the reads", () => {
  it("checks each date with limit(1), reading subject registers only when no general one is found", async () => {
    hits.add("generalAttendance:date:2026-05-25");
    hits.add("subjectAttendance:sessionDate:2026-05-26");
    expect(
      await datesWithRegisters("i1", [
        "2026-05-25",
        "2026-05-26",
        "2026-05-27",
      ]),
    ).toEqual(["2026-05-25", "2026-05-26"]);
    expect(reads.sort()).toEqual([
      "generalAttendance:date:2026-05-25|1",
      "generalAttendance:date:2026-05-26|1",
      "generalAttendance:date:2026-05-27|1",
      "subjectAttendance:sessionDate:2026-05-26|1",
      "subjectAttendance:sessionDate:2026-05-27|1",
    ]);
  });

  it("finds terms with general registers only, one read a term", async () => {
    hits.add("generalAttendance:termId:t2");
    expect(await termsNeedingRebuild("i1", ["t1", "t2"])).toEqual(["t2"]);
    expect(reads.every((r) => r.startsWith("generalAttendance:termId:"))).toBe(
      true,
    );
  });
});

describe("the term flag (H11)", () => {
  const day = {
    id: "d1",
    institutionId: "i1",
    academicYearId: "y1",
    type: "single" as const,
    date: "2026-05-25",
    reason: "Closure",
    source: "institution_specific" as const,
    isActive: false,
  };

  it("is written in the change's own batch", async () => {
    await setNonSchoolDayActive(day as never, true, ["t1"]);
    expect(commits).toBe(1);
    expect(writes).toEqual([
      { op: "update", path: "nonSchoolDays/d1", data: { isActive: true } },
      { op: "update", path: "terms/t1", data: { holidayRebuildPending: true } },
    ]);
  });

  it("is not written when no term needs it", async () => {
    await addNonSchoolDay("i1", "y1", {
      type: "single",
      date: "2027-05-25",
      reason: "Closure",
    } as never);
    expect(commits).toBe(1);
    expect(writes.map((w) => w.path)).toEqual(["nonSchoolDays/auto"]);
  });

  it("is cleared by Dismiss and after a rebuild, and nothing is written for no terms", async () => {
    await setRebuildPending("i1", ["t1", "t2"], false);
    expect(writes.map((w) => [w.path, w.data])).toEqual([
      ["terms/t1", { holidayRebuildPending: false }],
      ["terms/t2", { holidayRebuildPending: false }],
    ]);
    writes = [];
    commits = 0;
    await setRebuildPending("i1", [], false);
    expect(commits).toBe(0);
  });
});

describe("where the warning and notice show", () => {
  it("the manager asks before a holiday on a date with registers, and links the notice to Rebuild Summaries", () => {
    const src = flat(sectionSrc);
    expect(src).toContain(flat('confirmLabel="Make it a holiday"'));
    expect(src).toContain(flat("<RebuildNotices"));
    const notice = flat(noticeSrc);
    expect(notice).toContain(
      flat(
        'const REBUILD_ROUTE = "/dashboard/admin/rebuild-attendance-summaries";',
      ),
    );
    expect(notice).toContain(flat('role="status"'));
    expect(notice).toContain(flat("now count different days. Rebuild"));
    expect(notice).toContain(
      flat("setRebuildPending(institutionId, [t.id], false)"),
    );
    expect(flat(guardSrc)).toContain(flat("termsNeedingRebuild("));
  });

  it("the Rebuild page lists the marked terms and clears them once the rebuild finishes", () => {
    const src = flat(rebuildSrc);
    expect(src).toContain(flat("Holiday changes since the last rebuild:"));
    expect(src).toContain(
      flat("await clearHolidayFlags();\n      setDone(true);"),
    );
  });
});
