import { sortByNameNatural } from "@/lib/sortByName";

// Documents in `institutions` that are not schools (LOGIN_ARCHITECTURE.md §6): `_platform` holds the super admin's
// platform-wide audit log, and `_placeholder` and `master` are reserved slots with no name. The scripts keep the
// same list (SYSTEM_INSTITUTION_IDS in scripts/deleteInstitutionLogic.mjs, NON_INSTITUTION_IDS in
// scripts/renameInstitutionLogic.mjs) and firestore.rules has it in isSystemInstitution(); a test keeps them equal.
// scripts/mark-system-institutions.mjs also sets `system: true` on each. A record is treated as a system record
// when either says so, so a missing mark or a new id in one place still keeps it out of the school pickers.
export const SYSTEM_INSTITUTION_IDS: readonly string[] = [
  "_placeholder",
  "_platform",
  "master",
];

/** The platform-wide audit log's record; the Audit Log lists it first, as "Platform". */
export const PLATFORM_INSTITUTION_ID = "_platform";

/** What the school pickers need from an `institutions` document. A system record may have no name. */
export type InstitutionRecord = { id: string; name?: string; system?: boolean };

export type InstitutionOption = { id: string; name: string };

export function isSystemInstitution(record: InstitutionRecord): boolean {
  return record.system === true || SYSTEM_INSTITUTION_IDS.includes(record.id);
}

/** The schools only, as picker options in natural order of their name (the id when a name is missing). */
export function schoolInstitutions(
  records: readonly InstitutionRecord[],
): InstitutionOption[] {
  const schools = records
    .filter((r) => !isSystemInstitution(r))
    .map((r) => ({ id: r.id, name: r.name || r.id }));
  return sortByNameNatural(schools, (s) => s.name);
}

/** The super admin dashboard's head counts with the marked system records taken out. The counts come from
 *  getCountFromServer over the whole collection, so a record without the mark is still counted. */
export function schoolCounts(
  counts: { total: number; active: number },
  systemRecords: readonly { status?: string }[],
): { total: number; active: number } {
  const active = systemRecords.filter((r) => r.status === "active").length;
  return {
    total: Math.max(0, counts.total - systemRecords.length),
    active: Math.max(0, counts.active - active),
  };
}

/** The Audit Log's institution picker: the platform log first, then the schools. */
export function auditLogInstitutionOptions(
  records: readonly InstitutionRecord[],
): InstitutionOption[] {
  const platform = records.find((r) => r.id === PLATFORM_INSTITUTION_ID);
  const first = platform
    ? [{ id: platform.id, name: platform.name || "Platform" }]
    : [];
  return [...first, ...schoolInstitutions(records)];
}
