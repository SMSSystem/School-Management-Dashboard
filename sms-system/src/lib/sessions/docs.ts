import type { SessionChange, SubjectEnd } from "./types";

// Reading the `sessionChanges` collection (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, section 5): one
// collection holds both the changes (`sc_…`) and the subject-end docs (`se_…`, kind "end"). No Firebase import.

const CHANGE_KINDS: ReadonlySet<string> = new Set([
  "postponed",
  "cancelled",
  "added",
]);

/** Splits the collection's docs into session changes and subject ends; a doc of any other kind is dropped. */
export function splitSessionDocs(
  docs: { id: string; data: Record<string, unknown> }[],
): { changes: SessionChange[]; ends: SubjectEnd[] } {
  const changes: SessionChange[] = [];
  const ends: SubjectEnd[] = [];
  for (const { id, data } of docs) {
    if (data.kind === "end")
      ends.push({ ...(data as Omit<SubjectEnd, "id">), id });
    else if (CHANGE_KINDS.has(data.kind as string))
      changes.push({ ...(data as Omit<SessionChange, "id">), id });
  }
  return { changes, ends };
}
