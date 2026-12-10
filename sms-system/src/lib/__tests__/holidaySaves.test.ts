// The holiday writes (PUBLIC_HOLIDAYS_SPEC.md sections 6.3 and 14): set-up writes the year, its terms, holidays and
// closures in one batch (S-1); a draft keeps unticked holidays turned off (S-3); the automatic next-year draft has its
// terms and holidays (S-2); Refresh writes only its plan; Delete refuses a holiday from the rules (H9).
import { beforeEach, describe, expect, it, vi } from "vitest";

type Write = {
  op: "set" | "update" | "delete";
  path: string;
  data?: Record<string, unknown>;
};
let writes: Write[] = [];
let commits = 0;
let auto = 0;
const stored: Record<string, { id: string; data: Record<string, unknown> }[]> =
  {};
/** Doc paths that exist, for getDoc. */
let existing = new Set<string>();

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  where: vi.fn(() => ({})),
  query: vi.fn((c: { name: string }) => c),
  serverTimestamp: vi.fn(() => "TS"),
  deleteField: vi.fn(() => "DELETE"),
  doc: vi.fn((c: { name: string }, id?: string) => {
    const docId = id ?? `auto${++auto}`;
    return { id: docId, path: `${c.name}/${docId}` };
  }),
  getDoc: vi.fn(async (ref: { path: string }) => ({
    exists: () => existing.has(ref.path),
  })),
  getDocs: vi.fn(async (c: { name: string }) => ({
    docs: (stored[c.name] ?? []).map((d) => ({
      id: d.id,
      data: () => d.data,
      ref: { path: `${c.name}/${d.id}` },
    })),
  })),
  writeBatch: vi.fn(() => ({
    set: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "set", path: ref.path, data }),
    update: (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "update", path: ref.path, data }),
    delete: (ref: { path: string }) =>
      writes.push({ op: "delete", path: ref.path }),
    commit: async () => void commits++,
  })),
  updateDoc: vi.fn(
    async (ref: { path: string }, data: Record<string, unknown>) =>
      writes.push({ op: "update", path: ref.path, data }),
  ),
  deleteDoc: vi.fn(async (ref: { path: string }) =>
    writes.push({ op: "delete", path: ref.path }),
  ),
  addDoc: vi.fn(async (c: { name: string }, data: Record<string, unknown>) =>
    writes.push({ op: "set", path: `${c.name}/auto${++auto}`, data }),
  ),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/lib/reportError", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/paths", () => ({
  institutionCollection: vi.fn((_i: string, name: string) => ({ name })),
  institutionDoc: vi.fn((_i: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  })),
}));

const {
  createAcademicYear,
  saveDraftYear,
  createNextYearDraft,
  activateDraftYear,
  fetchDraftYearDetails,
  createTimeBlock,
} = await import("../academicCalendarSave");
const { refreshPublicHolidays, deleteNonSchoolDay, updateNonSchoolDay } =
  await import("../nonSchoolDaysSave");
const { initialHolidaysFor, defaultTermsFor, buildYearName } =
  await import("../academicCalendarLogic");

// Year names use an en dash ("2026–2027"), and so do year ids.
const Y = `inst1_${buildYearName("2026-09-01", "2027-08-31")}`;

const YEAR = {
  yearStart: "2026-09-01",
  yearEnd: "2027-08-31",
  schoolWeekDays: [1, 2, 3, 4, 5],
};
const holidays = initialHolidaysFor(YEAR.yearStart, YEAR.yearEnd);
const days = () => writes.filter((w) => w.path.startsWith("nonSchoolDays/"));

beforeEach(() => {
  writes = [];
  existing = new Set();
  commits = 0;
  auto = 0;
  for (const k of Object.keys(stored)) delete stored[k];
});

describe("setting up a year", () => {
  it("writes the year, terms, holidays and closures in one batch, holidays under their fixed ids", async () => {
    await createAcademicYear({
      uid: "u1",
      institutionId: "inst1",
      ...YEAR,
      terms: defaultTermsFor(YEAR.yearStart),
      holidays: holidays.map((h) => ({ ...h, interacted: true })),
      customNSDs: [
        {
          id: 1,
          type: "single",
          date: "2026-11-20",
          startDate: "",
          endDate: "",
          reason: "Sports day",
        },
      ],
    });
    expect(commits).toBe(1);
    expect(writes[0].path).toBe(`academicYears/${Y}`);
    expect(days().map((w) => w.path)).toContain(
      `nonSchoolDays/ph_${Y}_2027_labour_day`,
    );
    expect(days()).toHaveLength(holidays.length + 1);
    expect(days()[days().length - 1].data).toMatchObject({
      source: "institution_specific",
      reason: "Sports day",
    });
  });
});

