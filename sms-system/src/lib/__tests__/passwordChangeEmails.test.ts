import { describe, expect, it } from "vitest";
import {
  changeNoticeSettings,
  parseEmailSettings,
} from "../loginEmail/emailSettings";
import {
  buildChangedNoticeParams,
  buildHeadsUpParams,
} from "../passwordChange/payload";
import {
  adminAccountEmailBlock,
  changeEmailBlockReason,
  monthStartIso,
  rowEmailKind,
} from "../passwordChange/eligibility";
import { diffChangedFields, STUDENT_EDIT_FIELDS } from "../profileEditDiff";
import {
  CHANGE_LINK_SENDER,
  CHANGE_LINK_SENDER_NAME,
  CHANGE_LINK_SUBJECT,
} from "../passwordRequests";
import emails from "../passwordChangeEmails.ts?raw";
import decisions from "../../scenes/(dashboard)/admin/password-requests/useRequestDecisions.ts?raw";
import rowEmail from "../../scenes/(dashboard)/admin/password-requests/RowEmailActions.tsx?raw";
import forgotSteps from "../../scenes/(auth)/forgot-password/ForgotPasswordSteps.tsx?raw";
import template from "../../../docs/email-templates/password-change-email.html?raw";
import { flat } from "./sourceText";

// The password-change emails (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §5.3, §5.5 and §10):
// the change template's settings, the wording, who may be emailed, and the order of the sends.

const STORED = {
  enabled: true,
  emailjs: { publicKey: "pk", serviceId: "svc", templateId: "first" },
  portalName: "GENR8-3D Portal",
  replyTo: "office@school.edu",
};

describe("the change template's settings", () => {
  it("keeps changeTemplateId, and aims a copy at it without touching the first-login template", () => {
    const settings = parseEmailSettings({
      ...STORED,
      changeTemplateId: " change ",
    })!;
    expect(settings.changeTemplateId).toBe("change");
    const change = changeNoticeSettings(settings)!;
    expect(change.emailjs.templateId).toBe("change");
    expect(settings.emailjs.templateId).toBe("first");
  });

  it("is null without a change template or without usable settings", () => {
    expect(changeNoticeSettings(parseEmailSettings(STORED))).toBeNull();
    expect(changeNoticeSettings(null)).toBeNull();
    expect(
      parseEmailSettings({ ...STORED, enabled: false, changeTemplateId: "c" }),
    ).toBeNull();
  });
});

describe("the wording", () => {
  const settings = parseEmailSettings(STORED)!;
  const input = {
    appUrl: "https://app.example.com/",
    institutionId: "inst 1",
    institutionName: "Hill School",
    email: "ann@school.edu",
    name: "Ann Brown",
    settings,
  };

  it("names Firebase's sender and subject in the heads-up and links to the school's sign-in page", () => {
    const p = buildHeadsUpParams(input);
    expect(p.body_1).toContain(
      `${CHANGE_LINK_SENDER_NAME} (${CHANGE_LINK_SENDER})`,
    );
    expect(p.body_1).toContain(`"${CHANGE_LINK_SUBJECT}"`);
    expect(p.body_1).not.toContain("Reset your password");
    expect(p.body_1).toContain("expires in 1 hour");
    expect(p.intro).toContain("Hill School");
    expect(p.intro).toContain("Nothing has changed on your account yet.");
    expect(p).not.toHaveProperty("headline");
    expect(p).not.toHaveProperty("button_label");
    expect(p.button_url).toBe("https://app.example.com/login/inst%201");
    expect(p.logo_url).toBe("https://app.example.com/apple-touch-icon.png");
    expect(p.reply_to).toBe("office@school.edu");
  });

  it("dates the notice and names the reply address, or leaves it out", () => {
    const p = buildChangedNoticeParams({
      ...input,
      changedOn: "5 December 2026",
    });
    expect(p.intro).toContain("5 December 2026");
    expect(p.body_2).toContain("office@school.edu");
    const { replyTo: _omit, ...noReply } = settings;
    void _omit;
    const q = buildChangedNoticeParams({
      ...input,
      settings: noReply,
      changedOn: "5 December 2026",
    });
    expect(q.body_2).toBe(
      "If you did not change it, contact Hill School straight away.",
    );
  });

  it("never carries a link code or a password", () => {
    for (const p of [
      buildHeadsUpParams(input),
      buildChangedNoticeParams({ ...input, changedOn: "today" }),
    ])
      for (const value of Object.values(p))
        expect(value).not.toMatch(/oobCode|apiKey|password=/i);
  });

  it("heads the email with its subject and fixes the button's words in the HTML", () => {
    expect(template).toContain("{{subject}}</h1>");
    expect(template).toContain(">Go to sign in</a>");
    expect(template).not.toMatch(/\{\{(headline|button_label)\}\}/);
  });

  it("the request page names the same sender and subject", () => {
    expect(forgotSteps).toContain("{CHANGE_LINK_SENDER}");
    expect(forgotSteps).toContain("{CHANGE_LINK_SENDER_NAME}");
    expect(forgotSteps).toContain("{CHANGE_LINK_SUBJECT}");
    expect(forgotSteps).not.toContain("firebaseapp.com");
  });
});

