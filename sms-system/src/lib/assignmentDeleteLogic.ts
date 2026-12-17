// The pure half of deleting an assignment: what the confirmation says. No Firebase import, so it is unit-tested
// directly; assignmentDelete.ts does the reads and writes.

/** What the confirmation counts: the students' submissions that go with the assignment, and the grades that stay. */
export type AssignmentDeleteCounts = {
  submissions: number;
  results: number;
  groups?: number;
};

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** The dialog's sentence about what goes with the assignment, and what stays. */
export function assignmentDeleteWarning(c: AssignmentDeleteCounts): string {
  const groups = c.groups ?? 0;
  const work = [
    ...(c.submissions > 0
      ? [plural(c.submissions, "student's submission", "students' submissions")]
      : []),
    // A group's work counts once (GROUP_WORK_SPEC.md GW22, PR W2b1).
    ...(groups > 0
      ? [plural(groups, "group's submission", "groups' submissions")]
      : []),
  ];
  const goes =
    work.length > 0
      ? `${work.join(" and ")}, with every attempt and file, will be deleted too.`
      : "No student has submitted work for it.";
  const stays =
    c.results > 0
      ? ` ${plural(c.results, "grade")} already given ${c.results === 1 ? "stays" : "stay"} in Results and the gradebook.`
      : "";
  return `${goes}${stays}`;
}
