import { describe, expect, it } from "vitest";
import { childrenInAssignment } from "../assignmentDetailLogic";
import hookSource from "../../hooks/useAssignmentParticipants.ts?raw";
import sectionSource from "../../scenes/(dashboard)/list/assignments/[id]/ParentSubmissionSection.tsx?raw";
import { flat } from "./sourceText";

// A parent's children on an assignment's page (GROUP_WORK_SPEC.md section 17, item 2): in the class at home or as an
// extra class, taking the subject there, the same rule as the parents' Assignments list.

const kid = (id: string, name: string, data: Record<string, unknown>) => ({
  id,
  data: { name, ...data },
});

describe("childrenInAssignment", () => {
  it("finds a child whose home class it is", () => {
    const docs = [kid("a", "Ann", { classId: "c1", classIds: ["c1"] })];
    expect(childrenInAssignment(docs, "c1", "math").map((c) => c.uid)).toEqual([
      "a",
    ]);
  });

  it("finds a child in the class as an extra class who takes the subject", () => {
    const docs = [
      kid("b", "Ben", {
        classId: "c2",
        classIds: ["c2", "c1"],
        classSubjects: { c1: ["math"] },
      }),
    ];
    expect(childrenInAssignment(docs, "c1", "math").map((c) => c.uid)).toEqual([
      "b",
    ]);
  });

  it("leaves out an extra-class child who doesn't take the subject there, and a child not in the class", () => {
    const docs = [
      kid("b", "Ben", {
        classId: "c2",
        classIds: ["c2", "c1"],
        classSubjects: { c1: ["art"] },
      }),
      kid("c", "Cat", { classId: "c3", classIds: ["c3"] }),
    ];
    expect(childrenInAssignment(docs, "c1", "math")).toEqual([]);
  });

  it("returns every sibling on the assignment, by name", () => {
    const docs = [
      kid("z", "Zoe", { classId: "c1", classIds: ["c1"] }),
      kid("b", "Ben", { classId: "c2", classIds: ["c2", "c1"] }),
    ];
    expect(childrenInAssignment(docs, "c1", "math").map((c) => c.name)).toEqual(
      ["Ben", "Zoe"],
    );
  });

  it("keeps every child in the class when the assignment has no subject", () => {
    const docs = [
      kid("b", "Ben", {
        classId: "c2",
        classIds: ["c2", "c1"],
        classSubjects: { c1: ["art"] },
      }),
    ];
    expect(
      childrenInAssignment(docs, "c1", undefined).map((c) => c.uid),
    ).toEqual(["b"]);
  });
});

describe("the assignment page's parent lookup", () => {
  it("uses the shared rule, not the home class alone", () => {
    const src = flat(hookSource);
    expect(src).toContain(
      flat(
        "setKids(childrenInAssignment(docs, assignment.classId, assignment.subjectId));",
      ),
    );
    expect(src).not.toContain(
      flat("snap.data()?.classId === assignment.classId"),
    );
  });

  it("says Loading… until the children are known, not that none was found", () => {
    const src = flat(sectionSource);
    const loading = src.indexOf(
      flat(
        '{loading ? (<p className="text-sm text-gray-400 italic">Loading…</p>',
      ),
    );
    expect(loading).toBeGreaterThan(-1);
    expect(loading).toBeLessThan(
      src.indexOf(flat("No linked child found in this assignment's class.")),
    );
    expect(flat(hookSource)).toContain(
      flat(
        'const childrenLoading = role === "parent" && (linkedLoading || !assignment || kidsFor !== kidsKey);',
      ),
    );
  });
});