describe("saving a draft", () => {
  const save = (h = holidays) =>
    saveDraftYear({
      yearId: "y9",
      institutionId: "inst1",
      ...YEAR,
      terms: defaultTermsFor(YEAR.yearStart),
      holidays: h,
      customNSDs: [],
    });

  it("overwrites a holiday from the rules at its fixed id and keeps an unticked one turned off (S-3)", async () => {
    stored.nonSchoolDays = [
      { id: "ph_y9_2027_labour_day", data: { holidayKey: "labour_day" } },
    ];
    await save(
      holidays.map((h) =>
        h.key === "labour_day" ? { ...h, confirmed: false } : h,
      ),
    );
    expect(commits).toBe(1);
    const labour = writes.filter(
      (w) => w.path === "nonSchoolDays/ph_y9_2027_labour_day",
    );
    expect(labour.map((w) => w.op)).toEqual(["set"]);
    expect(labour[0].data).toMatchObject({ isActive: false });
  });

  it("writes the draft's terms as upcoming, never active, before activation", async () => {
    await save();
    const terms = writes.filter(
      (w) => w.path.startsWith("terms/") && w.op === "set",
    );
    expect(terms).toHaveLength(3);
    expect(terms.every((w) => w.data?.status === "upcoming")).toBe(true);
  });

  it("turns off a holiday from the rules the wizard no longer has, never deleting it (H9), and deletes the rest", async () => {
    stored.nonSchoolDays = [
      { id: "ph_y9_2028_new_year", data: { holidayKey: "new_year" } },
      { id: "closure1", data: { source: "institution_specific" } },
    ];
    await save();
    expect(writes).toContainEqual({
      op: "update",
      path: "nonSchoolDays/ph_y9_2028_new_year",
      data: { isActive: false },
    });
    expect(writes).toContainEqual({
      op: "delete",
      path: "nonSchoolDays/closure1",
    });
    expect(
      writes.filter((w) => w.op === "delete" && w.path.includes("ph_")),
    ).toEqual([]);
  });
});

