import { describe, expect, it } from "vitest";
import { menuSections } from "../sidebarNav";
import {
  canEditStudentGroups,
  canOpenStudentGroups,
} from "../roleCapabilities";
import {
  groupClassesFor,
  groupSubjectsFor,
  managesSubject,
  type ScopeUser,
} from "../groupSets/scope";
import routesSource from "../../routes/academicRoutes.tsx?raw";
import lazySource from "../../routes/lazyPages.ts?raw";
import checkListSource from "../../components/forms/NameCheckList.tsx?raw";
import { flat } from "./sourceText";
import type { Role } from "@/types/people";

// The Student Groups page (GROUP_WORK_SPEC.md sections 3 and 7, PR W1a): who opens it, where it sits in the sidebar,
// and which classes and subjects each role may pick (the same people firestore.rules lets manage a set).

const ROLES: Role[] = [
  "super_admin",
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
  "spectator",
  "student",
  "parent",
];

const subjects = [
  {
    id: "maths",
    name: "Maths",
    classScope: "class",
    classIds: ["c1"],
    teacherIds: ["t1"],
    departmentId: "d1",
  },
  {
    id: "art",
    name: "Art",
    classScope: "class",
    classIds: ["c2"],
    teacherIds: ["t2"],
    departmentId: "d2",
  },
  {
    id: "pe",
    name: "PE",
    classScope: "institution",
    teacherIds: ["t3"],
    departmentId: "d3",
  },
];
const classes = [
  { id: "c1", name: "1A", termId: "term1" },
  { id: "c2", name: "1B", termId: "term1" },
  { id: "c3", name: "1C", termId: "other" },
];
const termScope = { selectedTermId: "term1", terms: [], isCustomMode: true };
const user = (
  role: Role,
  uid = "x",
  departmentId: string | null = null,
): ScopeUser => ({ role, uid, departmentId });

describe("Student Groups page", () => {
  it("opens for staff and the spectator, and lets only staff edit; never super_admin, students or parents", () => {
    expect(ROLES.filter(canOpenStudentGroups)).toEqual([
      "institution_admin",
      "senior_teacher",
      "regular_teacher",
      "spectator",
    ]);
    expect(ROLES.filter(canEditStudentGroups)).toEqual([
      "institution_admin",
      "senior_teacher",
      "regular_teacher",
    ]);
  });

  it("sits after Assignments in ASSESSMENT, for the same roles as the route", () => {
    const assessment = menuSections.find((s) => s.title === "ASSESSMENT");
    const labels = assessment?.items.map((i) => i.label) ?? [];
    expect(labels.indexOf("Student Groups")).toBe(
      labels.indexOf("Assignments") + 1,
    );
    const item = assessment?.items.find((i) => i.label === "Student Groups");
    expect(item?.href).toBe("/dashboard/list/student-groups");
    expect([...(item?.visible ?? [])].sort()).toEqual(
      ROLES.filter(canOpenStudentGroups).sort(),
    );
  });

  it("gates both routes and loads both pages lazily", () => {
    const routes = flat(routesSource);
    expect(routes).toContain(
      flat(
        'path="/dashboard/list/student-groups" element={canOpenStudentGroups(role) ? <StudentGroupsPage />',
      ),
    );
    expect(routes).toContain(
      flat(
        'path="/dashboard/list/student-groups/:setId" element={canOpenStudentGroups(role) ? <GroupSetEditorPage />',
      ),
    );
    expect(flat(lazySource)).toContain(
      flat('"/dashboard/list/student-groups": load.StudentGroupsPage,'),
    );
  });

  it("names NameCheckList's list `items`, since it holds any named record (spec section 14)", () => {
    expect(checkListSource).toContain("items: { id: string; name: string }[];");
    expect(checkListSource).not.toContain("classes:");
    expect(checkListSource).not.toContain("classes.");
  });
});

describe("Student Groups scope", () => {
  it("lets admins manage every subject, a teacher their own and a senior teacher their department's and their own", () => {
    const managed = (u: ScopeUser) =>
      subjects.filter((s) => managesSubject(s, u)).map((s) => s.id);
    expect(managed(user("institution_admin"))).toEqual(["maths", "art", "pe"]);
    expect(managed(user("regular_teacher", "t1"))).toEqual(["maths"]);
    expect(managed(user("senior_teacher", "t3", "d2"))).toEqual(["art", "pe"]);
    expect(managed(user("senior_teacher", "nobody", null))).toEqual([]);
    expect(managed(user("spectator"))).toEqual([]);
  });

  it("offers the term's classes that have a subject the person may open", () => {
    expect(
      groupClassesFor(
        classes,
        subjects,
        user("regular_teacher", "t2"),
        termScope,
      ).map((c) => c.id),
    ).toEqual(["c2"]);
    // A subject for the whole institution opens every class of the term.
    expect(
      groupClassesFor(
        classes,
        subjects,
        user("regular_teacher", "t3"),
        termScope,
      ).map((c) => c.id),
    ).toEqual(["c1", "c2"]);
    expect(
      groupClassesFor(classes, subjects, user("spectator"), termScope).map(
        (c) => c.id,
      ),
    ).toEqual(["c1", "c2"]);
  });

  it("offers the class's subjects the person may open, and none before a class is chosen", () => {
    expect(
      groupSubjectsFor(subjects, "c1", user("institution_admin")).map(
        (s) => s.id,
      ),
    ).toEqual(["maths", "pe"]);
    expect(
      groupSubjectsFor(subjects, "c1", user("regular_teacher", "t2")),
    ).toEqual([]);
    expect(
      groupSubjectsFor(subjects, "c1", user("spectator")).map((s) => s.id),
    ).toEqual(["maths", "pe"]);
    expect(groupSubjectsFor(subjects, "", user("institution_admin"))).toEqual(
      [],
    );
  });
});
