import { describe, expect, it, vi } from "vitest";
import {
  needsActivityEntry,
  passwordChangeDetail,
} from "../passwordChangeActivity";
import { ACTIVITY_EVENT_LABELS } from "../auditEvents";
import activitySource from "../passwordChangeActivity.ts?raw";
import authSource from "../AuthContext.tsx?raw";
import rulesRaw from "../../../firestore.rules?raw";
import { flat } from "./sourceText";

vi.mock("@/lib/firebase", () => ({ db: {} }));

// The "Changed password" entry in My activity (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md D18):
// written once, at the next sign-in, by the account holder, without delaying sign-in.

const stamp = { toDate: () => new Date(2026, 11, 5) } as never;

describe("the entry", () => {
  it("is labelled Changed password", () => {
    expect(ACTIVITY_EVENT_LABELS.password_change).toBe("Changed password");
  });

  it("keeps its detail within the rules' 200 characters, with or without a date", () => {
    for (const d of [new Date(2026, 8, 30), null]) {
      const detail = passwordChangeDetail(d);
      expect(detail.length).toBeLessThanOrEqual(200);
      expect(detail).toMatch(/password change link/);
    }
    expect(passwordChangeDetail(null)).not.toMatch(/ on /);
  });

  it("is needed only for a changed or notified request that has none yet", () => {
    expect(needsActivityEntry({ status: "changed" })).toBe(true);
    expect(needsActivityEntry({ status: "notified" })).toBe(true);
    expect(
      needsActivityEntry({ status: "changed", activityLoggedAt: stamp }),
    ).toBe(false);
    for (const status of ["requested", "approved", "rejected"] as const)
      expect(needsActivityEntry({ status })).toBe(false);
    expect(needsActivityEntry(undefined)).toBe(false);
  });
});

describe("the write", () => {
  const fn = flat(activitySource);

  it("reads the request, checks it, then writes the entry and the stamp in one batch", () => {
    const read = fn.indexOf(flat("await getDoc(ref)"));
    const check = fn.indexOf(flat("if (!needsActivityEntry(request)) return;"));
    const entry = fn.indexOf(flat('eventType: "password_change"'));
    const stampAt = fn.indexOf(
      flat("batch.update(ref, { activityLoggedAt: serverTimestamp() })"),
    );
    const commit = fn.indexOf(flat("await batch.commit()"));
    expect(read).toBeGreaterThan(-1);
    expect(read).toBeLessThan(check);
    expect(check).toBeLessThan(entry);
    expect(entry).toBeLessThan(stampAt);
    expect(stampAt).toBeLessThan(commit);
  });

  it("writes exactly the keys the activity_log rule allows", () => {
    const start = activitySource.indexOf("batch.set(");
    const body = activitySource.slice(
      start,
      activitySource.indexOf("});", start),
    );
    for (const key of [
      "eventType",
      "detail",
      "timestamp",
      "recordedAt",
      "uid",
      "institutionId",
    ])
      expect(body, key).toContain(`${key}`);
    expect(flat(rulesRaw)).toContain(
      flat("['sign_in', 'profile_update', 'password_change']"),
    );
  });

  it("skips the super admin and never throws", () => {
    expect(fn).toContain(flat('institutionId === "*"'));
    expect(fn).toContain(flat("} catch {"));
  });

  it("runs once per tab at sign-in, without delaying it", () => {
    const auth = flat(authSource);
    const gate = auth.indexOf(
      flat("if (!sessionStorage.getItem(SESSION_SIGNIN_KEY)) {"),
    );
    const call = auth.indexOf(
      flat(
        "void recordPasswordChangeActivity(uid, fetchedInstitutionId, auth.currentUser);",
      ),
    );
    expect(gate).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(gate);
    expect(auth).not.toContain(flat("await recordPasswordChangeActivity("));
  });
});

describe("the rules", () => {
  const rules = flat(rulesRaw);

  it("let the account holder read their own request and stamp it once", () => {
    expect(rules).toContain(
      flat("request.auth.token.email.lower() == emailKey"),
    );
    expect(rules).toContain(flat("&& myInstitutionId() == institutionId;"));
    expect(rules).toContain(flat("allow get: if isRequestOwner();"));
    expect(rules).toContain(
      flat(
        "request.resource.data.diff(resource.data).affectedKeys().hasOnly(['activityLoggedAt'])",
      ),
    );
    expect(rules).toContain(flat("&& !('activityLoggedAt' in resource.data)"));
  });
});
