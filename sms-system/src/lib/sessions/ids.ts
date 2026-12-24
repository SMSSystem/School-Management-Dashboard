// The fixed ids of the `sessionChanges` collection (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, sections 5.1
// and 5.2), shaped like the registers' (`sa_…`) so the rules can check an id against its fields. Firestore's own ids
// contain no underscore. No Firebase import.

/** A postponed or cancelled session: one doc per original date, so one session can't be changed twice. */
export function changeId(
  subjectId: string,
  classId: string,
  originalDate: string,
): string {
  return `sc_${subjectId}_${classId}_${originalDate}`;
}

/** An added session: its date is fixed by the id, so moving it deletes the doc and creates another. */
export function addedChangeId(
  subjectId: string,
  classId: string,
  newDate: string,
): string {
  return `sc_${subjectId}_${classId}_add_${newDate}`;
}

/** A subject's latest session for one class past its custom block's end. */
export function subjectEndId(
  subjectId: string,
  classId: string,
  termId: string,
): string {
  return `se_${subjectId}_${classId}_${termId}`;
}
