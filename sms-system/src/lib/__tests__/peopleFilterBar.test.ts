import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LetterFilter from "../../components/LetterFilter";
import AddPersonLink from "../../components/AddPersonLink";
import letterRaw from "../../components/LetterFilter.tsx?raw";
import barRaw from "../../components/PeopleFilterBar.tsx?raw";
import hookRaw from "../../hooks/usePeopleListFilters.ts?raw";
import chipsRaw from "../../components/SubjectFilterChips.tsx?raw";
import studentsRaw from "../../scenes/(dashboard)/list/students/index.tsx?raw";
import teachersRaw from "../../scenes/(dashboard)/list/teachers/index.tsx?raw";
import parentsRaw from "../../scenes/(dashboard)/list/parents/index.tsx?raw";
import spectatorsRaw from "../../scenes/(dashboard)/list/spectators/index.tsx?raw";
import { appSource } from "./appSource";
import { flat } from "./sourceText";

// The shared filter bar on the four people lists (PEOPLE_LIST_FILTERS_SPEC.md, sections 5 to 7): the letter
// toolbar's accessibility, the "+" link, which filters each page offers, and the teachers' redirect.

const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

describe("the letter toolbar", () => {
  const html = renderToStaticMarkup(
    createElement(LetterFilter, {
      active: "C",
      enabled: new Set(["A", "C"]),
      onChange: () => {},
    }),
  );

  it("is a named toolbar of toggle buttons: All, A to Z, then #", () => {
    expect(html).toContain('role="toolbar"');
    expect(html).toContain('aria-label="Filter by first letter"');
    expect(html.match(/<button/g)).toHaveLength(28);
    expect(html).toContain('aria-label="Other characters, no matches"');
  });

  it("marks the pressed letter, and dims letters nobody matches without removing them", () => {
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="C"/);
    expect(html).toMatch(
      /aria-pressed="false"[^>]*aria-disabled="true"[^>]*aria-label="B, no matches"/,
    );
    expect(html).not.toMatch(/aria-label="A, no matches"/);
    expect(html).not.toContain(" disabled=");
  });

  it("has one Tab stop, on the pressed chip", () => {
    expect(html.match(/tabindex="0"/gi)).toHaveLength(1);
    expect(html).toMatch(/tabindex="0"[^>]*aria-pressed="true"/i);
  });

  it("shows pressed by more than colour, at 4.5:1 or more (sky-700, not sky-600)", () => {
    expect(letterRaw).toContain(
      "bg-sky-700 border-sky-700 text-white font-semibold",
    );
    expect(letterRaw).toContain(
      '<Check className="h-3.5 w-3.5" aria-hidden="true" />',
    );
    expect(letterRaw).not.toContain("sky-600");
    expect(chipsRaw).toContain('"bg-sky-700 border-sky-700 text-white"');
    expect(chipsRaw).not.toContain("bg-sky-600");
  });

  it("swipes sideways on phones, scrolls only itself, and is smooth only without reduced motion", () => {
    expect(letterRaw).toContain(
      "overflow-x-auto snap-x snap-proximity overscroll-x-contain",
    );
    expect(letterRaw).toContain('"(prefers-reduced-motion: no-preference)"');
    expect(letterRaw).toContain("box.scrollTo(");
    expect(letterRaw).not.toContain("scrollIntoView");
    expect(css).toMatch(/\.letter-filter \{\s*scrollbar-width: thin;/);
    // pan-x would block scrolling the page up and down, and pinch-zoom, from a touch on the row.
    expect(css).not.toContain("touch-action: pan-x");
    expect(css).toMatch(
      /@media \(pointer: coarse\) \{\s*\.letter-chip \{\s*min-width: 2\.75rem;\s*min-height: 2\.75rem;/,
    );
  });
});

describe("the add link", () => {
  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      null,
      createElement(AddPersonLink, {
        state: { initialRole: "student" },
        label: "Add new student",
      }),
    ),
  );

  it("is one link to Create Account, named, 44 px, with no button inside", () => {
    expect(html).toContain('href="/dashboard/create-user"');
    expect(html).toContain('aria-label="Add new student"');
    expect(html).toContain("h-11 w-11");
    expect(html).not.toContain("<button");
  });

  it("replaces the old link-wrapped button on every people list", () => {
    for (const raw of [studentsRaw, teachersRaw, parentsRaw, spectatorsRaw]) {
      expect(raw).toContain("<AddPersonLink");
      expect(raw).not.toContain('title="Add new');
    }
  });
});

describe("the bar and the hook", () => {
  it("draws a heading at every width (it was hidden on phones)", () => {
    expect(barRaw).toContain(
      '<h1 className="text-lg font-semibold">{heading}</h1>',
    );
    for (const raw of [studentsRaw, teachersRaw, parentsRaw, spectatorsRaw]) {
      expect(raw).not.toContain("hidden md:block text-lg");
    }
  });

  it("offers Clear all only while something is narrowed, and sends focus back to the search", () => {
    expect(barRaw).toContain("{list.activeCount > 0 && (");
    expect(barRaw).toContain("Clear all filters ({list.activeCount} active)");
    expect(barRaw).toContain(
      'searchArea.current?.querySelector("input")?.focus();',
    );
  });

  it("ignores a remembered choice for a filter the viewer is not shown", () => {
    expect(hookRaw).toContain(
      "const signIn = show.signIn ? oneOf(signInChoice, SIGN_IN_IDS) : ALL;",
    );
    expect(hookRaw).toContain(
      "const gender = show.gender ? oneOf(genderChoice, GENDER_IDS) : ALL;",
    );
  });

  it("gives Signed in to admins only, and Gender on all four lists (PR B)", () => {
    for (const raw of [studentsRaw, teachersRaw, parentsRaw]) {
      expect(flat(raw)).toContain(
        flat(
          "const show = { gender: newFilters, signIn: isAdmin && newFilters, letters: newFilters };",
        ),
      );
    }
    expect(flat(spectatorsRaw)).toContain(
      flat("const show = { gender: true, signIn: true, letters: true };"),
    );
    // Each list also shows the column the filter reads, blank as "—".
    for (const raw of [teachersRaw, parentsRaw, spectatorsRaw]) {
      expect(flat(raw)).toContain(flat('{item.gender || "—"}'));
    }
    for (const raw of [studentsRaw, teachersRaw, parentsRaw]) {
      expect(raw).toContain("const isAdmin = canManage(role);");
      expect(raw).toContain('const newFilters = role !== "super_admin";');
    }
  });
});

describe("the teachers' redirect", () => {
  it("sends a teacher away from the Teachers and Parents lists, whose rows they cannot read", () => {
    for (const page of ["TeacherListPage", "ParentListPage"]) {
      expect(flat(appSource)).toContain(
        flat(
          `isTeacherRole(role) ? ( <Navigate to="/dashboard" replace /> ) : ( <${page} /> )`,
        ),
      );
    }
  });
});