describe("the automatic next-year draft (S-2)", () => {
  it("writes the draft, its default terms and its holidays in one batch, under the set-up id", async () => {
    await createNextYearDraft("inst1", {
      startDate: "2025-09-01",
      endDate: "2026-08-31",
      schoolWeekDays: [1, 2, 3, 4, 5],
    });
    expect(commits).toBe(1);
    expect(writes[0]).toMatchObject({
      path: `academicYears/${Y}`,
      data: { status: "draft" },
    });
    expect(writes.filter((w) => w.path.startsWith(`terms/${Y}_`))).toHaveLength(
      3,
    );
    expect(days()).toHaveLength(holidays.length);
    expect(days().every((w) => w.data?.isActive === true)).toBe(true);
  });

  it("writes its terms as upcoming, never active, before activation", async () => {
    await createNextYearDraft("inst1", {
      startDate: "2025-09-01",
      endDate: "2026-08-31",
      schoolWeekDays: [1, 2, 3, 4, 5],
    });
    const terms = writes.filter((w) => w.path.startsWith("terms/"));
    expect(terms.map((w) => w.data?.status)).toEqual([
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });

  it("writes nothing when another admin already made the draft", async () => {
    existing.add(`academicYears/${Y}`);
    await createNextYearDraft("inst1", {
      startDate: "2025-09-01",
      endDate: "2026-08-31",
      schoolWeekDays: [1, 2, 3, 4, 5],
    });
    expect(commits).toBe(0);
    expect(writes).toEqual([]);
  });
});

describe("activating a draft year", () => {
  it("sets the new year's terms by date and completes every term of the previous year", async () => {
    stored.terms = [
      {
        id: "old_1",
        data: {
          academicYearId: "old",
          status: "completed",
          startDate: "2025-09-01",
          endDate: "2025-12-19",
        },
      },
      {
        id: "old_3",
        data: {
          academicYearId: "old",
          status: "active",
          startDate: "2026-04-20",
          endDate: "2026-07-10",
        },
      },
      {
        id: "new_1",
        data: {
          academicYearId: "new",
          status: "upcoming",
          startDate: "2000-01-01",
          endDate: "2099-12-31",
        },
      },
      {
        id: "new_2",
        data: {
          academicYearId: "new",
          status: "upcoming",
          startDate: "2099-01-01",
          endDate: "2099-06-30",
        },
      },
    ];
    await activateDraftYear({
      draftYear: { institutionId: "inst1", id: "new" },
      previousYearId: "old",
      uid: "u1",
    });
    expect(commits).toBe(1);
    const termWrites = writes.filter((w) => w.path.startsWith("terms/"));
    // Unchanged statuses aren't written again.
    expect(termWrites).toEqual([
      { op: "update", path: "terms/old_3", data: { status: "completed" } },
      { op: "update", path: "terms/new_1", data: { status: "active" } },
    ]);
    expect(writes).toContainEqual({
      op: "update",
      path: "academicYears/old",
      data: { status: "completed" },
    });
  });
});

describe("the manager", () => {
  const scope = {
    academicYearId: "y1",
    startDate: YEAR.yearStart,
    endDate: YEAR.yearEnd,
  };
  const oldSunday = {
    id: "old1",
    institutionId: "inst1",
    academicYearId: "y1",
    type: "single" as const,
    date: "2027-05-23",
    reason: "National Labour Day",
    source: "public_holiday" as const,
    isActive: true,
    createdAt: null as never,
  };

  it("Refresh adds the missing holidays and turns off the old weekend entry in one batch (H10)", async () => {
    const plan = await refreshPublicHolidays("inst1", scope, [oldSunday]);
    expect(commits).toBe(1);
    expect(writes).toContainEqual({
      op: "update",
      path: "nonSchoolDays/old1",
      data: { isActive: false },
    });
    expect(days().filter((w) => w.op === "set")).toHaveLength(plan.add.length);
  });

  it("Refresh writes nothing when nothing is missing", async () => {
    const present = initialHolidaysFor(scope.startDate, scope.endDate).map(
      (h) => ({
        ...oldSunday,
        id: `ph_y1_${h.rule!.statutoryDate.slice(0, 4)}_${h.key}`,
      }),
    );
    await refreshPublicHolidays("inst1", scope, present);
    expect(commits).toBe(0);
    expect(writes).toEqual([]);
  });

  it("refuses to delete a holiday from the rules (H9) and deletes one added by hand", async () => {
    await expect(
      deleteNonSchoolDay({ ...oldSunday, holidayKey: "labour_day" }),
    ).rejects.toThrow();
    await deleteNonSchoolDay(oldSunday);
    expect(writes).toEqual([{ op: "delete", path: "nonSchoolDays/old1" }]);
  });

  it("marks an edited rule holiday so Refresh leaves it alone, and keeps it a single day", async () => {
    await updateNonSchoolDay(
      { ...oldSunday, holidayKey: "labour_day" },
      {
        type: "range",
        date: "",
        startDate: "2027-05-24",
        endDate: "2027-05-25",
        reason: " Labour Day ",
      },
    );
    expect(writes[0].data).toMatchObject({
      type: "single",
      reason: "Labour Day",
      editedByAdmin: true,
    });
  });
});

describe("a draft read back and saved again (PR B2a)", () => {
  const gazetteRange = {
    id: "gazette1",
    data: {
      type: "range",
      startDate: "2027-03-01",
      endDate: "2027-03-03",
      reason: "Day of Mourning",
      source: "public_holiday",
      isActive: true,
    },
  };
  const offGazetteDay = {
    id: "gazette2",
    data: {
      type: "single",
      date: "2027-01-08",
      reason: "Extra holiday",
      source: "public_holiday",
      isActive: false,
    },
  };
  const closure = {
    id: "closure1",
    data: {
      type: "single",
      date: "2026-11-20",
      reason: "Sports day",
      source: "institution_specific",
      isActive: true,
    },
  };

  it("reads back Gazette ranges, turned-off Gazette days and closures with their doc ids", async () => {
    stored.nonSchoolDays = [gazetteRange, offGazetteDay, closure];
    const loaded = await fetchDraftYearDetails("inst1", "y9");
    expect(loaded.holidays).toEqual([
      expect.objectContaining({
        docId: "gazette2",
        isoDate: "2027-01-08",
        confirmed: false,
      }),
      expect.objectContaining({
        docId: "gazette1",
        isoDate: "2027-03-01",
        endDate: "2027-03-03",
        confirmed: true,
      }),
    ]);
    expect(loaded.customNSDs).toEqual([
      expect.objectContaining({ docId: "closure1", reason: "Sports day" }),
    ]);
  });

  it("writes each one back in place and deletes none of them", async () => {
    stored.nonSchoolDays = [gazetteRange, offGazetteDay, closure];
    const loaded = await fetchDraftYearDetails("inst1", "y9");
    writes = [];
    await saveDraftYear({
      yearId: "y9",
      institutionId: "inst1",
      ...YEAR,
      terms: defaultTermsFor(YEAR.yearStart),
      holidays: loaded.holidays,
      customNSDs: loaded.customNSDs,
    });
    expect(writes.filter((w) => w.op === "delete")).toEqual([]);
    const at = (id: string) =>
      writes.find((w) => w.path === `nonSchoolDays/${id}` && w.op === "set");
    expect(at("gazette1")?.data).toMatchObject({
      type: "range",
      startDate: "2027-03-01",
      endDate: "2027-03-03",
      source: "public_holiday",
      isActive: true,
    });
    expect(at("gazette1")?.data).not.toHaveProperty("date");
    expect(at("gazette2")?.data).toMatchObject({
      date: "2027-01-08",
      isActive: false,
    });
    expect(at("closure1")?.data).toMatchObject({
      source: "institution_specific",
      date: "2026-11-20",
    });
  });

  it("reads back a keyed doc with an odd id and writes it back with its key, so the rules accept the save", async () => {
    stored.nonSchoolDays = [
      {
        id: "odd-id",
        data: {
          type: "single",
          date: "2027-05-24",
          reason: "National Labour Day",
          source: "public_holiday",
          isActive: true,
          holidayKey: "labour_day",
        },
      },
    ];
    const loaded = await fetchDraftYearDetails("inst1", "y9");
    expect(loaded.holidays[0]).toMatchObject({
      docId: "odd-id",
      storedKey: "labour_day",
    });
    writes = [];
    await saveDraftYear({
      yearId: "y9",
      institutionId: "inst1",
      ...YEAR,
      terms: defaultTermsFor(YEAR.yearStart),
      holidays: loaded.holidays,
      customNSDs: [],
    });
    expect(
      writes.find((w) => w.path === "nonSchoolDays/odd-id")?.data,
    ).toMatchObject({ holidayKey: "labour_day", isActive: true });
  });

  it("still skips an unticked holiday that was never stored", async () => {
    await saveDraftYear({
      yearId: "y9",
      institutionId: "inst1",
      ...YEAR,
      terms: defaultTermsFor(YEAR.yearStart),
      holidays: [
        {
          id: 0,
          name: "Extra holiday",
          isoDate: "2027-01-08",
          interacted: true,
          confirmed: false,
        },
      ],
      customNSDs: [],
    });
    expect(days()).toEqual([]);
  });
});

describe("creating a time block (H3)", () => {
  it("writes the block, its term and its reviewed holidays in one batch, at the block's fixed ids", async () => {
    const rows = initialHolidaysFor("2027-03-01", "2027-06-30").map((h) => ({
      ...h,
      interacted: true,
      confirmed: h.key !== "easter_monday",
    }));
    await createTimeBlock({
      institutionId: "inst1",
      uid: "u1",
      name: "Evening course",
      startDate: "2027-03-01",
      endDate: "2027-06-30",
      schoolWeekDays: [1, 3],
      holidays: rows,
    });
    expect(commits).toBe(1);
    const blockId = writes[0].path.split("/")[1];
    expect(writes[0].path).toMatch(/^academicYears\//);
    expect(days().map((w) => w.path)).toEqual(
      expect.arrayContaining([
        `nonSchoolDays/ph_${blockId}_2027_labour_day`,
        `nonSchoolDays/ph_${blockId}_2027_good_friday`,
      ]),
    );
    expect(
      days().find((w) => w.path.endsWith("_easter_monday"))?.data,
    ).toMatchObject({ isActive: false, academicYearId: blockId });
  });
});
