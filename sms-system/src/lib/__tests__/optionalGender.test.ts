import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { FieldErrors, UseFormRegister } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { GenderField } from "../../components/forms/createUser/GenderField";
import OptionalGenderSelect from "../../components/forms/OptionalGenderSelect";
import type { CreateUserFormValues } from "../createUserSchema";
import {
  genderFormValue,
  genderToStore,
  optionalGenderField,
} from "../optionalGender";
import type { Role } from "@/types/people";

// Optional gender for teachers, parents and spectators (docs/miscellaneous-specs/PEOPLE_LIST_FILTERS_SPEC.md,
// section 8): the edit-form helpers, the Create Account field and the edit-form select.

describe("optionalGender helpers", () => {
  it("accepts Male, Female, blank or nothing, and rejects anything else", () => {
    for (const v of ["Male", "Female", "", undefined])
      expect(optionalGenderField.safeParse(v).success, String(v)).toBe(true);
    const bad = optionalGenderField.safeParse("Other");
    expect(bad.success).toBe(false);
  });

  it("turns a stored value into the form's value, and the form's value into what is saved", () => {
    expect(genderFormValue("Female")).toBe("Female");
    expect(genderFormValue(null)).toBe("");
    expect(genderFormValue(undefined)).toBe("");
    expect(genderFormValue("female")).toBe("");
    expect(genderToStore("Male")).toBe("Male");
    expect(genderToStore("")).toBeNull();
    expect(genderToStore(undefined)).toBeNull();
  });
});

// A stand-in for react-hook-form's register: enough for a static render.
const register = ((name: string) => ({
  name,
  onChange: async () => undefined,
  onBlur: async () => undefined,
  ref: () => undefined,
})) as unknown as UseFormRegister<CreateUserFormValues>;
const renderField = (
  selectedRole: Role,
  errors: FieldErrors<CreateUserFormValues> = {},
) =>
  renderToStaticMarkup(
    createElement(GenderField, { register, errors, selectedRole }),
  );

describe("GenderField on Create Account", () => {
  it("is required for a student, with no optional mark", () => {
    const html = renderField("student");
    expect(html).toContain('id="tour-create-user-gender"');
    expect(html).toContain(">Select gender</option>");
    expect(html).not.toContain("(optional)");
  });

  it.each([
    "senior_teacher",
    "regular_teacher",
    "parent",
    "spectator",
  ] as Role[])("is optional for a %s, blank reading Not recorded", (role) => {
    const html = renderField(role);
    expect(html).toContain("(optional)");
    expect(html).toContain(">Not recorded</option>");
  });

  it.each(["super_admin", "institution_admin"] as Role[])(
    "is not shown for a %s",
    (role) => {
      expect(renderField(role)).toBe("");
    },
  );

  it("marks the select invalid and shows the message when there is an error", () => {
    const html = renderField("student", {
      gender: { type: "custom", message: "Gender is required." },
    });
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Gender is required.");
  });
});

describe("OptionalGenderSelect on the teacher and parent edit forms", () => {
  const registration = {
    name: "gender",
    onChange: async () => undefined,
    onBlur: async () => undefined,
    ref: () => undefined,
  };

  it("ties its label to the select and offers Not recorded, Male and Female", () => {
    const html = renderToStaticMarkup(
      createElement(OptionalGenderSelect, {
        id: "teacher-gender",
        registration,
      }),
    );
    expect(html).toContain('for="teacher-gender"');
    expect(html).toContain('id="teacher-gender"');
    expect(html).toContain("Gender (optional)");
    expect(html).toMatch(
      /<option value="">Not recorded<\/option><option value="Male">Male<\/option><option value="Female">Female<\/option>/,
    );
    expect(html).toContain('aria-invalid="false"');
  });

  it("marks the select invalid and shows the message when there is an error", () => {
    const html = renderToStaticMarkup(
      createElement(OptionalGenderSelect, {
        id: "parent-gender",
        registration,
        error: "Please select a gender.",
      }),
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Please select a gender.");
  });
});
