import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/hooks/useDeviceOnline", () => ({
  useDeviceOnline: () => online.value,
}));

import ChangeSessionDialog from "../../components/sessions/ChangeSessionDialog";
import { SessionDatePicker } from "../../components/sessions/SessionDatePicker";
import { TbdText } from "../../components/sessions/TbdText";
import {
  actionsFor,
  type ChangeSessionContext,
  type ChangeSessionTarget,
} from "../../components/sessions/useChangeSessionForm";
import type { SessionChange } from "../sessions";

// The Change session dialog (SESSION_CHANGES_SPEC.md 9.1, 9.3 and 9.4, PR SC-C2), rendered to markup: what it offers
// for each kind of session, the six-session limit, the TBD markup, the offline state and a title on every control.

const ctx: ChangeSessionContext = {
  institutionId: "i1",
  uid: "u1",
  name: "Ms Brown",
  subject: {
    id: "s1",
    name: "Maths",
    frequency: "weekly",
    sessionDayOfWeek: [1],
  },
  classId: "c1",
  className: "1A",
  termId: "t1",
  allAssignments: false,
  // Far in the future, so every later Monday is offered.
  calendar: {
    termStart: "2099-01-05",
    termEnd: "2099-03-27",
    schoolWeekDays: [1, 2, 3, 4, 5],
    nonSchoolDays: [],
  },
  calendarMode: "custom",
  changes: [],
};
const postponed: SessionChange = {
  id: "sc_s1_c1_2099-01-12",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2099-01-12",
  newDate: null,
  reason: "Trip",
};
const render = (target: ChangeSessionTarget) =>
  renderToStaticMarkup(
    createElement(ChangeSessionDialog, {
      ctx,
      target,
      onClose: () => {},
      onSaved: () => {},
    }),
  );

/** Every input, textarea and button carries a title (the owner's design principles, 9.4). */
function untitled(html: string): string[] {
  return (html.match(/<(input|textarea|button)\b[^>]*>/g) ?? []).filter(
    (tag) => !/\stitle="/.test(tag),
  );
}

describe("the Change session dialog", () => {
  it("offers the later sessions, Move, TBD and Cancel for a session with no change", () => {
    const html = render({ kind: "change", ref: { date: "2099-01-12" } });
    expect(html).toContain('role="dialog"');
    expect(html).toContain(">Change session<");
    expect(html).toContain("<legend");
    expect(html).toContain(">Which sessions<");
    expect(html).toContain("Mon Jan 19");
    expect(html).toContain("Move to a date");
    expect(html).toContain("Cancel session");
    expect(html).not.toContain("Undo change");
    expect(html).toContain(
      "Students and parents can see this. Don&#x27;t include personal details.",
    );
    expect(untitled(html)).toEqual([]);
  });

  it("offers Undo for a change, and no other sessions", () => {
    const html = render({
      kind: "change",
      ref: { date: "2099-01-12", change: postponed },
    });
    expect(html).toContain("Undo change");
    expect(html).not.toContain(">Which sessions<");
    expect(actionsFor(postponed)).toEqual(["move", "tbd", "cancel", "undo"]);
    expect(actionsFor({ ...postponed, kind: "cancelled" })).toEqual([
      "move",
      "tbd",
      "undo",
    ]);
    expect(actionsFor({ ...postponed, kind: "added" })).toEqual([
      "move",
      "undo",
    ]);
  });

  it("asks for a date and a time to add a session", () => {
    const html = render({ kind: "add" });
    expect(html).toContain(">Add a session<");
    expect(html).toMatch(
      /<input type="date"[^>]*min="2099-01-05"[^>]*max="2099-07-25"/,
    );
    expect(html).toMatch(/<input type="time"[^>]*step="900"/);
    expect(html).not.toContain("Set a time");
    expect(untitled(html)).toEqual([]);
  });

  it("spells TBD out for screen readers (9.3), once", () => {
    expect(renderToStaticMarkup(createElement(TbdText))).toBe(
      '<abbr title="to be determined" class="no-underline"><span aria-hidden="true">TBD</span><span class="sr-only">to be determined</span></abbr>',
    );
    const html = render({ kind: "change", ref: { date: "2099-01-12" } });
    // Sighted readers see "TBD (to be determined)"; screen readers hear "to be determined" once.
    expect(html).toContain(
      '<span aria-hidden="true">(to be determined)</span>',
    );
    const heard = html
      .replace(/<span aria-hidden="true">[^<]*<\/span>/g, "")
      .replace(/<[^>]+>/g, "");
    expect(heard.match(/to be determined/g)).toHaveLength(1);
  });

  it("disables Save offline and says why (SC9)", () => {
    online.value = false;
    const html = render({ kind: "change", ref: { date: "2099-01-12" } });
    online.value = true;
    expect(html).toContain("Changing a session needs a connection");
    expect(html).toMatch(
      /<button[^>]*disabled=""[^>]*title="Saving needs a connection"/,
    );
  });
});

describe("Which sessions", () => {
  const later = [
    "2099-01-19",
    "2099-01-26",
    "2099-02-02",
    "2099-02-09",
    "2099-02-16",
    "2099-02-23",
  ];
  it("disables the rest once six are chosen, and says why", () => {
    const html = renderToStaticMarkup(
      createElement(SessionDatePicker, {
        chosen: "2099-01-12",
        laterDates: later,
        selected: ["2099-01-12", ...later.slice(0, 5)],
        onToggle: () => {},
      }),
    );
    expect(html).toContain("At most 6 sessions per save.");
    const last =
      html.match(/<input[^>]*title="At most 6 sessions per save"[^>]*>/g) ?? [];
    expect(last).toHaveLength(1);
    expect(last[0]).toContain('disabled=""');
  });
  it("leaves them enabled below six", () => {
    const html = renderToStaticMarkup(
      createElement(SessionDatePicker, {
        chosen: "2099-01-12",
        laterDates: later,
        selected: ["2099-01-12"],
        onToggle: () => {},
      }),
    );
    expect(html).not.toContain("At most 6 sessions per save.");
  });
});
