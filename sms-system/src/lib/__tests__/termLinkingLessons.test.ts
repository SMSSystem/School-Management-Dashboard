import { describe, expect, it } from "vitest";
import type { SubjectDoc } from "@/lib/gradebookLogic";
import { visibleSubjectsFor } from "@/lib/gradebookLogic";
import { groupSubjectsFor } from "@/lib/groupSets/scope";

// Linked Term, Subject and Class menus, PR 2c (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL19–TL22): the Lesson Plans list,
// Possibly Outdated Plans, the Lesson Plan editor, the Import Gradebook step, and the Gradebook and Student Groups.

const ids = (o: { id: string }[]) => o.map((x) => x.id);

describe("Gradebook and Student Groups use subjectCoversClass", () => {
  const older = { id: "old", name: "Old", teacherIds: ["u1"] } as SubjectDoc;
  const scoped = {
    id: "s",
    name: "S",
    classScope: "class",
    classIds: [],
    teacherIds: ["u1"],
  } as unknown as SubjectDoc;

  it("treats a subject with no classScope as whole-institution and an empty class list as none (TL5, TL6)", () => {
    const shown = visibleSubjectsFor({
      subjects: [older, scoped],
      selectedClassId: "5a",
      role: "institution_admin",
      uid: "a",
    });
    expect(ids(shown)).toEqual(["old"]);
    const user = {
      role: "institution_admin" as const,
      uid: "a",
      departmentId: null,
    };
    expect(ids(groupSubjectsFor([older, scoped], "5a", user))).toEqual(["old"]);
  });
});
