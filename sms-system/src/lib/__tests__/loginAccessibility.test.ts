import { describe, expect, it } from "vitest";
import loginFields from "../../scenes/(auth)/login/LoginCredentialFields.tsx?raw";
import loginForm from "../../scenes/(auth)/login/LoginFormView.tsx?raw";
import changePassword from "../../scenes/(auth)/change-password/index.tsx?raw";
import passwordField from "../../components/PasswordField.tsx?raw";
import publicCard from "../../components/PublicCard.tsx?raw";
import e2eHelpers from "../../../e2e/helpers.ts?raw";
import { flat } from "./sourceText";

// The accessibility wiring of the signed-out pages (login page redesign, PR 1). Vitest here has no DOM, so these pin
// the source: each error is linked to its box and announced, the email box is the password manager's username, and the
// e2e login helper still finds the error text by the class the pages use.

const fields = flat(loginFields);
const form = flat(loginForm);
const password = flat(passwordField);

describe("the login form's boxes", () => {
  it("marks the email box as the username and links its error", () => {
    expect(fields).toContain(flat('autoComplete="username"'));
    expect(fields).toContain(
      flat("aria-invalid={errors.email ? true : undefined}"),
    );
    expect(fields).toContain(
      flat('aria-describedby={errors.email ? "email-error" : undefined}'),
    );
    expect(fields).toContain(flat('<p id="email-error" role="alert"'));
  });

  it("uses the shared password box, which links and announces its error", () => {
    expect(fields).toContain(flat('autoComplete="current-password"'));
    expect(password).toContain(flat("aria-invalid={error ? true : undefined}"));
    expect(password).toContain(
      flat("aria-describedby={note ? noteId : undefined}"),
    );
    expect(password).toContain(flat('<p id={noteId} role="alert"'));
    expect(password).toContain(
      flat('aria-label={shown ? "Hide password" : "Show password"}'),
    );
  });
});

describe("the form-wide errors", () => {
  it("are announced on the login page and on Set a new password", () => {
    expect(form).toContain(
      flat('<div role="alert" className={PUBLIC_ALERT_CLS}>'),
    );
    expect(flat(changePassword)).toContain(
      flat('<div role="alert" className={PUBLIC_ALERT_CLS}>'),
    );
  });
});

describe("the login page's logo", () => {
  it("is named after the chosen school, or the platform", () => {
    expect(form).toContain(
      flat(
        'alt={logo ? `${selectedInstitution?.name} logo` : "Platform logo"}',
      ),
    );
  });
});

describe("the e2e login helper", () => {
  // The colours are tokens since the dark mode (public-theme.css): field errors are text-danger, and the form-wide
  // alert's text (such as "already signed in") is text-alert-ink.
  it("reads sign-in errors by the classes the shared field errors and the alert use", () => {
    const errorCls = /export const PUBLIC_ERROR_CLS =\s*"([^"]+)"/.exec(
      publicCard,
    )?.[1];
    expect(errorCls).toBeDefined();
    expect(errorCls).toContain("text-danger");
    expect(e2eHelpers).toContain("p.text-danger");
    expect(loginForm).toContain('<p className="text-sm text-alert-ink">');
    expect(e2eHelpers).toContain("p.text-alert-ink");
  });
});
