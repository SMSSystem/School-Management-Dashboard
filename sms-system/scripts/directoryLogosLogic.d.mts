export interface InstitutionLogoFields {
  id: string;
  name?: unknown;
  logoUrl?: unknown;
}
export interface DirectoryEntryFields {
  name?: string;
  logoSource?: string | null;
}
export interface PlannedLogo {
  id: string;
  name: string;
  logoUrl: string | null;
}
export interface DirectoryLogosPlan {
  create: PlannedLogo[];
  update: PlannedLogo[];
  missing: { id: string; name: string }[];
  unchanged: number;
  skipped: { id: string; reason: string }[];
  unusedCreates: { id: string; reason: string }[];
}
export interface BackfillOpts {
  keyPath: string | null;
  project: string | null;
  apply: boolean;
  institutionId: string | null;
  maxReads: number;
  create: string[];
}
export const DIRECTORY_LOGO_PX: number;
export const DIRECTORY_LOGO_QUALITY: number;
export const DEFAULT_MAX_READS: number;
export const NON_INSTITUTION_IDS: string[];
export const UPDATED_BY: string;
export function logoFingerprint(
  logoUrl: string | null | undefined,
): string | null;
export function parseDataUrl(
  url: unknown,
): { mime: string; bytes: Buffer } | null;
export function toDataUrl(mime: string, bytes: Uint8Array): string;
export function chooseCopy(
  original: string,
  copy: string | null | undefined,
): string;
export function planDirectoryLogos(args: {
  institutions: InstitutionLogoFields[];
  entries: Map<string, DirectoryEntryFields>;
  create?: string[];
}): DirectoryLogosPlan;
export function parseBackfillArgs(
  argv: string[],
): { opts: BackfillOpts } | { help: true } | { error: string };
export function readGuard(count: number, maxReads: number): string | null;
