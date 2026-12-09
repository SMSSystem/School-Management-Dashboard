// The Password requests tour (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §15; PR D) and the home
// card's step. A step whose target has gone shows its spotlight in the wrong place and nothing else would notice, so
// every target is pinned to the source that draws it, with the role filter and the rule that the button waits for the
// email count. A request row and its buttons exist only on some tabs, so their steps must stay centred.
import { describe, expect, it } from "vitest";
import type { Role } from "@/types/people";
import { passwordRequestsTourSteps } from "../passwordRequestsTourSteps";
import tourStepsRaw from "../useTourSteps.ts?raw";
import buttonRaw from "../../components/TourButton.tsx?raw";
import cardRaw from "../../components/PasswordRequestsCard.tsx?raw";
import pageRaw from "../../scenes/(dashboard)/admin/password-requests/index.tsx?raw";
import partsRaw from "../../scenes/(dashboard)/admin/password-requests/PageParts.tsx?raw";
import switchRaw from "../../scenes/(dashboard)/admin/password-requests/ForgotPasswordSwitchBar.tsx?raw";
import { REQUEST_TABS } from "../passwordRequests";
import { flat } from "./sourceText";

const sources = flat(pageRaw + partsRaw + switchRaw);
const selectors = (role: Role) =>
  passwordRequestsTourSteps(role).map((s) => s.selector ?? "centred");
const text = (role: Role) =>
  passwordRequestsTourSteps(role)
    .map((s) => `${s.title} ${String(s.content)}`)
    .join(" ");

describe("the Password requests tour", () => {
  it("is registered and started only by the page's own button", () => {
    expect(flat(tourStepsRaw)).toContain(
      flat(
        "{ tour: 'passwordRequests', steps: passwordRequestsTourSteps(role) }",
      ),
    );
    expect(flat(buttonRaw)).toContain(flat('| "passwordRequests"'));
    expect(flat(partsRaw)).toContain(
      flat('{showTour && <TourButton tour="passwordRequests" />}'),
    );
    expect(flat(pageRaw)).toContain(
      flat("<PageHeading showTour={showTour} />"),
    );
  });

  it("waits for a school administrator's email count, which it spotlights", () => {
    expect(flat(pageRaw)).toContain(
      flat(
        'const adminScope = role === "institution_admin" && !demo ? scope : null;',
      ),
    );
    expect(flat(pageRaw)).toContain(
      flat("return adminScope === null || quota.data !== undefined;"),
    );
  });

  it.each(["institution_admin", "super_admin", "spectator"] as Role[])(
    "targets only ids the page draws, for %s",
    (role) => {
      for (const selector of selectors(role).filter((s) => s !== "centred"))
        expect(sources, selector).toContain(flat(`id="${selector.slice(1)}"`));
    },
  );

  it("spotlights only what is always there, and centres the row and its buttons", () => {
    expect(selectors("institution_admin")).toEqual([
      "centred",
      "#tour-pwreq-switch",
      "#tour-pwreq-quota",
      "#tour-pwreq-tabs",
      "centred",
      "centred",
      "centred",
      "centred",
    ]);
    // The super admin's page opens on Administrator accounts, without the switch bar or the count.
    expect(selectors("super_admin")).toEqual([
      "centred",
      "centred",
      "centred",
      "#tour-pwreq-tabs",
      "centred",
      "centred",
      "centred",
      "centred",
    ]);
    expect(selectors("spectator")).toEqual([
      "centred",
      "#tour-pwreq-switch",
      "#tour-pwreq-tabs",
      "centred",
    ]);
  });

  it("keeps the spectator's tour read-only", () => {
    const all = text("spectator");
    for (const word of ["Approve", "Reject", "Resend", "Send notice"])
      expect(all).not.toContain(word);
    expect(all).toContain("only administrators act on them");
  });

  it("tells administrators to call back on the number on file", () => {
    for (const role of ["institution_admin", "super_admin"] as Role[])
      expect(text(role)).toContain("never a number in the message");
  });

  it("has no steps for teachers, students and parents, and never changes page", () => {
    for (const role of [
      "senior_teacher",
      "regular_teacher",
      "student",
      "parent",
    ] as Role[])
      expect(passwordRequestsTourSteps(role)).toEqual([]);
    for (const role of [
      "institution_admin",
      "super_admin",
      "spectator",
    ] as Role[])
      for (const step of passwordRequestsTourSteps(role)) {
        expect(step).not.toHaveProperty("nextRoute");
        expect(step).not.toHaveProperty("prevRoute");
        if (step.selector) expect(step.side).toBe("bottom-left");
      }
  });
});

describe("the home tour's Password requests step", () => {
  it("shows only while the switch is open, before the step that leaves the home page", () => {
    const registry = flat(tourStepsRaw);
    expect(registry).toContain(
      flat(
        "...(passwordRequestsOpen ? [passwordRequestsCardStep] : []), // Step 3 — Home: Attendance chart",
      ),
    );
    expect(registry).toContain(
      flat("selector: '#tour-home-password-requests',"),
    );
    expect(flat(cardRaw)).toContain(flat('id="tour-home-password-requests"'));
    expect(registry).toContain(
      flat("[profileComplete, calendarStatus, role, passwordRequestsOpen]"),
    );
  });
  it("waits for the switch before the home tour can start, so the step is never added mid-tour", () => {
    const registry = flat(tourStepsRaw);
    expect(registry).toContain(
      flat(
        "return { open: isForgotPasswordOpen(entry.data), loading: entry.isLoading };",
      ),
    );
    expect(registry).toContain(
      flat("const isLoading = calendarStatus === null || switchLoading;"),
    );
  });
});

describe("the tour's tab wording", () => {
  it("puts in Done only what the Done tab holds (expired requests are hidden, not done)", () => {
    const done = REQUEST_TABS.find((t) => t.id === "done")!.statuses;
    expect(done).toEqual(["notified", "rejected"]);
    for (const role of [
      "institution_admin",
      "super_admin",
      "spectator",
    ] as Role[])
      expect(text(role)).not.toMatch(/Done:[^.]*expired/);
  });
});
