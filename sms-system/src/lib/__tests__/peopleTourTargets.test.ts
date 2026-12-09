// The four people-list tours (PEOPLE_LIST_FILTERS_SPEC.md, section 10; PR C). A step whose target has gone shows its
// spotlight in the wrong place and nothing else would notice, so every target is pinned to the source that draws it,
// along with the role filter (section 6) and the rule that the button shows only once the list has a row to point at.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { PEOPLE_TOURS, peopleTourSteps, rowTourId } from "../peopleTourSteps";
import type { PeoplePage } from "../peopleFilters";
import tourStepsRaw from "../useTourSteps.ts?raw";
import barRaw from "../../components/PeopleFilterBar.tsx?raw";
import addRaw from "../../components/AddPersonLink.tsx?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import studentsRaw from "../../scenes/(dashboard)/list/students/index.tsx?raw";
import teachersRaw from "../../scenes/(dashboard)/list/teachers/index.tsx?raw";
import parentsRaw from "../../scenes/(dashboard)/list/parents/index.tsx?raw";
import spectatorsRaw from "../../scenes/(dashboard)/list/spectators/index.tsx?raw";
import { flat } from "./sourceText";

const PAGES: Record<PeoplePage, string> = {
  students: studentsRaw,
  teachers: teachersRaw,
  parents: parentsRaw,
  spectators: spectatorsRaw,
};
const ROLES: Role[] = [
  "super_admin",
  "institution_admin",
  "spectator",
  "senior_teacher",
  "regular_teacher",
  "student",
  "parent",
];
const SHARED = flat(barRaw + addRaw);
const selectors = (page: PeoplePage, role: Role) =>
  peopleTourSteps(page, role)
    .map((s) => s.selector)
    .filter(Boolean) as string[];
const pages = Object.keys(PAGES) as PeoplePage[];

describe("the people tours", () => {
  it("are registered, one per page, and started only by the shared Take a tour button", () => {
    for (const page of pages) {
      expect(flat(tourStepsRaw)).toContain(
        flat(
          `{ tour: PEOPLE_TOURS.${page}, steps: peopleTourSteps('${page}', role, passwordRequestsOpen) }`,
        ),
      );
      expect(flat(PAGES[page])).toContain(
        flat(`tour={showTour && <TourButton tour={PEOPLE_TOURS.${page}} />}`),
      );
    }
    expect(Object.values(PEOPLE_TOURS)).toEqual([
      "peopleStudents",
      "peopleTeachers",
      "peopleParents",
      "peopleSpectators",
    ]);
    expect(flat(buttonRaw)).toContain(flat("startNextStep(tour);"));
    expect(flat(buttonRaw)).toContain(flat("collapseForTour();"));
  });

  it("offer the button only once the list has loaded a row, and never on a super admin's empty lists", () => {
    for (const page of ["students", "teachers", "parents"] as const) {
      expect(flat(PAGES[page])).toContain(
        flat(
          "const showTour = newFilters && !loading && paginatedData.length > 0;",
        ),
      );
    }
    expect(flat(spectatorsRaw)).toContain(
      flat("const showTour = !loading && paginatedData.length > 0;"),
    );
  });

  it("target only ids that are drawn: the shared bar and link, and each page's first row", () => {
    for (const page of pages) {
      expect(flat(PAGES[page])).toContain(
        flat("id={rowTourId(item.id, paginatedData)}"),
      );
      for (const role of ROLES) {
        for (const selector of selectors(page, role)) {
          if (selector === "#tour-people-row") continue;
          expect(SHARED, `${page} ${role} ${selector}`).toContain(
            `id="${selector.slice(1)}"`,
          );
        }
      }
    }
    expect(rowTourId("a", [{ id: "a" }, { id: "b" }])).toBe("tour-people-row");
    expect(rowTourId("b", [{ id: "a" }, { id: "b" }])).toBeUndefined();
    expect(rowTourId("a", [])).toBeUndefined();
  });

  it("never route away or wait on an action", () => {
    for (const page of pages) {
      for (const role of ROLES) {
        for (const s of peopleTourSteps(page, role)) {
          expect(s.nextRoute).toBeUndefined();
          expect(s.prevRoute).toBeUndefined();
        }
      }
    }
  });

  it("explain the + on the whole search row, with the card on the row's left edge, so it fits every width", () => {
    for (const page of pages) {
      const steps = peopleTourSteps(page, "institution_admin");
      const add = steps[steps.length - 1];
      expect(add?.selector, page).toBe("#tour-people-search-row");
      expect(add?.side, page).toBe("bottom-left");
      expect(add?.content, page).toContain(
        "The round + at the end of this row",
      );
    }
  });
});

