import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_READS,
  YEAR_USE_COLLECTIONS,
  addsDays as scriptAddsDays,
  auditDetail,
  datesDiffer as scriptDatesDiffer,
  fixVerb,
  jamaicaTodayIso,
  pairBlocks,
  pairPlan,
  parseCheckArgs,
  readGuard,
  removedRanges as scriptRemovedRanges,
  termStatusFor as scriptTermStatusFor,
  termlessYearPlan,
} from "../../../scripts/checkTimeBlockDatesLogic.mjs";
import scriptRaw from "../../../scripts/check-time-block-dates.mjs?raw";
import readme from "../../../scripts/README.md?raw";
import recurring from "../../../docs/maintenance/RECURRING_TASKS.md?raw";
import {
  addsDays,
  blockDatesAuditDetail,
  datesDiffer,
  removedRanges,
} from "../blockDates";
import { termStatusFor } from "../academicCalendarLogic";
import { todayIso } from "../isoDate";
import { BLOCK_USE_KINDS } from "../blockUse";
import { flat } from "./sourceText";

// The owner's time block check (SESSION_CHANGES_SPEC.md section 6.3, SC13–SC15).

const r = (startDate: string, endDate: string) => ({ startDate, endDate });

describe("parseCheckArgs", () => {
  it("needs a key and a project, and is a dry run by default", () => {
    expect(parseCheckArgs(["--key=k.json"])).toEqual({
      error: "Both --key and --project are required.",
    });
    expect(parseCheckArgs(["--key=k.json", "--project=p"])).toEqual({
      opts: {
        keyPath: "k.json",
        project: "p",
        apply: false,
        institutionId: null,
        maxReads: DEFAULT_MAX_READS,
        useYear: [],
      },
    });
  });

  it("takes --use-year more than once, --apply and one school", () => {
    const parsed = parseCheckArgs([
      "--key=k",
      "--project=p",
      "--apply",
      "--institution-id=inst1",
      "--use-year=t1",
      "--use-year=t2",
    ]);
    expect(parsed).toMatchObject({
      opts: { apply: true, institutionId: "inst1", useYear: ["t1", "t2"] },
    });
  });

  it("refuses a bad flag, a bad --max-reads and a bad term id, and shows help", () => {
    expect(parseCheckArgs(["--live"])).toEqual({
      error: "Unrecognized argument: --live",
    });
    expect(parseCheckArgs(["--key=k", "--project=p", "--max-reads=0"])).toEqual(
      { error: "--max-reads must be a whole number of at least 1." },
    );
    expect(parseCheckArgs(["--use-year=a/b"])).toEqual({
      error: "--use-year must name a term id.",
    });
    expect(parseCheckArgs(["--help"])).toEqual({ help: true });
  });

  it("stops above --max-reads", () => {
    expect(readGuard(5000, 5000)).toBeNull();
    expect(readGuard(5001, 5000)).toMatch(/above --max-reads=5000/);
  });
});

describe("pairBlocks", () => {
  it("sorts years and terms into pairs, termless years, shared years and terms outside every block", () => {
    const years = [{ id: "y1" }, { id: "y2" }, { id: "y3" }];
    const terms = [
      { id: "t1", academicYearId: "y1" },
      { id: "t3a", academicYearId: "y3" },
      { id: "t3b", academicYearId: "y3" },
      { id: "t4" },
      { id: "t5", academicYearId: "gone" },
    ];
    const blocks = pairBlocks(years, terms);
    expect(blocks.pairs).toEqual([{ year: years[0], term: terms[0] }]);
    expect(blocks.termless).toEqual([years[1]]);
    expect(blocks.shared).toEqual([
      { year: years[2], terms: [terms[1], terms[2]] },
    ]);
    expect(blocks.outside.map((t) => t.id)).toEqual(["t4", "t5"]);
  });
});

describe("pairPlan", () => {
  const year = r("2026-10-05", "2026-12-18");

  it("leaves a pair whose dates agree", () => {
    expect(pairPlan({ year, term: year })).toEqual({ action: "none" });
  });

  it("gives the year the term's dates when the year gets no longer", () => {
    expect(pairPlan({ year, term: r("2026-10-05", "2026-12-14") })).toEqual({
      action: "write-year",
      before: year,
      next: r("2026-10-05", "2026-12-14"),
    });
  });

  it("sends a match that makes the year longer to the app, for its public holidays", () => {
    expect(
      pairPlan({ year: r("2026-10-05", "2026-12-14"), term: year }),
    ).toMatchObject({
      action: "needs-app",
      reason: expect.stringMatching(/public holidays/),
    });
  });

  it("with --use-year, gives the term the year's dates unless a register or an assignment needs the app", () => {
    const term = r("2026-09-11", "2026-12-04");
    const wider = r("2026-09-18", "2026-11-27");
    expect(pairPlan({ year: wider, term, useYear: true })).toEqual({
      action: "write-term",
      before: term,
      next: wider,
    });
    expect(
      pairPlan({ year: wider, term, useYear: true, registersOutside: 1 }),
    ).toMatchObject({ action: "needs-app", reason: /saved register/ });
    expect(
      pairPlan({ year: wider, term, useYear: true, assignmentCount: 3 }),
    ).toMatchObject({ action: "needs-app", reason: /assignments/ });
    // Only the start moves: the assignments' term end still matches.
    expect(
      pairPlan({
        year: r("2026-09-18", "2026-12-04"),
        term,
        useYear: true,
        assignmentCount: 3,
      }),
    ).toMatchObject({ action: "write-term" });
  });
});

