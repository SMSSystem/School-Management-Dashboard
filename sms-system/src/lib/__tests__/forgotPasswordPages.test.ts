import { describe, expect, it } from "vitest";
import forgotPage from "../../scenes/(auth)/forgot-password/index.tsx?raw";
import forgotSteps from "../../scenes/(auth)/forgot-password/ForgotPasswordSteps.tsx?raw";
import changePage from "../../scenes/(auth)/password-change-link/index.tsx?raw";
import loginFields from "../../scenes/(auth)/login/LoginCredentialFields.tsx?raw";
import loginForm from "../../scenes/(auth)/login/LoginFormView.tsx?raw";
import forgotLink from "../../components/ForgotPasswordLink.tsx?raw";
import { appSource } from "./appSource";
import { flat } from "./sourceText";

// The signed-out forgot-password pages (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md, sections 5,
// 16 and 17.3). Vitest here has no DOM, so these pin the source for the promises the pages make.

const forgot = flat(forgotPage + forgotSteps);
const change = flat(changePage);

describe("the forgot-password request page", () => {
  it("ends every outcome on the same step, without echoing the address", () => {
    // The write's catch logs the error code only (never the address) and falls through to the same setStep as success.
    expect(forgot).toContain(
      flat(
        'console.warn("The password request was not saved:", errorCode(err));',
      ),
    );
    expect(forgotPage).not.toMatch(/console\.\w+\([^)]*email/);
    expect(forgot.match(/setStep\("received"\)/g)).toHaveLength(1);
    // The address is only ever an input's value, never shown as text.
    expect(forgotSteps).not.toMatch(/>\s*\{(fields\.)?email\}/);
  });

  it("writes nothing outside live data", () => {
    expect(forgot).toContain(flat('if (DATA_MODE === "live") {'));
    expect(forgot).toContain("Demo mode: nothing was sent.");
  });

  it("helps autofill and phone keyboards on the email field", () => {
    for (const attr of [
      'type="email"',
      'inputMode="email"',
      'autoComplete="email"',
      'autoCapitalize="none"',
    ]) {
      expect(forgotSteps).toContain(attr);
    }
  });

  it("never renders typed text as HTML, and has no Sign In button", () => {
    expect(forgotPage + forgotSteps + changePage).not.toContain(
      "dangerouslySetInnerHTML",
    );
    expect(forgotSteps).not.toMatch(/<button[^>]*>[^<]*sign in/i);
    expect(changePage).not.toMatch(/<button[^>]*>[^<]*sign in/i);
  });
});

describe("the change-link page", () => {
  it("takes the code out of the address bar during the first render", () => {
    expect(change).toContain(
      flat('window.history.replaceState(null, "", "/password/change");'),
    );
    expect(change).toContain(flat("useState<LinkParams>(takeLinkParams)"));
  });

  it("never logs or reports the code, the link or the new password", () => {
    expect(changePage).not.toMatch(/console\.|reportError|toast/);
  });

  it("checks continueUrl before using it, and lets password managers know the account", () => {
    expect(change).toContain("parseContinueUrl(query.get(");
    expect(change).toContain(flat('autoComplete="username"'));
    expect(change).toContain(flat(".catch(() => undefined);"));
  });
});

describe("the sign-in page's link", () => {
  it("shows only when the institution has the switch on, and never for platform administrators", () => {
    expect(flat(forgotLink)).toContain(
      flat("if (!isForgotPasswordOpen(institution)) return null;"),
    );
    expect(forgotLink).toContain(
      "Platform administrators: contact the platform owner.",
    );
    expect(forgotLink).toContain("state={{ email }}");
    expect(forgotLink).not.toContain("<button");
  });

  it("is on the password row, under the email in first-login mode, and in the three-failure hint", () => {
    const loginPage = loginFields + loginForm;
    expect(
      loginPage.match(/<ForgotPasswordLink \{\.\.\.forgotProps\} \/>/g),
    ).toHaveLength(2);
    // The hint shows after three failed tries (SignInActions, in the wide card's right column since v2.121.0).
    expect(flat(loginPage)).toContain(flat("showHint={failedAttempts >= 3}"));
    expect(flat(loginPage)).toContain(
      flat("{showHint && <ForgotPasswordHint {...forgotProps} />}"),
    );
  });

  it("has routes: the request page sends signed-in visitors to the dashboard, the change page does not", () => {
    const routes = flat(appSource);
    expect(routes).toContain(
      flat(
        'path="/password/forgot/:institutionId" element={!loading && user ? <Navigate to="/dashboard" replace /> : <ForgotPasswordPage />}',
      ),
    );
    expect(routes).toContain(
      flat(
        '<Route path="/password/change" element={<PasswordChangeLinkPage />} />',
      ),
    );
    expect(routes).toContain(flat('location.pathname.startsWith("/password")'));
  });
});
