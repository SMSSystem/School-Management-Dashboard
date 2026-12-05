import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import PasswordRequestBadge from "../../components/PasswordRequestBadge";
import { passwordRequestBadge } from "../passwordRequestBadge";
import { PersonCell } from "../../components/PersonListParts";
import {
  openRequestFor,
  openRequestMap,
} from "../../hooks/useOpenPasswordRequests";
import { REQUEST_LIFE_MS } from "../passwordRequests";
import hookRaw from "../../hooks/useOpenPasswordRequests.ts?raw";
import studentsRaw from "../../scenes/(dashboard)/list/students/index.tsx?raw";
import teachersRaw from "../../scenes/(dashboard)/list/teachers/index.tsx?raw";
import parentsRaw from "../../scenes/(dashboard)/list/parents/index.tsx?raw";
import spectatorsRaw from "../../scenes/(dashboard)/list/spectators/index.tsx?raw";
import { flat } from "./sourceText";

vi.mock("@/lib/firebase", () => ({ db: {} }));

// The People lists' badge for an open forgot-password request
// (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md D13).

const at = (ms: number) => ({ toMillis: () => ms }) as never;
const NOW = Date.UTC(2026, 11, 5);

describe("the badge", () => {
  it("names the two open states", () => {
    expect(passwordRequestBadge("requested").text).toBe(
      "Password change requested",
    );
    expect(passwordRequestBadge("approved").text).toBe("Change link sent");
  });

  it("links to the Password requests page, and is nothing without a request", () => {
    const html = (state?: "requested") =>
      renderToStaticMarkup(
        createElement(
          MemoryRouter,
          null,
          createElement(PasswordRequestBadge, { state }),
        ),
      );
    expect(html("requested")).toContain(
      'href="/dashboard/admin/password-requests"',
    );
    expect(html()).toBe("");
  });

  it("sits after the sign-in badge and before anything passed to the cell", () => {
    const out = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(
          "table",
          null,
          createElement(
            "tbody",
            null,
            createElement(
              "tr",
              null,
              createElement(
                PersonCell,
                {
                  person: {
                    name: "Ann",
                    loginState: "signed_in",
                    passwordRequest: "requested",
                  },
                },
                createElement("span", null, "Note"),
              ),
            ),
          ),
        ),
      ),
    );
    expect(out.indexOf("Signed in")).toBeLessThan(
      out.indexOf("Password change requested"),
    );
    expect(out.indexOf("Password change requested")).toBeLessThan(
      out.indexOf("<span>Note</span>"),
    );
  });
});

describe("the open requests", () => {
  it("keeps requested and approved ones by lower-case address, and drops expired ones", () => {
    const map = openRequestMap(
      [
        { email: "Ann@School.edu", status: "requested", requestedAt: at(NOW) },
        { email: "bob@school.edu", status: "approved", requestedAt: at(NOW) },
        { email: "cy@school.edu", status: "changed", requestedAt: at(NOW) },
        {
          email: "old@school.edu",
          status: "requested",
          requestedAt: at(NOW - REQUEST_LIFE_MS - 1),
        },
      ],
      NOW,
    );
    expect([...map]).toEqual([
      ["ann@school.edu", "requested"],
      ["bob@school.edu", "approved"],
    ]);
    expect(openRequestFor(map, " ANN@school.edu ")).toBe("requested");
    expect(openRequestFor(map, undefined)).toBeUndefined();
  });

  it("is one capped query, only for a school admin or spectator whose switch is open", () => {
    const hook = flat(hookRaw);
    expect(hook).toContain(
      flat('where("status", "in", ["requested", "approved"])'),
    );
    expect(hook).toContain(flat("limit(OPEN_MAX)"));
    expect(hook).not.toContain("orderBy(");
    expect(hook).toContain(
      flat('queryKey: ["passwordRequests", id ?? "", "open"]'),
    );
    expect(hook).toContain(flat("staleTime: LIST_STALE_MS"));
    expect(hook).toContain(
      flat("enabled: !!id && isForgotPasswordOpen(entry.data)"),
    );
    expect(hook).toContain(
      flat('role === "institution_admin" || role === "spectator" ? id : null'),
    );
    expect(hook).toContain(
      flat('institutionId !== "*" && DATA_MODE === "live"'),
    );
  });

  it("feeds all four People lists", () => {
    for (const [name, src] of Object.entries({
      studentsRaw,
      teachersRaw,
    }))
      expect(flat(src), name).toContain(
        flat("passwordRequest: openRequestFor(openRequests, u.email)"),
      );
    for (const [name, src] of Object.entries({ parentsRaw, spectatorsRaw }))
      expect(flat(src), name).toContain(
        flat(
          "<PasswordRequestBadge state={openRequestFor(openRequests, item.email)} />",
        ),
      );
    for (const src of [studentsRaw, teachersRaw, parentsRaw, spectatorsRaw])
      expect(src).toContain("const openRequests = useOpenPasswordRequests();");
  });
});
