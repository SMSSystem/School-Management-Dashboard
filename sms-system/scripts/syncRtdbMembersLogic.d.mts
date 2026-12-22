export interface MemberRecord {
  institutionId: string;
  admin?: true;
}
export interface UserFields {
  role?: unknown;
  institutionId?: unknown;
  status?: unknown;
}
export interface MemberPlan {
  write: Record<string, MemberRecord>;
  remove: string[];
  unchanged: number;
}
export interface SyncOpts {
  keyPath: string | null;
  project: string | null;
  apply: boolean;
  institutionId: string | null;
  maxReads: number;
  databaseUrl: string | null;
}
export const DEFAULT_MAX_READS: number;
export function wantedRecord(
  user: UserFields | null | undefined,
): MemberRecord | null;
export function memberPlan(args: {
  users: Map<string, UserFields>;
  members: Record<string, MemberRecord>;
  complete: boolean;
}): MemberPlan;
export function planUpdates(
  plan: MemberPlan,
  size?: number,
): Record<string, MemberRecord | null>[];
export function parseSyncArgs(
  argv: string[],
): { opts: SyncOpts } | { help: true } | { error: string };
export function readGuard(count: number, maxReads: number): string | null;
