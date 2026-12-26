import { describe, expect, it } from "vitest";
import hookRaw from "@/hooks/useTbdSessions.ts?raw";
import reminderRaw from "@/components/HomeTbdReminder.tsx?raw";
import adminHomeRaw from "@/scenes/(dashboard)/admin/index.tsx?raw";
import teacherHomeRaw from "@/scenes/(dashboard)/regular-teacher/index.tsx?raw";
import seniorHomeRaw from "@/scenes/(dashboard)/senior-teacher/index.tsx?raw";
import spectatorHomeRaw from "@/scenes/(dashboard)/spectator/index.tsx?raw";
import superAdminHomeRaw from "@/scenes/(dashboard)/super-admin/index.tsx?raw";
import calendarRaw from "@/scenes/(dashboard)/academic-calendar/index.tsx?raw";
import summaryRaw from "@/scenes/(dashboard)/academic-calendar/CustomTimeBlocksSummaryView.tsx?raw";
import buttonRaw from "@/scenes/(dashboard)/academic-calendar/SessionChangesButton.tsx?raw";
import dialogRaw from "@/scenes/(dashboard)/academic-calendar/SessionChangesDialog.tsx?raw";
import leftoversRaw from "@/lib/sessionLeftovers.ts?raw";
import scopeRaw from "@/hooks/useSubjectAttendanceScope.ts?raw";
import registerRaw from "@/scenes/(dashboard)/attendance/subject/index.tsx?raw";
import { sessionListAccess } from "@/scenes/(dashboard)/academic-calendar/sessionChangesListRows";
import { flat } from "./sourceText";

// Where Home's TBD banner and the block's Session changes list show, who acts, and what they read
// (SESSION_CHANGES_SPEC.md SC5, section 7, section 8 and section 10, PR SC-D2).

describe("Home's TBD banner", () => {
  it("shows on the admin and teachers' Homes, not the spectator's or a super admin's", () => {
    for (const home of [adminHomeRaw, teacherHomeRaw, seniorHomeRaw])
      expect(home).toContain("<HomeTbdReminder />");
    for (const home of [spectatorHomeRaw, superAdminHomeRaw])
      expect(home).not.toContain("HomeTbdReminder");
    expect(flat(hookRaw)).toContain(
      flat(
        `const BANNER_ROLES = new Set(["institution_admin", "regular_teacher", "senior_teacher"]);`,
      ),
    );
  });

  it("reads TBD sessions with one cached query on two equality filters, live only", () => {
    const hook = flat(hookRaw);
    expect(hook).toContain(flat(`where("kind", "==", "postponed")`));
    expect(hook).toContain(flat(`where("newDate", "==", null)`));
    expect(hook).toContain(
      flat(`queryKey: ["sessionChanges", institutionId ?? "", "tbd"]`),
    );
    expect(hook).toContain("staleTime: REFERENCE_STALE_MS");
    expect(hook).toContain(flat(`DATA_MODE === "live"`));
    // Teachers keep their own subjects; a senior teacher's subjects query isn't filtered.
    expect(hook).toContain(flat(`(s.teacherIds ?? []).includes(uid)`));
  });

  it("links up to 5 sessions to the register, then the rest, each with a title", () => {
    const reminder = flat(reminderRaw);
    expect(reminder).toContain("const MAX_LINKS = 5;");
    expect(reminder).toContain("and {more} more");
    expect(reminder.match(/<Link /g)).toHaveLength(2);
    expect(reminder.match(/title=/g)).toHaveLength(2);
    expect(reminder).toContain("if (changes.length === 0) return null;");
  });
});