describe("who may be emailed", () => {
  const now = Date.UTC(2026, 11, 5);
  const hour = 60 * 60 * 1000;

  it("refuses inactive accounts and the 13th email", () => {
    expect(
      changeEmailBlockReason("notice", { status: "inactive" }, now),
    ).toMatch(/deactivated/);
    expect(changeEmailBlockReason("notice", { count: 12 }, now)).toMatch(/12/);
    expect(changeEmailBlockReason("heads_up", { count: 11 }, now)).toBeNull();
  });

  it("waits a day between heads-ups, but lets the notice follow its own heads-up", () => {
    const recent = { emailedAtMs: now - 2 * hour, count: 1 };
    expect(changeEmailBlockReason("heads_up", recent, now)).toMatch(/24 hours/);
    expect(changeEmailBlockReason("notice", recent, now)).toBeNull();
    expect(
      changeEmailBlockReason("heads_up", { emailedAtMs: now - 25 * hour }, now),
    ).toBeNull();
  });

  it("leaves administrator accounts to the super admin, whose writes can record the send", () => {
    expect(
      adminAccountEmailBlock("institution_admin", "institution_admin"),
    ).toMatch(/platform owner/);
    expect(
      adminAccountEmailBlock("institution_admin", "super_admin"),
    ).toBeNull();
    expect(adminAccountEmailBlock("student", "institution_admin")).toBeNull();
  });

  it("keeps the counters out of the profile-edit diff", () => {
    const before = { firstName: "Ann" };
    const after = { firstName: "Ann", changeEmailedAt: 1, changeEmailCount: 2 };
    expect(diffChangedFields(before, after, STUDENT_EDIT_FIELDS)).toEqual([]);
  });
});

describe("the order of the sends", () => {
  it("sends the heads-up only after Firebase accepted the link request", () => {
    const fn = flat(decisions);
    const link = fn.indexOf(flat("await approveRequest("));
    const stop = fn.indexOf(
      flat(
        'if (sendError) return approvedNotice(account.name, sendError, "");',
      ),
    );
    const headsUp = fn.indexOf(flat("await sendHeadsUp("));
    expect(link).toBeGreaterThan(-1);
    expect(link).toBeLessThan(stop);
    expect(stop).toBeLessThan(headsUp);
  });

  it("checks the request fresh, sends, and only then records the send", () => {
    for (const name of ["sendHeadsUp", "sendChangedNotice"]) {
      const start = emails.indexOf(`export async function ${name}(`);
      const body = emails.slice(start, emails.indexOf("\n}\n", start));
      const fresh = body.indexOf("await freshRequest(");
      const send = body.indexOf("await sendEmail(");
      const record = body.indexOf("await record(");
      expect(fresh, name).toBeGreaterThan(-1);
      expect(fresh, name).toBeLessThan(send);
      expect(send, name).toBeLessThan(record);
    }
  });

  it("keeps every record of a send, even when the batch is refused", () => {
    const start = emails.indexOf("async function record(");
    const body = emails.slice(start, emails.indexOf("\n}\n", start));
    const fallback = body.slice(body.indexOf("} catch {"));
    expect(fallback).toContain("Promise.allSettled(");
    for (const write of [
      'updateDoc(doc(db, "users"',
      "updateDoc(requestRef(",
      "setDoc(auditRef, entry)",
    ])
      expect(fallback, write).toContain(write);
  });

  it("never puts the address in an audit entry's detail", () => {
    const details = emails.match(/`Emailed [^`]*`/g) ?? [];
    expect(details).toHaveLength(2);
    for (const d of details) expect(d).not.toMatch(/\.email\b|to_email/);
  });
});

describe("the row's email button", () => {
  it("offers a heads-up until one is sent, and a notice once the password is changed", () => {
    expect(rowEmailKind({ status: "approved" })).toBe("heads_up");
    expect(rowEmailKind({ status: "approved", headsUpSentAt: 1 })).toBeNull();
    expect(rowEmailKind({ status: "changed" })).toBe("notice");
    for (const status of ["requested", "rejected", "notified"])
      expect(rowEmailKind({ status })).toBeNull();
  });

  it("is blocked for administrator accounts unless the super admin is signed in", () => {
    expect(flat(rowEmail)).toContain(
      flat("adminAccountEmailBlock(account.role, actorRole)"),
    );
  });
});

describe("the month count", () => {
  it("starts at the first moment of the local month", () => {
    const iso = monthStartIso(new Date(2026, 11, 17, 15, 30));
    expect(new Date(iso).getDate()).toBe(1);
    expect(new Date(iso).getHours()).toBe(0);
    expect(new Date(iso).getMonth()).toBe(11);
  });
});
