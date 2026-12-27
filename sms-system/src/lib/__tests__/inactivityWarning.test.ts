import { describe, expect, it } from "vitest";
import { inactivityText } from "../inactivityText";
import { countdownLeft, WARNING_LEAD_MS } from "../inactivityClock";
import dialogRaw from "../../components/InactivityWarningDialog.tsx?raw";
import guardRaw from "../../components/InactivityGuard.tsx?raw";
import shellRaw from "../../components/DialogShell.tsx?raw";
import { readFileSync } from "node:fs";
import { flat } from "./sourceText";

// CSS is read from disk: a ?raw import of a stylesheet comes back empty in the tests.
const cssRaw = readFileSync(
  new URL("../../inactivity-warning.css", import.meta.url),
  "utf8",
);
const indexCssRaw = readFileSync(
  new URL("../../index.css", import.meta.url),
  "utf8",
);

// The inactivity countdown dialog (docs/miscellaneous-specs/INACTIVITY_WARNING_SPEC.md). The clock and "only Stay
// keeps the session" are tested with the hook in inactivityClock.test.ts.

const dialog = flat(dialogRaw);
const css = flat(cssRaw);

describe("the wording", () => {
  it("says what happens and when, in seconds, with one second in the singular", () => {
    expect(inactivityText.title).toBe("Are you still there?");
    expect(inactivityText.message(30, "sign-out")).toBe(
      "You've been inactive, so you'll be signed out in 30 seconds.",
    );
    expect(inactivityText.message(1, "lock")).toBe(
      "You've been inactive, so the screen will lock in 1 second.",
    );
    expect(inactivityText.unit(1)).toBe("second");
    expect(inactivityText.unit(2)).toBe("seconds");
  });

  it("names the buttons in the app's words: Sign Out for leaving, Stay signed in for staying", () => {
    expect(inactivityText.stay).toBe("Stay signed in");
    expect(inactivityText.signOut).toBe("Sign Out");
    expect(inactivityText.lockNow).toBe("Lock now");
  });

  it("counts down in the tab's title, padded to two digits", () => {
    // "(0:SS)" holds only while the countdown is shorter than a minute
    expect(WARNING_LEAD_MS).toBeLessThan(60_000);
    expect(inactivityText.tabTitle(25, "sign-out", "School")).toBe(
      "(0:25) Signing out · School",
    );
    expect(inactivityText.tabTitle(5, "lock", "School")).toBe(
      "(0:05) Locking · School",
    );
  });

  it("explains an inactivity sign-out on the login page", () => {
    expect(inactivityText.signedOut).toBe(
      "You were signed out because you were inactive.",
    );
  });
});

describe("the ring", () => {
  it("is whole at 30 seconds, empty at zero, and never past either end", () => {
    expect(countdownLeft(30)).toBe(1);
    expect(countdownLeft(15)).toBe(0.5);
    expect(countdownLeft(0)).toBe(0);
    expect(countdownLeft(40)).toBe(1);
    expect(countdownLeft(-1)).toBe(0);
    expect(dialog).toContain(
      flat("strokeDashoffset={RING_LENGTH * (1 - countdownLeft(secondsLeft))}"),
    );
  });
});

