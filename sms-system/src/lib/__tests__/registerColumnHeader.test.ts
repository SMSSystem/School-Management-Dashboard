import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RegisterColumnHeader } from "../../scenes/(dashboard)/attendance/subject/RegisterColumnHeader";
import { RegisterSessionTools } from "../../scenes/(dashboard)/attendance/subject/RegisterSessionTools";
import type { RegisterSessions } from "../../scenes/(dashboard)/attendance/subject/useRegisterSessions";
import type { RegisterColumn, SessionChange } from "../sessions";

// The subject register's column headers with session changes (SESSION_CHANGES_SPEC.md sections 7 and 9.2, PR SC-C2):
// no Overdue tag on a postponed or cancelled date, Change session only where no register is saved (SC19, SC23), and
// the offline-register flag; and the notice that takes focus after a save.

const change = (over: Partial<SessionChange>): SessionChange => ({
  id: "sc_s1_c1_2026-10-12",
  subjectId: "s1",
  classId: "c1",
  termId: "t1",
  kind: "postponed",
  originalDate: "2026-10-12",
  newDate: "2026-10-14",
  reason: "Trip",
  ...over,
});

function header(
  column: RegisterColumn,
  saved: string[] = [],
  opts: { viewOnly?: boolean; canChange?: boolean } = {},
) {
  return renderToStaticMarkup(
    createElement(RegisterColumnHeader, {
      column,
      today: "2026-10-30",
      savedDates: new Set(saved),
      viewOnly: opts.viewOnly ?? false,
      fillOpen: false,
      onToggleFill: () => {},
      onFillPick: () => {},
      onCloseFill: () => {},
      onChangeSession: opts.canChange === false ? undefined : () => {},
    }),
  );
}

describe("RegisterColumnHeader", () => {
  it("tags an unsaved past session Overdue and offers Change session", () => {
    const html = header({
      kind: "session",
      date: "2026-10-12",
      origin: "pattern",
    });
    expect(html).toContain("Overdue");
    expect(html).toContain('aria-label="Change the session on Oct 12"');
  });

  it("shows a postponed date muted, with words and no Overdue tag", () => {
    const html = header({
      kind: "away",
      date: "2026-10-12",
      change: change({}),
      shared: false,
    });
    expect(html).not.toContain("Overdue");
    expect(html).toContain("Postponed · moved to Oct 14");
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).toContain("Change session");
  });

  it("says TBD and Cancelled in words", () => {
    expect(
      header({
        kind: "away",
        date: "2026-10-12",
        change: change({ newDate: null }),
        shared: false,
      }),
    ).toContain(">TBD<");
    expect(
      header({
        kind: "away",
        date: "2026-10-12",
        change: change({ kind: "cancelled", newDate: null }),
        shared: false,
      }),
    ).toContain("Cancelled");
  });

  it("flags a register saved after the change, with no Change session", () => {
    const html = header(
      { kind: "away", date: "2026-10-12", change: change({}), shared: false },
      ["2026-10-12"],
    );
    expect(html).toContain("Saved after this session was changed");
    expect(html).not.toContain("Change session");
  });

  it("doesn't claim the register of another session that now falls on the date, and stays locked", () => {
    const html = header(
      { kind: "away", date: "2026-10-12", change: change({}), shared: true },
      ["2026-10-12"],
    );
    expect(html).not.toContain("Saved after this session was changed");
    expect(html).not.toContain("Change session");
    expect(html).toContain("Postponed · moved to Oct 14");
  });

  it("says where a moved session came from, and locks it once its register is saved (SC23)", () => {
    const moved: RegisterColumn = {
      kind: "session",
      date: "2026-10-14",
      origin: "moved",
      change: change({}),
    };
    expect(header(moved)).toContain("Moved from Oct 12");
    expect(header(moved, ["2026-10-14"])).not.toContain("Change session");
    expect(
      header({
        kind: "session",
        date: "2026-10-15",
        origin: "added",
        change: change({ kind: "added" }),
      }),
    ).toContain(">Added<");
  });

  it("gives a view-only viewer who may change sessions (a senior teacher) Change session without Fill", () => {
    const html = header(
      { kind: "session", date: "2026-10-12", origin: "pattern" },
      [],
      { viewOnly: true },
    );
    expect(html).toContain("Change session");
    expect(html).not.toContain("Fill");
  });

  it("offers nothing to change without the page's say-so (a spectator)", () => {
    expect(
      header({ kind: "session", date: "2026-10-12", origin: "pattern" }, [], {
        viewOnly: true,
        canChange: false,
      }),
    ).not.toContain("Change session");
  });
});

describe("RegisterSessionTools after a save", () => {
  const tools = (notice: string | null) =>
    renderToStaticMarkup(
      createElement(RegisterSessionTools, {
        sessions: {
          tbd: [],
          openAdd: () => {},
          openChange: () => {},
          ctx: null,
          target: null,
          notice,
          close: () => {},
          saved: () => {},
        } as unknown as RegisterSessions,
      }),
    );

  it("says what the save did in a status message that can take focus", () => {
    const html = tools("Session cancelled.");
    expect(html).toMatch(
      /<p[^>]*role="status"[^>]*tabindex="-1"[^>]*>Session cancelled\.<\/p>/,
    );
  });
  it("shows no message before a save", () => {
    expect(tools(null)).not.toContain('role="status"');
  });
});
