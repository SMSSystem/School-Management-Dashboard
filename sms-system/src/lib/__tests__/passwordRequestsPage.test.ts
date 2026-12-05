import { describe, expect, it } from "vitest";
import actions from "../passwordRequestActions.ts?raw";
import page from "../../scenes/(dashboard)/admin/password-requests/index.tsx?raw";
import row from "../../scenes/(dashboard)/admin/password-requests/PasswordRequestRow.tsx?raw";
import approveDialog from "../../scenes/(dashboard)/admin/password-requests/ApproveRequestDialog.tsx?raw";
import rejectDialog from "../../scenes/(dashboard)/admin/password-requests/RejectRequestDialog.tsx?raw";
import switchBar from "../../scenes/(dashboard)/admin/password-requests/ForgotPasswordSwitchBar.tsx?raw";
import parts from "../../scenes/(dashboard)/admin/password-requests/PageParts.tsx?raw";
import decisions from "../../scenes/(dashboard)/admin/password-requests/useRequestDecisions.ts?raw";
import profileToggle from "../../components/ForgotPasswordToggle.tsx?raw";
import requestHooks from "../../hooks/usePasswordRequests.ts?raw";
import { flat } from "./sourceText";

// Pins on the Password requests page and its writes (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// sections 5.3 and 14.2): the order of an approval, nothing emailed on a rejection, no address in an audit entry, and
// what a stranger typed shown only as text.

function body(src: string, name: string): string {
  const start = src.indexOf(`export async function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const next = src.indexOf("\nexport ", start + 1);
  return src.slice(start, next === -1 ? undefined : next);
}

describe("the approval's order", () => {
  it("reads the request fresh, commits the batch, and only then asks Firebase to send", () => {
    const approve = body(actions, "approveRequest");
    const read = approve.indexOf("await assertWaiting(");
    const commit = approve.indexOf("await batch.commit()");
    const send = approve.indexOf("sendLink(");
    expect(read).toBeGreaterThan(-1);
    expect(read).toBeLessThan(commit);
    expect(commit).toBeLessThan(send);
  });

  it("adds a continue URL only from VITE_APP_URL, never from the page's own address", () => {
    expect(actions).not.toContain("window.location.origin");
    expect(flat(actions)).toContain(flat("if (appUrl)"));
    expect(flat(actions)).toContain(
      flat("else await sendPasswordResetEmail(auth, email);"),
    );
  });

  it("emails nothing on a rejection", () => {
    const reject = body(actions, "rejectRequest");
    expect(reject).toContain("await assertWaiting(");
    expect(reject).not.toContain("sendLink(");
    expect(reject).not.toContain("sendPasswordResetEmail");
  });

  it("writes each decision and the switch with its audit entry in one batch", () => {
    for (const name of [
      "approveRequest",
      "rejectRequest",
      "setForgotPasswordOpen",
    ]) {
      const fn = flat(body(actions, name));
      expect(fn, name).toContain(flat("writeBatch(db)"));
      expect(fn, name).toContain(flat("auditSet("));
    }
  });

  it("never puts the address in an audit entry's detail", () => {
    const details =
      actions.match(
        /`(Approved|Rejected|Opened|Closed)[^`]*`|"(Opened|Closed)[^"]*"/g,
      ) ?? [];
    expect(details.length).toBeGreaterThanOrEqual(2);
    for (const d of details) expect(d).not.toMatch(/email/i);
  });
});

describe("the page", () => {
  it("shows what a stranger typed as text only", () => {
    for (const src of [
      page,
      row,
      approveDialog,
      rejectDialog,
      switchBar,
      parts,
    ])
      expect(src).not.toContain("dangerouslySetInnerHTML");
  });

  it("writes nothing in mock and blank data modes", () => {
    expect(flat(page)).toContain(flat('const demo = DATA_MODE !== "live";'));
    expect(flat(page)).toContain(flat("useRequestDecisions(demo, nameOf)"));
    expect(flat(decisions)).toContain(
      flat("setNotice(demo ? DEMO_NOTICE : await work());"),
    );
    expect(flat(decisions)).toContain(
      flat("if (demo) return setNotice(DEMO_NOTICE);"),
    );
  });

  it("asks before closing from either switch, with the same words", () => {
    for (const src of [switchBar, profileToggle]) {
      expect(src).toContain("CLOSE_MESSAGE");
      expect(src).toContain("<ConfirmDialog");
    }
    expect(flat(profileToggle)).toContain(
      flat(
        "e.target.checked ? void toggle.setOpen(true) : setConfirming(true)",
      ),
    );
  });

  it("cleans up expired requests once per tab, not once per visit", () => {
    expect(flat(requestHooks)).toContain(
      flat("const key = `${institutionId}/${tab}`;"),
    );
    expect(flat(page)).toContain(
      flat("useExpiredCleanup(scope, tab, list.data?.expiredIds, canAct);"),
    );
  });
});