describe("the dialog", () => {
  it("is an alert dialog in the top layer with the urgent backdrop, and Escape keeps the session", () => {
    expect(dialog).toContain(
      flat(
        "title={inactivityText.title} onClose={onStay} alert urgent describedBy={descriptionId}",
      ),
    );
    expect(flat(shellRaw)).toContain(
      flat('"data-urgent": look.urgent || undefined,'),
    );
  });

  it("focuses Stay signed in, and offers Sign Out, or Lock now when the tab would lock", () => {
    expect(dialog).toContain(flat('data-autofocus="" onClick={onStay}'));
    expect(dialog).toContain(
      flat(
        '{action === "lock" ? inactivityText.lockNow : inactivityText.signOut}',
      ),
    );
  });

  it("asks about unsaved changes before a Sign Out or Lock now the person pressed, as the header's buttons do", () => {
    // but not about unsent register saves, which stay on the device
    expect(dialog).not.toContain("unsentCount");
    expect(dialog).toContain(
      flat('if (uid) confirmLeave(() => lockTab(uid, "manual"));'),
    );
    expect(dialog).toContain(flat("confirmLeave(onSignOut);"));
    // and the question they asked for stays on top of the countdown
    const signOutAt = dialog.indexOf(flat("confirmLeave(onSignOut);"));
    expect(signOutAt).toBeGreaterThan(-1);
    expect(dialog.indexOf(flat("raise.current = false;"))).toBeLessThan(
      signOutAt,
    );
  });

  it("hides the big number and the ring from screen readers, and speaks once at ten seconds", () => {
    expect(dialog).toContain(
      flat('<div className="inactivity-countdown" aria-hidden="true">'),
    );
    expect(dialog).toContain(
      flat('<p className="sr-only" aria-live="polite">'),
    );
    expect(dialog).toContain(
      flat('{secondsLeft <= 10 ? inactivityText.tenLeft : ""}'),
    );
  });

  it("gives the tab its own title back when it closes", () => {
    expect(dialog).toContain(flat("original.current = document.title;"));
    expect(dialog).toContain(
      flat("if (original.current !== null) document.title = original.current;"),
    );
  });

  it("opens again on top when another dialog opens by itself over it", () => {
    expect(dialog).toContain(
      flat("if (allowed.current) setGeneration((g) => g + 1);"),
    );
    expect(dialog).toContain(flat("key={generation}"));
  });

  it("goes back to staying on top once the question the person asked for closes (Cancel)", () => {
    const onTop = dialog.slice(
      dialog.indexOf(flat("if (frame.contains(top)) {")),
      dialog.indexOf(flat("if (allowed.current) setGeneration")),
    );
    expect(onTop).toContain(flat("allowed.current = true;"));
    expect(onTop).toContain("return;");
  });

  it("is loaded with the app, never on demand, and drawn by the guard only while there is a warning", () => {
    expect(guardRaw).toContain(
      'import InactivityWarningDialog from "@/components/InactivityWarningDialog";',
    );
    expect(guardRaw).not.toMatch(/lazy\(|import\(/);
    expect(flat(guardRaw)).toContain(flat("if (!warning) return null;"));
  });
});

describe("the look", () => {
  it("blurs and darkens the page behind, with the prefix Safari needs, in vw because ::backdrop may not inherit", () => {
    expect(indexCssRaw).toContain('@import "./inactivity-warning.css";');
    expect(css).toContain(
      flat("-webkit-backdrop-filter: blur(max(6px, 0.4vw));"),
    );
    expect(css).toContain(flat("backdrop-filter: blur(max(6px, 0.4vw));"));
    expect(css).not.toMatch(/::backdrop\s*\{[^}]*var\(/);
  });

  it("drops the blur where it isn't supported, or less transparency or forced colours are asked for", () => {
    expect(css).toContain(
      flat(
        "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))",
      ),
    );
    expect(css).toContain(
      flat(
        "@media (prefers-reduced-transparency: reduce), (forced-colors: active)",
      ),
    );
  });

  it("sizes the countdown with the dialog's unit, capped for narrow phones, with digits that don't jiggle", () => {
    expect(css).toContain(
      flat("font-size: min(calc(var(--dialog-unit) * 4), 18vw);"),
    );
    expect(css).toContain(flat("font-variant-numeric: tabular-nums;"));
  });

  it("moves the ring only where the device allows motion, and keeps it visible in forced colours", () => {
    expect(css).toContain(
      flat(
        "@media (prefers-reduced-motion: no-preference) { .inactivity-ring-bar { transition: stroke-dashoffset 1s linear; } }",
      ),
    );
    expect(css).toContain(flat("stroke: CanvasText;"));
  });
});