describe("the block's Session changes list", () => {
  it("is for institution admins (who act) and spectators (who read), not super admins", () => {
    expect(flat(calendarRaw)).toContain(
      flat(`sessionList={sessionListAccess(role)}`),
    );
    expect(
      [
        "institution_admin",
        "spectator",
        "super_admin",
        "senior_teacher",
        "regular_teacher",
        "student",
        "parent",
        null,
      ].map(sessionListAccess),
    ).toEqual([
      "manage",
      "read",
      "none",
      "none",
      "none",
      "none",
      "none",
      "none",
    ]);
    expect(flat(summaryRaw)).toContain(
      flat(`mayDelete={sessionList === 'manage'}`),
    );
  });

  it("reads nothing until it's opened, and loads the dialog on demand", () => {
    const button = flat(buttonRaw);
    expect(button).toContain(
      flat(`lazy(() => import('./SessionChangesDialog'))`),
    );
    expect(button).toContain(
      flat(`useSessionChanges(institutionId, [termId], false)`),
    );
    expect(button).toContain("title=");
  });

  it("offers Delete only on leftovers and only to admins; other rows open the register", () => {
    const dialog = flat(dialogRaw);
    expect(dialog).toContain(flat(`{r.leftover ? (mayDelete && <button`));
    expect(dialog).toContain("Open in register");
    expect(dialog).toContain(
      flat("const known = subjectsQuery.isSuccess && classesQuery.isSuccess;"),
    );
    // Every control has a title (the other two are the list's and the confirm dialog's own titles).
    expect(dialog.match(/<(button|select|Link)\b/g)).toHaveLength(3);
    expect(dialog.match(/title=/g)).toHaveLength(3 + 2);
  });

  it("reads registers for the saved flag for admins and spectators (SMS-157), one query per subject and class", () => {
    expect(flat(dialogRaw)).toContain(
      flat('const readSaved = mayDelete || role === "spectator";'),
    );
    expect(flat(dialogRaw)).toContain(
      flat("enabled: readSaved && changes.length > 0,"),
    );
    const leftovers = flat(leftoversRaw);
    expect(leftovers).toContain(flat(`where("sessionDate", "in", dates)`));
    expect(leftovers).toContain("const MAX_IN = 30;");
  });

  it("deletes a leftover with its subject end and an Audit Log entry in one batch", () => {
    const leftovers = flat(leftoversRaw);
    expect(leftovers).toContain(
      flat(`p.ends.filter((e) => e.changeId === p.change.id)`),
    );
    expect(leftovers).toContain(flat(`eventType: "session_change"`));
    expect(leftovers).toContain("await batch.commit();");
    expect(leftovers).toContain(
      "await invalidateSessionChanges(p.institutionId);",
    );
  });
});

describe("the register's link", () => {
  it("takes the subject, class, block and week from the link over the saved choice", () => {
    const scope = flat(scopeRaw);
    for (const [key, filter] of [
      ["subject", "selectedSubjectId"],
      ["class", "selectedClassId"],
    ])
      expect(scope).toContain(
        flat(`useState(() => linked('${key}', '${filter}'))`),
      );
    // The block comes from the link only, then the current term (TERM_SUBJECT_CLASS_LINKING_SPEC.md TL11).
    expect(scope).toContain(flat(`useState(() => linked('block'))`));
    expect(scope).toContain(
      flat(`useRegisterBlock(activeTimeBlocks, linkedBlockTermId)`),
    );
    expect(flat(registerRaw)).toContain(
      flat(`registerStartWeek(params.get("week"), jamaicaNow())`),
    );
  });
});

describe("pre-PR review fixes", () => {
  it("keeps the banner to terms the register can open now, from the calendar Home already reads", () => {
    const hook = flat(hookRaw);
    // SMS-157: and only while a postponed session can still get a date (bannerTermIds, sessionFollowups.test.ts).
    expect(hook).toContain(
      flat(
        `bannerTermIds(activeTerm, activeTimeBlocks, todayIso(), calendarMode)`,
      ),
    );
    expect(hook).toContain(
      flat(`bannerChanges(data ?? [], subjects, classes, openTermIds)`),
    );
  });

  it("marks up TBD for screen readers and gives both row actions a 44 px height", () => {
    const dialog = flat(dialogRaw);
    expect(dialog).toContain(flat("<TbdText />"));
    expect(dialog.match(/inline-flex min-h-11 items-center/g)).toHaveLength(2);
    // The confirm takes a plain string, so it spells the words out.
    expect(dialog).toContain(
      flat(`deleting.what.replace(/TBD$/, "to be determined")`),
    );
  });

  it("drops the link's parameters once read, without a new history entry", () => {
    const scope = flat(scopeRaw);
    expect(scope).toContain(
      flat(`for (const k of REGISTER_LINK_KEYS) rest.delete(k);`),
    );
    expect(scope).toContain(flat(`setParams(rest, { replace: true });`));
  });
});
