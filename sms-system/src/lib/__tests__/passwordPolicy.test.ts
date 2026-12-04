import { describe, expect, it } from "vitest";
import {
  PASSWORD_HINT,
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordProblem,
} from "../passwordPolicy";
import { createUserSchema } from "../createUserSchema";
import changePasswordSrc from "../../scenes/(auth)/change-password/index.tsx?raw";
import fieldsSrc from "../../components/NewPasswordFields.tsx?raw";
import { flat } from "./sourceText";

describe("password policy", () => {
  it("accepts 8 to 64 characters with a lowercase letter, an uppercase letter and a number", () => {
    expect(passwordProblem("Passw0rd")).toBeNull();
    expect(passwordProblem("Aa1" + "x".repeat(PASSWORD_MAX - 3))).toBeNull();
  });

  it("reports the first problem, in a fixed order", () => {
    expect(passwordProblem("")).toBe(
      `Password must be at least ${PASSWORD_MIN} characters.`,
    );
    expect(passwordProblem("Ab1")).toBe(
      "Password must be at least 8 characters.",
    );
    expect(passwordProblem("Aa1" + "x".repeat(PASSWORD_MAX - 2))).toBe(
      "Password must be 64 characters or less.",
    );
    expect(passwordProblem("PASSWORD1")).toBe(
      "Password needs at least one lowercase letter.",
    );
    expect(passwordProblem("password1")).toBe(
      "Password needs at least one uppercase letter.",
    );
    expect(passwordProblem("Passwordx")).toBe(
      "Password needs at least one number.",
    );
  });

  it("is the rule Create Account uses", () => {
    for (const value of [
      "",
      "Ab1",
      "PASSWORD1",
      "password1",
      "Passwordx",
      "Passw0rdOk",
    ]) {
      const result = createUserSchema.shape.password.safeParse(value);
      expect(
        result.success ? null : result.error.issues[0].message,
        value,
      ).toBe(passwordProblem(value));
    }
  });

  it("is the rule the Set a new password page uses, through the shared fields", () => {
    expect(changePasswordSrc).toContain('from "@/lib/passwordPolicy"');
    expect(flat(changePasswordSrc)).toContain(
      flat("return passwordProblem(value) ?? undefined;"),
    );
    expect(changePasswordSrc).toContain("<NewPasswordFields");
    expect(fieldsSrc).toContain("hint={PASSWORD_HINT}");
    expect(PASSWORD_HINT).toMatch(/8 characters/);
  });

  it("keeps the labels and ids the e2e helpers look for", () => {
    for (const text of [
      'label="New Password"',
      'label="Confirm New Password"',
      'id="newPassword"',
      'id="confirmPassword"',
    ]) {
      expect(fieldsSrc).toContain(text);
    }
    expect(fieldsSrc).toContain('autoComplete="new-password"');
  });
});
