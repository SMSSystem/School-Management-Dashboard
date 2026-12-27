import { describe, expect, it } from "vitest";
import {
  PLATFORM_INSTITUTION_ID,
  SYSTEM_INSTITUTION_IDS,
  auditLogInstitutionOptions,
  isSystemInstitution,
  schoolCounts,
  schoolInstitutions,
} from "../systemInstitutions";
import { SYSTEM_INSTITUTION_IDS as DELETE_SCRIPT_IDS } from "../../../scripts/deleteInstitutionLogic.mjs";
import { NON_INSTITUTION_IDS } from "../../../scripts/renameInstitutionLogic.mjs";
import {
  SYSTEM_INSTITUTION_IDS as MARK_SCRIPT_IDS,
  parseMarkArgs,
  planSystemMarks,
} from "../../../scripts/markSystemInstitutionsLogic.mjs";
import rules from "../../../firestore.rules?raw";
import auditLogPage from "../../scenes/(dashboard)/admin/audit-log/index.tsx?raw";
import brandSettingsPage from "../../scenes/(dashboard)/brand-settings/index.tsx?raw";
import passwordRequestsPage from "../../scenes/(dashboard)/admin/password-requests/index.tsx?raw";
import createUserOptions from "../../hooks/useCreateUserOptions.ts?raw";
import institutionsTable from "../../components/superadmin/InstitutionsTable.tsx?raw";
import recentSignups from "../../components/superadmin/RecentSignups.tsx?raw";
import superAdminPage from "../../scenes/(dashboard)/super-admin/index.tsx?raw";
import scriptsReadme from "../../../scripts/README.md?raw";
import { flat } from "./sourceText";

// The documents in `institutions` that are not schools (ISSUES_AND_GAPS item 101). Two have no name, and the super
// admin's Audit Log crashed sorting on it. The school pickers now leave every system record out, known by its id or by
// `system: true`, and the rules refuse writes inside one.

// As the live list read them on 2026-12-26: three schools, the platform log and two nameless reserved records.
const RECORDS = [
  { id: "school10", name: "School 10" },
  { id: "_placeholder" },
  { id: "school2", name: "School 2" },
  { id: PLATFORM_INSTITUTION_ID, name: "Platform" },
  { id: "master" },
  { id: "abc", name: "Academy" },
];

