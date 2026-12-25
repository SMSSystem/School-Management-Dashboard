// The Class form's words for a class moved to another term (SC29; useClassTermChange.ts). No Firebase import, so node
// tests can read them.

export function classTermWarning(count: number): string {
  return `This class has ${count} session ${count === 1 ? "change" : "changes"} in its old term; saving deletes them.`;
}

export const CLASS_TERM_CLEAN_UP_FAILED =
  "The class is saved, but its old term's session changes or assignment dates could not all be updated. Save again to finish.";
