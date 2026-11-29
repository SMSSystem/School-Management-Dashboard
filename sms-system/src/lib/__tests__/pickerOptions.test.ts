import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import PickerField from "../../components/forms/PickerField";
import { namedOptions, studentOptions } from "../pickerOptions";
import { scopeDefaults, scopeValues } from "../scopePickerValues";

// The shared picker field and its option lists (LESSON_PLANS_FEATURE_SPEC.md clean-up C3).

const look = { box: "box", label: "label", select: "select" };
const registration = {
  name: "termId",
  onChange: vi.fn(),
  onBlur: vi.fn(),
  ref: vi.fn(),
};

describe("option lists", () => {
  it("turns records into options, in the order given", () => {
    expect(
      namedOptions([
        { id: "b", name: "Term 2" },
        { id: "a", name: "Term 1" },
      ]),
    ).toEqual([
      { value: "b", label: "Term 2" },
      { value: "a", label: "Term 1" },
    ]);
    expect(studentOptions([{ uid: "u1", name: "Ann" }])).toEqual([
      { value: "u1", label: "Ann" },
    ]);
  });
});

describe("the picker field", () => {
  const render = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(PickerField, {
        name: "termId",
        label: "Term",
        placeholder: "Select a term",
        options: [{ value: "t1", label: "Term 1" }],
        registration,
        look,
        ...over,
      } as never),
    );

  it("ties its label to its select, with the placeholder first", () => {
    const out = render();
    expect(out).toContain('<label for="termId" class="label">Term</label>');
    expect(out).toContain('id="termId"');
    expect(out).toContain('name="termId"');
    expect(out.indexOf("Select a term")).toBeLessThan(
      out.indexOf("Term 1</option>"),
    );
  });

  it("shows the value it is given, a note after the label, and an error", () => {
    const out = render({
      value: "t1",
      labelNote: "(note)",
      error: "Term is required.",
    });
    expect(out).toContain('<option value="t1" selected="">');
    expect(out).toContain("Term (note)");
    expect(out).toContain("Term is required.");
  });
});

describe("the Result and Feedback forms' scope values", () => {
  it("start from the record being edited, or empty", () => {
    expect(
      scopeDefaults({
        subjectId: "s1",
        studentId: "u1",
        classId: "c1",
        termId: "t1",
        score: 5,
      }),
    ).toEqual({
      subjectId: "s1",
      studentId: "u1",
      classId: "c1",
      termId: "t1",
    });
    expect(scopeDefaults(undefined)).toEqual({
      subjectId: "",
      studentId: "",
      classId: "",
      termId: "",
    });
  });

  it("read watch()'s list back by field name, leaving out empty ones", () => {
    expect(scopeValues(["s1", "", undefined, "t1"])).toEqual({
      subjectId: "s1",
      termId: "t1",
    });
  });
});
