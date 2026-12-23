import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import publicCard from "../../components/PublicCard.tsx?raw";
import institutionSelect from "../../components/InstitutionSelect.tsx?raw";
import loginForm from "../../scenes/(auth)/login/LoginFormView.tsx?raw";
import forgotPage from "../../scenes/(auth)/forgot-password/index.tsx?raw";
import forgotSteps from "../../scenes/(auth)/forgot-password/ForgotPasswordSteps.tsx?raw";
import { flat } from "./sourceText";

// The wide two-column card (login page redesign L5–L8, v2.121.0): the sign-in form and the forgot-password page's first
// step open into two columns from a 64rem window. CSS imported with ?raw goes through Vite, so read index.css itself.
const css = flat(
  readFileSync(new URL("../../index.css", import.meta.url), "utf8"),
);
const card = flat(publicCard);
const login = flat(loginForm);
const forgot = flat(forgotPage);

const block = (start: string) => {
  const at = css.indexOf(flat(start));
  expect(at).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf(flat("@keyframes"), at + 1));
};

describe("the wide card's CSS", () => {
  const wide = block("@media (width >= 64rem) {");

  it("applies only from a 64rem window, so phones and tablets keep one column", () => {
    expect(wide).toContain(flat(".public-split { display: grid;"));
  });

  it("is 75% of the window, never wider than 64 units, in dvw", () => {
    expect(wide).toContain(
      flat(
        ".public-split-card[data-wide] { max-width: min(75dvw, calc(var(--public-unit) * 64)); }",
      ),
    );
  });

  it("opens the right column from 0fr to 1fr, with minmax on both tracks so it can animate", () => {
    expect(wide).toContain(
      flat("grid-template-columns: minmax(0, 1fr) minmax(0, 0fr);"),
    );
    expect(wide).toContain(
      flat("grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);"),
    );
  });

  it("widens over 0.4s, then fades the fields in over 0.2s, only when motion is allowed", () => {
    const motion = css.slice(
      css.indexOf(
        flat(
          "@media (width >= 64rem) and (prefers-reduced-motion: no-preference) {",
        ),
      ),
    );
    expect(motion).toContain(
      flat("transition: max-width 0.4s cubic-bezier(0.22, 1, 0.36, 1);"),
    );
    expect(motion).toContain(
      flat(
        "transition: grid-template-columns 0.4s cubic-bezier(0.22, 1, 0.36, 1);",
      ),
    );
    expect(motion).toContain(
      flat(
        ".public-split-reveal > * { animation: public-split-in 0.2s ease-out 0.4s both; }",
      ),
    );
  });
});

describe("PublicCard's split layout", () => {
  it("makes the card's body the one form, wrapping both columns", () => {
    expect(card).toContain(
      flat(
        '<form className="public-split" onSubmit={formProps.onSubmit} noValidate={formProps.noValidate} >',
      ),
    );
  });

  it("puts the right column after the left in the source, so the reading order matches the screen", () => {
    expect(card.indexOf('className="public-split-left"')).toBeGreaterThan(-1);
    expect(card.indexOf("public-split-right")).toBeGreaterThan(
      card.indexOf('className="public-split-left"'),
    );
  });

  it("keeps the fields in the left column while the card is narrow, and in the right one while wide", () => {
    expect(card).toContain(
      flat("{!wide && ( <FieldList spaced={Boolean(aside)} footer={footer}>"),
    );
    expect(card).toContain(
      flat("<FieldList footer={footer}>{children}</FieldList>"),
    );
  });

  it("puts the footer after the field list, so its own top margin sets the gap", () => {
    expect(card).toContain(
      flat(
        '{hasFields && ( <div className={spaced ? "mt-5 space-y-5" : "space-y-5"}> {children} </div> )} {footer}',
      ),
    );
  });

  it("fades the fields in only when the card widens after the page opened", () => {
    expect(card).toContain(
      flat("if (wide !== prevWide) { setPrevWide(wide); setReveal(wide); }"),
    );
  });
});

describe("the sign-in form", () => {
  it("has no form of its own: PublicCard is the form", () => {
    expect(login).not.toContain("<form");
    expect(login).toContain(flat("formProps={{ onSubmit, noValidate: true }}"));
  });

  it("opens wide on the first pick and never closes again (L6)", () => {
    expect(login).toContain(flat("if (id) setWide(true);"));
    expect(login).not.toContain("setWide(false)");
  });

  it("asks for an institution in the right column when the placeholder is picked again", () => {
    expect(login).toContain("Choose your institution to continue");
  });
});

describe("the forgot-password page", () => {
  it("is wide on the first step only, and the form only there", () => {
    expect(forgot).toContain(flat("wide={details}"));
    expect(forgot).toContain(
      flat(
        'const details = step === "details"; return ( <PublicCard ref={headingRef} layout="split" wide={details} formProps={details ? { onSubmit: onContinue, noValidate: true } : undefined}',
      ),
    );
    expect(flat(forgotSteps)).not.toContain("<form");
  });
});

describe("the links under the fields", () => {
  it("are the card's footer, not part of the field list", () => {
    expect(forgot).toContain(flat("footer={<BackToSignIn to={backTo} />}"));
    expect(login).toContain(
      flat(
        "footer={failedAttempts >= 3 && <ForgotPasswordHint {...forgotProps} />}",
      ),
    );
  });
});

describe("the Institution box's help line", () => {
  it("is read out with the box, beside any error", () => {
    const select = flat(institutionSelect);
    expect(select).toContain(
      flat('[hint && hintId, error && errorId].filter(Boolean).join(" ")'),
    );
    expect(select).toContain(flat("aria-describedby={describedBy}"));
  });

  it("shows on both pages", () => {
    expect(login).toContain(flat("hint={INSTITUTION_HINT}"));
    expect(flat(forgotSteps)).toContain(flat("hint={INSTITUTION_HINT}"));
    expect(flat(institutionSelect)).toContain(
      'INSTITUTION_HINT = "Not sure which to pick? Ask your school."',
    );
  });
});
