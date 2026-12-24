import { describe, expect, it } from "vitest";
import {
  menuSections,
  STUDENT_TEMPORARILY_HIDDEN,
  TEACHER_TEMPORARILY_HIDDEN,
  type MenuBadge,
  type MenuSection,
} from "../sidebarNav";
import {
  findActiveSectionTitle,
  groupNeedsAttention,
  isGroupCollapsible,
  isItemActive,
  visibleItems,
} from "../sidebarNavHelpers";

const labelsOf = (title: string) =>
  menuSections.find((s) => s.title === title)?.items.map((i) => i.label);

const itemOf = (label: string) =>
  menuSections.flatMap((s) => s.items).find((i) => i.label === label);

const sectionOf = (title: string): MenuSection =>
  menuSections.find((s) => s.title === title)!;

const visibleLabels = (role: string | null, title: string) =>
  visibleItems(sectionOf(title), role).map((i) => i.label);

describe("sidebar membership", () => {
  // Grouped by task, daily work first (SIDEBAR_REGROUP_BY_TASK_SPEC.md, 2026-12-05).
  it("keeps the group order", () => {
    expect(menuSections.map((s) => s.title)).toEqual([
      "",
      "PEOPLE",
      "ATTENDANCE",
      "TIMETABLE",
      "TEACHING",
      "ASSESSMENT",
      "OUTCOMES",
      "CONDUCT",
      "REPORTS",
      "COLLECTIVES",
      "ADMISSIONS",
      "ADMINISTRATION",
      "SYSTEM",
      "OTHER",
    ]);
  });

  it("uses single-word titles, since they also key saved state and DOM ids", () => {
    for (const { title } of menuSections) expect(title).toMatch(/^[A-Z]*$/);
  });

  it("puts the right items in each group, in order", () => {
    expect(labelsOf("")).toEqual(["Home"]);
    expect(labelsOf("PEOPLE")).toEqual(["Create Account", "Teachers", "Students", "Parents", "Spectators"]);
    expect(labelsOf("ATTENDANCE")).toEqual([
      "General Register",
      "Summary Register",
      "Subject Register",
      "My Attendance",
      "Child Attendance",
    ]);
    expect(labelsOf("TIMETABLE")).toEqual(["Schedule"]);
    expect(labelsOf("TEACHING")).toEqual(["Subjects", "Lesson Plans", "Lesson Notes"]);
    expect(labelsOf("ASSESSMENT")).toEqual(["Exams", "Assignments", "Student Groups", "Rubrics"]);
    expect(labelsOf("OUTCOMES")).toEqual(["Gradebook", "Results", "Grade Tracking"]);
    expect(labelsOf("CONDUCT")).toEqual(["Feedback", "Disciplinary Action"]);
    expect(labelsOf("REPORTS")).toEqual([
      "Report Card Comments",
      "Report Cards",
      "Progress Reports",
      "Report Builder",
    ]);
    expect(labelsOf("COLLECTIVES")).toEqual(["Departments", "Classes", "Houses"]);
    expect(labelsOf("ADMISSIONS")).toEqual(["Registrations"]);
    expect(labelsOf("ADMINISTRATION")).toEqual([
      "Academic Calendar",
      "Terms",
      "Backfill Classes",
      "Audit Log",
      "Password Requests",
    ]);
    expect(labelsOf("SYSTEM")).toEqual(["Import Data", "Rebuild Summaries"]);
    expect(labelsOf("OTHER")).toEqual(["User Profile", "Brand Settings", "Institution Profile", "Institution Info"]);
  });

  it("lists every item once, with no duplicate labels", () => {
    const labels = menuSections.flatMap((s) => s.items.map((i) => i.label));
    expect(labels).toHaveLength(43);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("names the lesson notes item Lesson Notes, keeping its link and tour id", () => {
    const item = itemOf("Lesson Notes");
    expect(item?.href).toBe("/dashboard/list/lesson-notes");
    expect(item?.id).toBe("tour-sidebar-nav-lesson-notes");
    expect(itemOf("Lessons")).toBeUndefined();
  });

  // The hides, the attention dots and React keys go by id, so every item needs its own.
  it("gives every item a unique id", () => {
    const ids = menuSections.flatMap((s) => s.items.map((i) => i.id));
    expect(ids).toHaveLength(43);
    expect(ids.every((id) => id.startsWith("tour-sidebar-nav-"))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("hides only items that exist, by id", () => {
    const ids = new Set(menuSections.flatMap((s) => s.items.map((i) => i.id)));
    for (const id of [...STUDENT_TEMPORARILY_HIDDEN, ...TEACHER_TEMPORARILY_HIDDEN]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("puts the badges on Lesson Plans and Institution Profile only", () => {
    const badged = menuSections
      .flatMap((s) => s.items)
      .filter((i) => i.badge)
      .map((i) => [i.label, i.badge]);
    expect(badged).toEqual([
      ["Lesson Plans", "lessonPlanReviews"],
      ["Institution Profile", "profileIncomplete"],
    ]);
  });

  // findActiveSectionTitle takes the first group holding the route, so a link that is a
  // segment-prefix of a link in another group would open the wrong group.
  it("has no link that is a segment-prefix of a link in another group", () => {
    const titled = menuSections.filter((s) => s.title);
    for (const a of titled)
      for (const b of titled)
        if (a !== b)
          for (const x of a.items)
            for (const y of b.items)
              expect(isItemActive(x.href, y.href), `${x.label} / ${y.label}`).toBe(
                x.href === y.href,
              );
  });
});

describe("relocated items keep their href, visibility and id", () => {
  const ADMINS = ["super_admin", "institution_admin"];
  const ADMINS_AND_SPECTATOR = [...ADMINS, "spectator"];
  const expected: [string, string, string[], string][] = [
    [
      "Registrations",
      "/dashboard/registrations",
      ADMINS_AND_SPECTATOR,
      "tour-sidebar-nav-registrations",
    ],
    [
      "Report Card Comments",
      "/dashboard/report-card-comments",
      ["institution_admin", "spectator"],
      "tour-sidebar-nav-report-card-comments",
    ],
    [
      "Report Cards",
      "/dashboard/report-cards",
      [
        "super_admin",
        "institution_admin",
        "spectator",
        "senior_teacher",
        "regular_teacher",
        "student",
        "parent",
      ],
      "tour-sidebar-nav-report-cards",
    ],
    [
      "Progress Reports",
      "/dashboard/progress-reports",
      [
        "super_admin",
        "institution_admin",
        "spectator",
        "senior_teacher",
        "regular_teacher",
        "student",
        "parent",
      ],
      "tour-sidebar-nav-progress-reports",
    ],
    [
      "Report Builder",
      "/dashboard/reports/builder",
      [...ADMINS_AND_SPECTATOR, "senior_teacher"],
      "tour-sidebar-nav-report-builder",
    ],
    // Write-only tools: a spectator never sees these four.
    [
      "Import Data",
      "/dashboard/import",
      [...ADMINS, "senior_teacher", "regular_teacher"],
      "tour-sidebar-nav-import",
    ],
    [
      "Academic Calendar",
      "/dashboard/academic-calendar",
      ["institution_admin", "spectator"],
      "tour-sidebar-nav-academic-calendar",
    ],
    [
      "Backfill Classes",
      "/dashboard/admin/backfill-student-classes",
      ADMINS,
      "tour-sidebar-nav-backfill-classes",
    ],
    [
      "Rebuild Summaries",
      "/dashboard/admin/rebuild-attendance-summaries",
      ["institution_admin"],
      "tour-sidebar-nav-rebuild-summaries",
    ],
    [
      "Audit Log",
      "/dashboard/admin/audit-log",
      ADMINS_AND_SPECTATOR,
      "tour-sidebar-nav-audit-log",
    ],
    [
      "Password Requests",
      "/dashboard/admin/password-requests",
      ADMINS_AND_SPECTATOR,
      "tour-sidebar-nav-password-requests",
    ],
  ];

  it.each(expected)("%s", (label, href, visible, id) => {
    const item = itemOf(label);
    expect(item?.href).toBe(href);
    expect(item?.visible).toEqual(visible);
    expect(item?.id).toBe(id);
  });
});

describe("role visibility after the regroup", () => {
  it("hides the temporary student items, so a student has no REPORTS group", () => {
    for (const id of STUDENT_TEMPORARILY_HIDDEN) {
      const group = menuSections.find((s) => s.items.some((i) => i.id === id))!;
      const item = group.items.find((i) => i.id === id)!;
      expect(visibleLabels("student", group.title)).not.toContain(item.label);
    }
    expect(visibleLabels("student", "REPORTS")).toEqual([]);
    expect(visibleLabels("student", "ATTENDANCE")).toEqual(["My Attendance"]);
  });

  it("hides Teachers and Parents from both teacher roles only", () => {
    expect([...TEACHER_TEMPORARILY_HIDDEN].sort()).toEqual([
      "tour-sidebar-nav-parents",
      "tour-sidebar-nav-teachers",
    ]);
    for (const role of ["senior_teacher", "regular_teacher"]) {
      expect(visibleLabels(role, "PEOPLE")).toEqual(["Students"]);
    }
    for (const role of ["super_admin", "institution_admin", "spectator"]) {
      expect(visibleLabels(role, "PEOPLE")).toEqual(
        expect.arrayContaining(["Teachers", "Students", "Parents"]),
      );
    }
  });

  it("gives a teacher only Import Data under SYSTEM, and no ADMINISTRATION", () => {
    for (const role of ["senior_teacher", "regular_teacher"]) {
      expect(visibleLabels(role, "SYSTEM")).toEqual(["Import Data"]);
      expect(visibleLabels(role, "ADMINISTRATION")).toEqual([]);
    }
  });

  it("gives an institution_admin all five ADMINISTRATION items", () => {
    expect(visibleLabels("institution_admin", "ADMINISTRATION")).toHaveLength(5);
  });

  it("puts a parent's Disciplinary Action under CONDUCT, apart from results and reports", () => {
    expect(visibleLabels("parent", "OUTCOMES")).toEqual(["Results"]);
    expect(visibleLabels("parent", "CONDUCT")).toEqual(["Disciplinary Action"]);
    expect(visibleLabels("parent", "REPORTS")).toEqual(["Report Cards", "Progress Reports"]);
  });

  it("shows an unknown or missing role nothing", () => {
    for (const s of menuSections) {
      expect(visibleLabels(null, s.title)).toEqual([]);
      expect(visibleLabels("visitor", s.title)).toEqual([]);
    }
  });
});

// The groups each role sees (empty groups are left out, as the sidebar hides them).
describe("what each role sees per group", () => {
  const seen = (role: string) =>
    Object.fromEntries(
      menuSections
        .filter((s) => s.title)
        .map((s) => [s.title, visibleLabels(role, s.title)] as const)
        .filter(([, labels]) => labels.length > 0),
    );
  const ATTENDANCE_STAFF = ["General Register", "Summary Register", "Subject Register"];
  const ALL_PEOPLE = ["Create Account", "Teachers", "Students", "Parents", "Spectators"];
  const ALL_REPORTS = ["Report Card Comments", "Report Cards", "Progress Reports", "Report Builder"];
  const teacher = {
    PEOPLE: ["Students"],
    TIMETABLE: ["Schedule"],
    TEACHING: ["Lesson Plans", "Lesson Notes"],
    ASSESSMENT: ["Exams", "Assignments", "Student Groups", "Rubrics"],
    OUTCOMES: ["Gradebook", "Results"],
    CONDUCT: ["Feedback", "Disciplinary Action"],
    COLLECTIVES: ["Classes"],
    SYSTEM: ["Import Data"],
    OTHER: ["User Profile", "Institution Info"],
  };
  const learner = {
    TIMETABLE: ["Schedule"],
    TEACHING: ["Lesson Notes"],
    ASSESSMENT: ["Exams", "Assignments"],
    OUTCOMES: ["Results"],
    OTHER: ["User Profile", "Institution Info"],
  };
  const table: Record<string, Record<string, string[]>> = {
    super_admin: {
      PEOPLE: ALL_PEOPLE,
      ATTENDANCE: ATTENDANCE_STAFF,
      TIMETABLE: ["Schedule"],
      TEACHING: ["Subjects"],
      ASSESSMENT: ["Exams", "Assignments"],
      OUTCOMES: ["Gradebook", "Results", "Grade Tracking"],
      CONDUCT: ["Feedback", "Disciplinary Action"],
      REPORTS: ["Report Cards", "Progress Reports", "Report Builder"],
      COLLECTIVES: ["Departments", "Classes"],
      ADMISSIONS: ["Registrations"],
      ADMINISTRATION: ["Terms", "Backfill Classes", "Audit Log", "Password Requests"],
      SYSTEM: ["Import Data"],
      OTHER: ["User Profile", "Brand Settings"],
    },
    institution_admin: {
      PEOPLE: ALL_PEOPLE,
      ATTENDANCE: ATTENDANCE_STAFF,
      TIMETABLE: ["Schedule"],
      TEACHING: ["Subjects", "Lesson Plans", "Lesson Notes"],
      ASSESSMENT: ["Exams", "Assignments", "Student Groups", "Rubrics"],
      OUTCOMES: ["Gradebook", "Results", "Grade Tracking"],
      CONDUCT: ["Feedback", "Disciplinary Action"],
      REPORTS: ALL_REPORTS,
      COLLECTIVES: ["Departments", "Classes", "Houses"],
      ADMISSIONS: ["Registrations"],
      ADMINISTRATION: ["Academic Calendar", "Terms", "Backfill Classes", "Audit Log", "Password Requests"],
      SYSTEM: ["Import Data", "Rebuild Summaries"],
      OTHER: ["User Profile", "Institution Profile"],
    },
    // Same as institution_admin minus the write-only tools (Create Account, Spectators,
    // Import Data, Backfill Classes, Rebuild Summaries), with Institution Info (the
    // read-only view) instead of Institution Profile (the editor).
    spectator: {
      PEOPLE: ["Teachers", "Students", "Parents"],
      ATTENDANCE: ATTENDANCE_STAFF,
      TIMETABLE: ["Schedule"],
      TEACHING: ["Subjects", "Lesson Plans", "Lesson Notes"],
      ASSESSMENT: ["Exams", "Assignments", "Student Groups", "Rubrics"],
      OUTCOMES: ["Gradebook", "Results", "Grade Tracking"],
      CONDUCT: ["Feedback", "Disciplinary Action"],
      REPORTS: ALL_REPORTS,
      COLLECTIVES: ["Departments", "Classes", "Houses"],
      ADMISSIONS: ["Registrations"],
      ADMINISTRATION: ["Academic Calendar", "Terms", "Audit Log", "Password Requests"],
      OTHER: ["User Profile", "Institution Info"],
    },
    senior_teacher: {
      ...teacher,
      ATTENDANCE: ["General Register", "Summary Register", "Subject Register"],
      REPORTS: ["Report Cards", "Progress Reports", "Report Builder"],
    },
    regular_teacher: {
      ...teacher,
      ATTENDANCE: ["Subject Register"],
      REPORTS: ["Report Cards", "Progress Reports"],
    },
    student: { ...learner, ATTENDANCE: ["My Attendance"] },
    parent: {
      ...learner,
      ATTENDANCE: ["Child Attendance"],
      CONDUCT: ["Disciplinary Action"],
      REPORTS: ["Report Cards", "Progress Reports"],
    },
  };

  it.each(Object.keys(table))("%s", (role) => {
    expect(seen(role)).toEqual(table[role]);
    expect(visibleLabels(role, "")).toEqual(["Home"]);
  });
});

describe("spectator mirrors the institution admin (SPECTATOR_ROLE_SPEC.md)", () => {
  const items = menuSections.flatMap((s) => s.items);
  // Write-only tools a spectator must never see, and the editor replaced by the
  // read-only Institution Info.
  const NEVER_FOR_SPECTATOR = [
    "Create Account",
    "Spectators",
    "Import Data",
    "Backfill Classes",
    "Rebuild Summaries",
  ];
  const REPLACED_BY_INFO = "Institution Profile";

  it("shows a spectator nothing an institution admin cannot see, except Institution Info", () => {
    for (const item of items) {
      if (
        item.visible.includes("spectator") &&
        item.label !== "Institution Info"
      ) {
        expect(item.visible, item.label).toContain("institution_admin");
      }
    }
  });

  it("shows a spectator every institution admin item except the write-only tools and the editor", () => {
    for (const item of items) {
      if (!item.visible.includes("institution_admin")) continue;
      if (
        NEVER_FOR_SPECTATOR.includes(item.label) ||
        item.label === REPLACED_BY_INFO
      )
        continue;
      expect(item.visible, item.label).toContain("spectator");
    }
  });

  it("never shows a spectator the four write-only tools or the profile editor", () => {
    for (const label of [
      ...NEVER_FOR_SPECTATOR,
      REPLACED_BY_INFO,
      "Brand Settings",
    ]) {
      expect(itemOf(label)?.visible, label).not.toContain("spectator");
    }
  });

  it("shows a spectator Institution Info, as teachers, students and parents see it", () => {
    expect(itemOf("Institution Info")?.visible).toContain("spectator");
  });

  it("gives a spectator four ADMINISTRATION items, and a collapsible group", () => {
    expect(visibleLabels("spectator", "ADMINISTRATION")).toHaveLength(4);
    expect(isGroupCollapsible(sectionOf("ADMINISTRATION"), "spectator")).toBe(
      true,
    );
  });

  it("does not flag Institution Profile as needing attention for a spectator", () => {
    expect(
      groupNeedsAttention(
        sectionOf("OTHER"),
        "spectator",
        new Set<MenuBadge>(["profileIncomplete"]),
      ),
    ).toBe(false);
  });
});

describe("isItemActive", () => {
  it("matches /dashboard exactly", () => {
    expect(isItemActive("/dashboard", "/dashboard")).toBe(true);
    expect(isItemActive("/dashboard", "/dashboard/list/students")).toBe(false);
  });

  it("matches a child route by path segment", () => {
    expect(
      isItemActive(
        "/dashboard/list/assignments",
        "/dashboard/list/assignments/abc",
      ),
    ).toBe(true);
  });

  it("does not match a mere string prefix", () => {
    expect(
      isItemActive(
        "/dashboard/list/students",
        "/dashboard/list/students-archive",
      ),
    ).toBe(false);
  });

  it("tolerates a trailing slash", () => {
    expect(
      isItemActive("/dashboard/list/students", "/dashboard/list/students/"),
    ).toBe(true);
  });
});

describe("isGroupCollapsible", () => {
  it("is true for a group with two or more visible items", () => {
    expect(isGroupCollapsible(sectionOf("PEOPLE"), "institution_admin")).toBe(
      true,
    );
    expect(
      isGroupCollapsible(sectionOf("ADMINISTRATION"), "institution_admin"),
    ).toBe(true);
    expect(isGroupCollapsible(sectionOf("TEACHING"), "regular_teacher")).toBe(true);
  });

  it("is false for a one-item group", () => {
    expect(isGroupCollapsible(sectionOf("SYSTEM"), "regular_teacher")).toBe(false);
    expect(isGroupCollapsible(sectionOf("TIMETABLE"), "institution_admin")).toBe(false);
    expect(isGroupCollapsible(sectionOf("TEACHING"), "student")).toBe(false);
    expect(isGroupCollapsible(sectionOf("CONDUCT"), "parent")).toBe(false);
    expect(isGroupCollapsible(sectionOf("ATTENDANCE"), "regular_teacher")).toBe(
      false,
    );
    expect(isGroupCollapsible(sectionOf("OUTCOMES"), "student")).toBe(false);
    expect(isGroupCollapsible(sectionOf("ATTENDANCE"), "parent")).toBe(false);
  });

  it("is false for the untitled Home section and for a role that sees none", () => {
    expect(isGroupCollapsible(sectionOf(""), "institution_admin")).toBe(false);
    expect(isGroupCollapsible(sectionOf("REPORTS"), "student")).toBe(false);
  });
});

describe("groupNeedsAttention", () => {
  const flagged = new Set<MenuBadge>(["profileIncomplete"]);

  it("flags OTHER for a role that sees Institution Profile", () => {
    expect(
      groupNeedsAttention(sectionOf("OTHER"), "institution_admin", flagged),
    ).toBe(true);
  });

  it("does not flag a role that sees Institution Info instead", () => {
    expect(
      groupNeedsAttention(sectionOf("OTHER"), "senior_teacher", flagged),
    ).toBe(false);
  });

  it("flags TEACHING while lesson plans wait for review", () => {
    const reviews = new Set<MenuBadge>(["lessonPlanReviews"]);
    expect(groupNeedsAttention(sectionOf("TEACHING"), "senior_teacher", reviews)).toBe(true);
    expect(groupNeedsAttention(sectionOf("TEACHING"), "student", reviews)).toBe(false);
  });

  it("is false with an empty set, or for another group", () => {
    expect(
      groupNeedsAttention(sectionOf("OTHER"), "institution_admin", new Set()),
    ).toBe(false);
    expect(
      groupNeedsAttention(sectionOf("PEOPLE"), "institution_admin", flagged),
    ).toBe(false);
  });
});

describe("findActiveSectionTitle", () => {
  it.each([
    ["/dashboard/create-user", "PEOPLE"],
    ["/dashboard/schedule", "TIMETABLE"],
    ["/dashboard/list/subjects", "TEACHING"],
    ["/dashboard/lesson-plans/abc/edit", "TEACHING"],
    ["/dashboard/list/lesson-notes", "TEACHING"],
    ["/dashboard/list/rubrics", "ASSESSMENT"],
    ["/dashboard/list/student-groups", "ASSESSMENT"],
    ["/dashboard/list/terms", "ADMINISTRATION"],
    ["/dashboard/list/results", "OUTCOMES"],
    ["/dashboard/list/feedback", "CONDUCT"],
    ["/dashboard/report-cards", "REPORTS"],
    ["/dashboard/list/houses", "COLLECTIVES"],
    ["/dashboard/registrations", "ADMISSIONS"],
    ["/dashboard/attendance/general", "ATTENDANCE"],
    ["/dashboard/admin/audit-log", "ADMINISTRATION"],
    ["/dashboard/import", "SYSTEM"],
    ["/dashboard/profile", "OTHER"],
  ])("%s is in %s", (path, title) => {
    expect(findActiveSectionTitle(path, "institution_admin")).toBe(title);
  });

  it("returns null for Home", () => {
    expect(
      findActiveSectionTitle("/dashboard", "institution_admin"),
    ).toBeNull();
  });

  it("returns null for a student on a hidden item URL", () => {
    expect(
      findActiveSectionTitle("/dashboard/report-cards", "student"),
    ).toBeNull();
  });

  it("puts a student on the Exams page in the ASSESSMENT section", () => {
    expect(findActiveSectionTitle("/dashboard/list/exams", "student")).toBe(
      "ASSESSMENT",
    );
  });

  it("returns the list group for a detail route", () => {
    expect(
      findActiveSectionTitle(
        "/dashboard/list/classes/abc",
        "institution_admin",
      ),
    ).toBe("COLLECTIVES");
  });

  it("returns null with no role", () => {
    expect(findActiveSectionTitle("/dashboard/profile", null)).toBeNull();
  });
});