describe("which records are system records", () => {
  it("knows them by id or by the system mark", () => {
    expect(isSystemInstitution({ id: "master" })).toBe(true);
    expect(isSystemInstitution({ id: "newSentinel", system: true })).toBe(true);
    expect(isSystemInstitution({ id: "school2", name: "School 2" })).toBe(
      false,
    );
    expect(
      isSystemInstitution({ id: "school2", name: "School 2", system: false }),
    ).toBe(false);
  });

  it("uses the same ids as the scripts and the rules", () => {
    const sorted = [...SYSTEM_INSTITUTION_IDS].sort();
    expect([...DELETE_SCRIPT_IDS].sort()).toEqual(sorted);
    expect([...NON_INSTITUTION_IDS].sort()).toEqual(sorted);
    expect([...MARK_SCRIPT_IDS].sort()).toEqual(sorted);
    const ruleList =
      /function isSystemInstitution\(institutionId\) \{\s*return institutionId in \[([^\]]*)\]/.exec(
        rules,
      );
    expect(ruleList).not.toBeNull();
    const ruleIds = ruleList![1]
      .split(",")
      .map((s) => s.trim().replace(/'/g, ""));
    expect(ruleIds.sort()).toEqual(sorted);
  });
});

describe("the school pickers", () => {
  it("list the schools only, in natural order, without throwing on a nameless record", () => {
    expect(schoolInstitutions(RECORDS)).toEqual([
      { id: "abc", name: "Academy" },
      { id: "school2", name: "School 2" },
      { id: "school10", name: "School 10" },
    ]);
  });

  it("leave out a record that only the system mark names, and show a nameless school by its id", () => {
    expect(
      schoolInstitutions([
        { id: "x", system: true },
        { id: "noName" },
        { id: "b", name: "B" },
      ]),
    ).toEqual([
      { id: "b", name: "B" },
      { id: "noName", name: "noName" },
    ]);
  });

  it("put the platform log first in the Audit Log, named Platform when it has no name", () => {
    expect(auditLogInstitutionOptions(RECORDS).map((o) => o.name)).toEqual([
      "Platform",
      "Academy",
      "School 2",
      "School 10",
    ]);
    expect(
      auditLogInstitutionOptions([{ id: PLATFORM_INSTITUTION_ID }]),
    ).toEqual([{ id: PLATFORM_INSTITUTION_ID, name: "Platform" }]);
    expect(auditLogInstitutionOptions([{ id: "a", name: "A" }])).toEqual([
      { id: "a", name: "A" },
    ]);
  });

  it("are what the four pages use", () => {
    expect(flat(auditLogPage)).toContain(
      flat("() => auditLogInstitutionOptions(allInstitutions.data ?? [])"),
    );
    expect(flat(auditLogPage)).not.toContain(
      flat("a.name.localeCompare(b.name)"),
    );
    expect(flat(auditLogPage)).toContain(
      flat("(allInstitutions.data ?? []).map((i) => [i.id, i.name || i.id])"),
    );
    expect(flat(brandSettingsPage)).toContain(
      flat("() => schoolInstitutions(allInstitutions.data ?? [])"),
    );
    expect(flat(createUserOptions)).toContain(
      flat("() => schoolInstitutions(allInstitutions.data ?? [])"),
    );
    expect(flat(passwordRequestsPage)).toContain(
      flat(
        "useMemo(() => schoolInstitutions(institutions.data ?? []), [institutions.data])",
      ),
    );
    expect(flat(passwordRequestsPage)).toContain(
      flat("map.set(i.id, i.name || i.id)"),
    );
  });
});

describe("the super admin dashboard", () => {
  it("takes the marked system records out of the institution counts", () => {
    expect(
      schoolCounts({ total: 7, active: 6 }, [
        { status: "active" },
        { status: "active" },
        {},
      ]),
    ).toEqual({ total: 4, active: 4 });
    expect(schoolCounts({ total: 7, active: 6 }, [])).toEqual({
      total: 7,
      active: 6,
    });
    expect(
      schoolCounts({ total: 1, active: 0 }, [{ status: "active" }, {}]),
    ).toEqual({ total: 0, active: 0 });
  });

  it("leaves the system records out of its table, recent sign-ups and counts", () => {
    expect(flat(institutionsTable)).toContain(
      flat(".filter((inst) => !isSystemInstitution(inst))"),
    );
    expect(flat(recentSignups)).toContain(
      flat(
        ".filter((d) => !isSystemInstitution({ id: d.id, ...(d.data() as InstitutionDocument) }))",
      ),
    );
    expect(flat(superAdminPage)).toContain(
      flat(
        'getDocs(query(collection(db, "institutions"), where("system", "==", true)))',
      ),
    );
    expect(flat(superAdminPage)).toContain(
      flat("institutions: schools.total,"),
    );
    expect(flat(superAdminPage)).toContain(
      flat("activeInstitutions: schools.active,"),
    );
  });
});

describe("the rules guard", () => {
  it("covers user creates, school data and the records themselves", () => {
    const r = flat(rules);
    expect(r).toContain(
      flat(
        "allow create: if (isSuperAdmin() && !isSystemInstitution(request.resource.data.get('institutionId', '')))",
      ),
    );
    expect(r).toContain(
      flat(
        "return request.resource.data.institutionId == institutionId && !isSystemInstitution(institutionId);",
      ),
    );
    expect(r).toContain(
      flat(
        "return (isSuperAdmin() && !isSystemInstitution(request.resource.data.get('institutionId', ''))) || request.resource.data.institutionId == myInstitutionId();",
      ),
    );
    expect(r).toContain(
      flat(
        "allow delete: if isSuperAdmin() && !isSystemInstitution(institutionId);",
      ),
    );
  });
});

describe("scripts/mark-system-institutions.mjs", () => {
  it("is a dry run unless --live", () => {
    expect(parseMarkArgs([])).toEqual({ opts: { keyPath: null, live: false } });
    expect(parseMarkArgs(["--key=k.json", "--live"])).toEqual({
      opts: { keyPath: "k.json", live: true },
    });
    expect(parseMarkArgs(["--help"])).toEqual({ help: true });
    expect(parseMarkArgs(["--apply"])).toEqual({
      error: "Unrecognized argument: --apply",
    });
  });

  it("marks a record without the mark, leaves a marked one and never creates a missing one", () => {
    const records = new Map<string, { system?: unknown }>([
      ["_placeholder", { _placeholder: true } as { system?: unknown }],
      ["_platform", { system: true }],
    ]);
    expect(
      planSystemMarks(["_placeholder", "_platform", "master"], records),
    ).toEqual([
      { id: "_placeholder", action: "mark" },
      { id: "_platform", action: "already" },
      { id: "master", action: "missing" },
    ]);
  });

  it("is listed in the scripts README", () => {
    expect(scriptsReadme).toContain("`mark-system-institutions.mjs`");
  });
});
