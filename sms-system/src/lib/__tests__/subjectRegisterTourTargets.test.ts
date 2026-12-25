// Session changes PR SC-D4 (SESSION_CHANGES_SPEC.md section 14): the Subject Register's tour, and the session-change
// step of the Schedule tour. A step whose target has gone shows its spotlight in the wrong place and nothing else would
// notice, so every target is pinned to the page's source, with the role filter and the rule that the button shows only
// once the register itself is drawn (when every spotlighted target exists).
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { subjectRegisterTourSteps } from "../subjectRegisterTourSteps";
import { scheduleTourSteps } from "../scheduleTourSteps";
import tourStepsRaw from "../useTourSteps.ts?raw";
import tourButtonRaw from "../../components/TourButton.tsx?raw";
import headerRaw from "../../scenes/(dashboard)/attendance/subject/RegisterHeader.tsx?raw";
import pageRaw from "../../scenes/(dashboard)/attendance/subject/index.tsx?raw";
import weekRaw from "../../components/attendance/WeekNavigator.tsx?raw";
import { flat } from "./sourceText";

const ROLES: Role[] = [
  "super_admin",
  "institution_admin",
  "spectator",
  "senior_teacher",
  "regular_teacher",
  "student",
  "parent",
];
const STAFF: Role[] = [
  "institution_admin",
  "senior_teacher",
  "regular_teacher",
];
const sources = flat(headerRaw + pageRaw);
const steps = (role: Role) => subjectRegisterTourSteps(role);

describe("the subject register tour", () => {
  it("is registered, and started only by the page's own button", () => {
    expect(flat(tourStepsRaw)).toContain(
      flat(
        "{ tour: 'subjectRegister', steps: subjectRegisterTourSteps(role) }",
      ),
    );
    expect(flat(tourButtonRaw)).toContain('| "subjectRegister"');
    expect(flat(headerRaw)).toContain(
      flat('{showTour && <TourButton tour="subjectRegister" />}'),
    );
  });

  it("is offered only once the register is drawn", () => {
    expect(flat(pageRaw)).toContain(
      flat(
        "const registerDrawn = !!selectedSubject && !hasNoSchedule && !!selectedClassId;",
      ),
    );
    // Never for a super_admin, as on the Assignments list.
    expect(flat(pageRaw)).toContain(
      flat('showTour={registerDrawn && role !== "super_admin"}'),
    );
    expect(flat(pageRaw)).toContain(flat("{registerDrawn && <>"));
  });

  it.each(ROLES)("targets only ids on the page, for %s", (role) => {
    for (const s of steps(role)) {
      if (!s.selector) continue;
      const id = s.selector.slice(1);
      expect(sources.includes(`id="${id}"`), `${role}: ${s.selector}`).toBe(
        true,
      );
    }
    // The week bar is shared with the general register; the subject register passes it the id.
    expect(flat(weekRaw)).toContain(flat("<div id={id}"));
  });

  it("never routes away or waits on an action", () => {
    for (const role of ROLES)
      for (const s of steps(role)) {
        expect(s.nextRoute).toBeUndefined();
        expect(s.prevRoute).toBeUndefined();
      }
  });

  it("aligns the card to the edge of a target at the side of the screen, so it fits a phone", () => {
    for (const role of ROLES)
      for (const s of steps(role)) {
        if (
          s.selector === "#tour-register-heading" ||
          s.selector === "#tour-register-week"
        )
          expect(s.side, role).toBe("bottom-left");
        if (s.selector === "#tour-register-picks")
          expect(s.side, role).toBe("bottom-right");
      }
  });

  it("gives the whole tour to admins and teachers, and the list step to admins only", () => {
    for (const role of ROLES) {
      const titles = steps(role).map((s) => s.title);
      expect(titles.includes("Changing a session"), role).toBe(
        STAFF.includes(role),
      );
      expect(titles.includes("Where changes are listed"), role).toBe(
        role === "institution_admin",
      );
    }
    expect(steps("super_admin")).toEqual([]);
  });

  it("gives a spectator a short read-only tour", () => {
    const list = steps("spectator");
    expect(list.map((s) => s.title)).toEqual([
      "The subject register",
      "Choosing the register",
      "Moving through weeks",
      "Changed sessions",
    ]);
    for (const s of list) {
      expect(String(s.content)).not.toMatch(
        /Change session|Add a session|Save/,
      );
    }
  });

  it("says where a step holds only in some schools", () => {
    const content = (title: string) =>
      String(
        steps("institution_admin").find((s) => s.title === title)?.content,
      );
    expect(content("Marking and saving")).toContain(
      "Where your school has offline saving on,",
    );
    expect(content("Where changes are listed")).toMatch(
      /^In a school with time blocks, each time block's Session changes button/,
    );
    expect(content("Changing a session")).toContain(
      "may then be due as late as that last session",
    );
  });

  it("spotlights only what is always drawn; what a week may lack is centred", () => {
    const spotlit = new Set(
      STAFF.flatMap((r) =>
        steps(r)
          .map((s) => s.selector)
          .filter(Boolean),
      ),
    );
    expect([...spotlit].sort()).toEqual([
      "#tour-register-heading",
      "#tour-register-picks",
      "#tour-register-week",
    ]);
  });

  it("spells out to be determined", () => {
    for (const role of ROLES)
      for (const s of steps(role))
        expect(String(s.content)).not.toMatch(/\bTBD\b/);
  });
});

describe("the schedule tour's changed lessons", () => {
  it("follows the timetable step for every role that has it, as a centred step", () => {
    for (const role of ROLES) {
      const list = scheduleTourSteps(role);
      const timetable = list.findIndex((s) => s.title === "The timetable");
      const changes = list.findIndex((s) => s.title === "Changed lessons");
      if (timetable === -1) {
        expect(changes, role).toBe(-1);
        continue;
      }
      expect(changes, role).toBe(timetable + 1);
      expect(list[changes].selector, role).toBeUndefined();
    }
  });
});