describe("fixVerb", () => {
  it('says "will" when the run writes and "would" in a dry run', () => {
    expect(fixVerb(true)).toBe("will");
    expect(fixVerb(false)).toBe("would");
  });
});

describe("termlessYearPlan", () => {
  it("keeps a year that a record names and deletes one nothing names", () => {
    expect(termlessYearPlan(["generalAttendance"], 4)).toEqual({
      action: "keep",
      usedBy: ["generalAttendance"],
    });
    expect(termlessYearPlan([], 4)).toEqual({ action: "delete", dayCount: 4 });
  });
});

describe("the script's copies of the app's rules", () => {
  const ranges = [
    [r("2026-10-05", "2026-12-18"), r("2026-10-05", "2026-12-14")],
    [r("2026-10-05", "2026-12-14"), r("2026-10-05", "2026-12-18")],
    [r("2026-09-11", "2026-12-04"), r("2026-09-18", "2026-11-27")],
    [r("2026-09-18", "2026-11-27"), r("2026-09-11", "2026-12-04")],
    [r("2026-10-10", "2027-01-23"), r("2026-10-05", "2026-12-19")],
    [r("2026-01-01", "2026-01-31"), r("2026-03-01", "2026-03-31")],
    [r("2026-10-05", "2026-12-18"), r("2026-10-05", "2026-12-18")],
  ];

  it("match removedRanges, addsDays, datesDiffer and the Audit Log detail", () => {
    for (const [a, b] of ranges) {
      expect(scriptRemovedRanges(a, b)).toEqual(removedRanges(a, b));
      expect(scriptAddsDays(a, b)).toBe(addsDays(a, b));
      expect(scriptDatesDiffer({ year: a, term: b })).toBe(
        datesDiffer({ year: a, term: b }),
      );
      expect(auditDetail("Q4", a, b)).toBe(blockDatesAuditDetail("Q4", a, b));
    }
    const long = "x".repeat(400);
    expect(auditDetail(long, ranges[0][0], ranges[0][1])).toBe(
      blockDatesAuditDetail(long, ranges[0][0], ranges[0][1]),
    );
  });

  it("match termStatusFor and today in Jamaica", () => {
    for (const [a] of ranges)
      for (const today of ["2026-01-15", "2026-10-05", "2026-12-24"])
        expect(scriptTermStatusFor(a.startDate, a.endDate, today)).toBe(
          termStatusFor(a.startDate, a.endDate, today),
        );
    for (const iso of [
      "2026-12-24T04:59:00Z",
      "2026-12-24T05:00:00Z",
      "2026-12-24T23:00:00Z",
    ])
      expect(jamaicaTodayIso(new Date(iso))).toBe(todayIso(new Date(iso)));
  });

  it("checks the same year collections as the in-use check (SC14, SC27)", () => {
    expect(YEAR_USE_COLLECTIONS).toEqual(
      BLOCK_USE_KINDS.filter((k) => k.field === "academicYearId").map(
        (k) => k.collection,
      ),
    );
  });
});

describe("check-time-block-dates.mjs", () => {
  const src = flat(scriptRaw);

  it("is a dry run unless --apply, checks the key's project and counts before reading", () => {
    expect(src).toContain(flat("if (!opts.apply) {"));
    expect(src).toContain(flat("projectKeyOrExit(opts)"));
    expect(src.indexOf(flat("readGuard(docs, opts.maxReads)"))).toBeLessThan(
      src.indexOf(flat('.select("name", "startDate", "endDate")')),
    );
    expect(src).toContain(flat('writeRunLog("check-time-block-dates"'));
    expect(src).toContain(flat("const verb = fixVerb(opts.apply);"));
    expect(src).toContain(flat("${verb} use:"));
    expect(src).toContain(flat("${verb} delete (with"));
    expect(src).not.toContain("would use:");
    expect(src).not.toContain("would delete");
  });

  it("writes each fix with an Audit Log entry by the Admin Script, and refuses an unknown --use-year before writing", () => {
    expect(src).toContain(flat('eventType: "time_block_dates_edit"'));
    expect(src).toContain(flat('performedByName: "Admin Script"'));
    expect(src).toContain(flat("recordedAt: FieldValue.serverTimestamp()"));
    expect(src.indexOf(flat("--use-year names no block's term"))).toBeLessThan(
      src.indexOf(flat("await applyAll(db, results)")),
    );
  });

  it("is listed in the scripts README and the monthly tasks", () => {
    expect(readme).toContain("check-time-block-dates.mjs");
    expect(recurring).toContain("check-time-block-dates.mjs");
  });
});
