import type { RegistrationDirectoryEntry } from "@/types/registration";

// Which programmes the public registration list keeps after a time block is deleted (ISSUES_AND_GAPS item 97,
// lib/registrationDirectorySync.ts). No Firebase import, for the tests.

type OpenTimeBlock = NonNullable<
  RegistrationDirectoryEntry["openTimeBlocks"]
>[number];

/** The list without the deleted block's year, or null when nothing should be written. Pure, for the tests. */
export function blocksWithout(
  entry: Partial<RegistrationDirectoryEntry> | undefined,
  yearId: string,
): OpenTimeBlock[] | null {
  if (!entry || entry.acceptingRegistrations !== true) return null;
  const list = entry.openTimeBlocks ?? [];
  const next = list.filter((b) => b.academicYearId !== yearId);
  if (next.length === list.length || next.length === 0) return null;
  return next;
}
