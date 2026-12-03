import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SearchBox from "../../components/SearchBox";
import { searchKeyAction } from "../searchBox";
import teachersRaw from "../../scenes/(dashboard)/list/teachers/index.tsx?raw";
import studentsRaw from "../../scenes/(dashboard)/list/students/index.tsx?raw";
import parentsRaw from "../../scenes/(dashboard)/list/parents/index.tsx?raw";
import spectatorsRaw from "../../scenes/(dashboard)/list/spectators/index.tsx?raw";
import disciplinaryRaw from "../../scenes/(dashboard)/disciplinary-actions/index.tsx?raw";
import lessonNotesRaw from "../../scenes/(dashboard)/list/lesson-notes/index.tsx?raw";
import rubricFiltersRaw from "../../components/rubric/RubricListFilters.tsx?raw";
import registerRaw from "../../scenes/(auth)/register/index.tsx?raw";
import peopleBarRaw from "../../components/PeopleFilterBar.tsx?raw";

// The one search box every list uses (components/SearchBox.tsx, LESSON_PLANS_FEATURE_SPEC.md clean-up C2): a labelled
// search field in a search landmark, 44 px tall, with its own Clear button and Escape to clear.

const render = (value: string, tone?: "app" | "public") =>
  renderToStaticMarkup(
    createElement(SearchBox, {
      label: "Search by name",
      placeholder: "Search by name…",
      value,
      onChange: () => {},
      className: "flex-1",
      tone,
    }),
  );

describe("the search box", () => {
  it("is a labelled search field in a search landmark", () => {
    const html = render("");
    expect(html).toMatch(/^<div role="search" class="relative flex-1">/);
    expect(html).toContain('<span class="sr-only">Search by name</span>');
    expect(html).toContain('type="search"');
    expect(html).toContain('placeholder="Search by name…"');
    expect(html).toContain('autoComplete="off"');
    expect(html).toContain('enterKeyHint="search"');
  });

  it("is tall enough for a finger, and hides the browser's own clear icon", () => {
    const html = render("");
    expect(html).toContain("min-h-11");
    expect(html).toContain(
      "[&amp;::-webkit-search-cancel-button]:appearance-none",
    );
  });

  it("shows its Clear button only when there is text", () => {
    expect(render("")).not.toContain("Clear search");
    const html = render("ann");
    expect(html).toContain('aria-label="Clear search"');
    expect(html).toContain('type="button"');
    expect(html).toContain("h-11 w-11");
  });

  it("keeps the registration page's own look", () => {
    const html = render("", "public");
    expect(html).toContain("bg-slate-50");
    expect(html).not.toContain("dark:");
    expect(render("")).toContain("dark:bg-gray-900");
  });
});

describe("the Escape key", () => {
  it("clears a box with text, and otherwise does nothing of its own", () => {
    expect(searchKeyAction("Escape", "ann")).toBe("clear");
    expect(searchKeyAction("Escape", "")).toBe("none");
    expect(searchKeyAction("Enter", "ann")).toBe("none");
    expect(searchKeyAction("a", "ann")).toBe("none");
  });
});

describe("every list uses it", () => {
  // The four people lists draw their search box through the shared PeopleFilterBar
  // (PEOPLE_LIST_FILTERS_SPEC.md): each page must use the bar, and the bar the shared box.
  const peopleLists: Record<string, string> = {
    teachers: teachersRaw,
    students: studentsRaw,
    parents: parentsRaw,
    spectators: spectatorsRaw,
  };

  it.each(Object.entries(peopleLists))("%s draws its search through the shared people filter bar", (_name, raw) => {
    expect(raw).toContain("<PeopleFilterBar");
    expect(raw).not.toContain("<input");
  });

  const pages: Record<string, string> = {
    peopleFilterBar: peopleBarRaw,
    disciplinary: disciplinaryRaw,
    lessonNotes: lessonNotesRaw,
    rubrics: rubricFiltersRaw,
    register: registerRaw,
  };

  it.each(Object.entries(pages))(
    "%s has the shared box and no search input of its own",
    (_name, raw) => {
      expect(raw).toContain("<SearchBox");
      expect(raw).not.toMatch(/placeholder="Search[^"]*"\s*\n?\s*className/);
      expect(raw).not.toContain(
        '<input\n          type="text"\n          autoComplete="off"\n          value={search}',
      );
    },
  );

  it("keeps each placeholder that the end-to-end tests look for", () => {
    // One bar for the four people lists, so one placeholder covers Teachers, Students, Parents and Spectators.
    expect(peopleBarRaw).toContain('placeholder="Search by name…"');
    expect(rubricFiltersRaw).toContain('label="Search rubrics"');
    expect(registerRaw).toContain('tone="public"');
  });
});
