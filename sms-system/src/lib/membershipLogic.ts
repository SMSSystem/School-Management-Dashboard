import type { Role } from "./firebase";

// Membership records in the Realtime Database: members/{uid} = { institutionId, admin? }. The database rules read them to
// check that an account belongs to the school whose large files it reads or writes (they cannot read Firestore). They hold
// membership only, no roles: `admin` lets an account write its own school's records. See database.rules.json and
// docs/miscellaneous-specs/LARGE_ATTACHMENTS_RTDB_SPEC.md (D12).

export interface MemberRecord {
  institutionId: string;
  admin?: true;
}

/** The platform administrators' institutionId (users/{uid}.institutionId), which the records keep as is. */
const ALL_INSTITUTIONS = "*";

export const memberPath = (uid: string): string => `members/${uid}`;

/** A record; `admin` is left out rather than false, which the rules refuse. */
export function memberRecord(
  institutionId: string,
  admin: boolean,
): MemberRecord {
  return admin ? { institutionId, admin: true } : { institutionId };
}

/** Roles whose record carries the admin flag: they create, deactivate and delete accounts. */
export const isMemberAdminRole = (
  role: Role | string | null | undefined,
): boolean => role === "institution_admin" || role === "super_admin";

/** The record an account with this role and institution should have. */
export function memberRecordFor(
  role: Role | string,
  institutionId: string,
): MemberRecord {
  return memberRecord(
    role === "super_admin" ? ALL_INSTITUTIONS : institutionId,
    isMemberAdminRole(role),
  );
}
