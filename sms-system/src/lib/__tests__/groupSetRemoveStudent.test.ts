import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import { viewWithout } from "../groupSets/removeStudent";
import executorSource from "../deleteUserExecutor.ts?raw";
import { flat } from "./sourceText";
import removeSource from "../groupSets/removeStudent.ts?raw";

// Deleting a student takes them out of their group sets (GROUP_WORK_SPEC.md section 12, PR W1a).

describe("removing a deleted student from group sets", () => {
  it("drops the student, their name and their parents from the group's view, keeping the rest in order", () => {
    expect(
      viewWithout(
        {
          name: "Red",
          memberIds: ["s1", "s2", "s3"],
          memberNames: ["Ann", "Ben", "Cal"],
          parentIds: ["p1", "p2"],
        },
        "s2",
        ["p2"],
      ),
    ).toEqual({
      name: "Red",
      memberIds: ["s1", "s3"],
      memberNames: ["Ann", "Cal"],
      parentIds: ["p1"],
    });
  });

  it("trusts the set over an out-of-date view for who is left, keeping the names the view has", () => {
    expect(
      viewWithout(
        {
          name: "Red",
          memberIds: ["s1", "s2", "moved"],
          memberNames: ["Ann", "Ben", "Mo"],
          parentIds: [],
        },
        "s2",
        [],
        ["s1", "late"],
      ),
    ).toEqual({
      name: "Red",
      memberIds: ["s1", "late"],
      memberNames: ["Ann", ""],
      parentIds: [],
    });
    // The other members' views are rewritten from the set's memberGroup, which the rules check them against.
    const src = flat(removeSource);
    expect(src).toContain(flat("write: stillIn.map((id) =>"));
    expect(src).toContain(
      flat(".filter(([uid, g]) => g === groupId && uid !== p.uid)"),
    );
  });

  it("counts the sets in the delete dialog and takes the student out before the account goes", () => {
    const src = flat(executorSource);
    expect(src).toContain(flat("findStudentGroupSets(institutionId, uid)"));
    expect(src).toContain(flat("label: 'group sets'"));
    expect(src.indexOf(flat("removeStudentFromGroupSets("))).toBeLessThan(
      src.indexOf(flat("last.delete(doc(db, 'users', p.uid));")),
    );
  });
});