describe("the steps each role sees (section 6)", () => {
  it("gives Signed in and Add to admins only", () => {
    for (const page of pages) {
      for (const role of ROLES) {
        const got = selectors(page, role);
        const admin =
          role === "institution_admin" ||
          (role === "super_admin" && page === "spectators");
        expect(got.includes("#tour-people-signin"), `${page} ${role}`).toBe(
          admin,
        );
        expect(got.includes("#tour-people-search-row"), `${page} ${role}`).toBe(
          admin,
        );
      }
    }
  });

  it("points at the Class or Subject dropdown on Students and Teachers only", () => {
    for (const page of pages) {
      expect(
        selectors(page, "institution_admin").includes("#tour-people-extra"),
        page,
      ).toBe(page === "students" || page === "teachers");
    }
  });

  it("has no tour for a super admin's Students, Teachers and Parents lists, which are empty (P8)", () => {
    for (const page of ["students", "teachers", "parents"] as const) {
      expect(peopleTourSteps(page, "super_admin")).toEqual([]);
    }
    expect(peopleTourSteps("spectators", "super_admin").length).toBeGreaterThan(
      0,
    );
    expect(peopleTourSteps("students", null)).toEqual([]);
  });

  it("walks a teacher's Students tour without the admin steps, and explains Clear all in a centred card", () => {
    const steps = peopleTourSteps("students", "regular_teacher");
    expect(steps.map((s) => s.selector ?? "centred")).toEqual([
      "centred",
      "#tour-people-search",
      "#tour-people-extra",
      "#tour-people-gender",
      "#tour-people-letters",
      "centred",
      "#tour-people-count",
      "#tour-people-row",
    ]);
    expect(steps[5].content).toContain("Clear all filters");
  });

  it("adds the password-request badge step only while the switch is open, for admins and spectators (D13)", () => {
    const order = (page: PeoplePage, role: Role, badges: boolean) =>
      peopleTourSteps(page, role, badges).map((s) => s.title);
    for (const page of pages) {
      const admin = order(page, "institution_admin", true);
      expect(admin[admin.indexOf("Password change requested") - 1]).toBe(
        peopleTourSteps(page, "institution_admin").find(
          (s) => s.selector === "#tour-people-signin",
        )?.title,
      );
      expect(order(page, "institution_admin", false)).not.toContain(
        "Password change requested",
      );
    }
    const spectator = peopleTourSteps("spectators", "spectator", true);
    const at = spectator.findIndex(
      (s) => s.title === "Password change requested",
    );
    expect(spectator[at - 1].selector).toBe("#tour-people-letters");
    expect(spectator[at].selector).toBeUndefined();
    expect(String(spectator[at].content)).toContain(
      "An administrator handles it",
    );
    // Super admins never see badges (hooks/useOpenPasswordRequests.ts), and teachers, students and parents don't either.
    for (const role of [
      "super_admin",
      "senior_teacher",
      "regular_teacher",
      "student",
      "parent",
    ] as Role[]) {
      for (const page of pages)
        expect(order(page, role, true)).not.toContain(
          "Password change requested",
        );
    }
    // The teacher sequence and the default (no badges) are unchanged.
    expect(peopleTourSteps("teachers", "institution_admin")).toEqual(
      peopleTourSteps("teachers", "institution_admin", false),
    );
  });
});
