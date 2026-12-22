import { beforeEach, describe, expect, it, vi } from "vitest";
import createUserAccountSrc from "../createUserAccount.ts?raw";
import importStudentsCommitSrc from "../importStudentsCommit.ts?raw";
import deleteUserExecutorSrc from "../deleteUserExecutor.ts?raw";
import statusToggleSrc from "../../components/AccountStatusToggle.tsx?raw";
import { flat } from "./sourceText";

// Membership records (members/{uid}) gate large files in the Realtime Database rules. The app writes one when an admin
// creates or imports an account and when it is reactivated, and removes it on deactivation and delete. Best effort: a
// failure never stops the account change, and the owner's reconcile script repairs it.

const h = vi.hoisted(() => ({
  writes: [] as { op: string; path: string; value?: unknown }[],
  fail: false,
  hang: false,
}));

vi.mock("firebase/database", () => ({
  getDatabase: () => ({}),
  ref: (_db: unknown, path = "") => ({ path }),
  set: async (r: { path: string }, value: unknown) => {
    if (h.hang) return new Promise(() => {});
    if (h.fail) throw new Error("PERMISSION_DENIED");
    h.writes.push({ op: "set", path: r.path, value });
  },
  remove: async (r: { path: string }) => {
    if (h.hang) return new Promise(() => {});
    if (h.fail) throw new Error("PERMISSION_DENIED");
    h.writes.push({ op: "remove", path: r.path });
  },
}));
vi.mock("../firebase", () => ({
  app: {},
  databaseUrl: "https://example-default-rtdb.firebaseio.com",
}));

import {
  memberPath,
  memberRecord,
  memberRecordFor,
  isMemberAdminRole,
} from "../membershipLogic";
import {
  MEMBERSHIP_WRITE_TIMEOUT_MS,
  membershipAfterStatus,
  removeMembership,
  writeMembership,
} from "../membership";

beforeEach(() => {
  h.writes = [];
  h.fail = false;
  h.hang = false;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("membership records", () => {
  it("give admins the admin flag and leave it out for everyone else", () => {
    expect(memberRecord("inst1", true)).toEqual({
      institutionId: "inst1",
      admin: true,
    });
    expect(memberRecord("inst1", false)).toEqual({ institutionId: "inst1" });
    expect(isMemberAdminRole("institution_admin")).toBe(true);
    expect(isMemberAdminRole("super_admin")).toBe(true);
    for (const role of [
      "senior_teacher",
      "regular_teacher",
      "student",
      "parent",
      "spectator",
    ]) {
      expect(isMemberAdminRole(role), role).toBe(false);
    }
  });

  it("keep a platform admin's '*' school, whatever is passed", () => {
    expect(memberRecordFor("super_admin", "inst1")).toEqual({
      institutionId: "*",
      admin: true,
    });
    expect(memberRecordFor("student", "inst1")).toEqual({
      institutionId: "inst1",
    });
    expect(memberPath("u1")).toBe("members/u1");
  });
});

describe("writing and removing them", () => {
  it("writes the record for the role", async () => {
    expect(await writeMembership("u1", "institution_admin", "inst1")).toBe(
      true,
    );
    expect(h.writes).toEqual([
      {
        op: "set",
        path: "members/u1",
        value: { institutionId: "inst1", admin: true },
      },
    ]);
  });

  it("removes on deactivation and writes back on reactivation, without the admin flag", async () => {
    await membershipAfterStatus("u2", "inactive", "inst1");
    await membershipAfterStatus("u2", "active", "inst1");
    expect(h.writes).toEqual([
      { op: "remove", path: "members/u2" },
      { op: "set", path: "members/u2", value: { institutionId: "inst1" } },
    ]);
  });

  it("never throws: a refused write returns false", async () => {
    h.fail = true;
    expect(await writeMembership("u1", "student", "inst1")).toBe(false);
    expect(await removeMembership("u1")).toBe(false);
  });

  it("gives up after 10 seconds when the database never answers, as offline", async () => {
    vi.useFakeTimers();
    try {
      h.hang = true;
      const write = writeMembership("u1", "student", "inst1");
      const removal = removeMembership("u1");
      await vi.advanceTimersByTimeAsync(MEMBERSHIP_WRITE_TIMEOUT_MS);
      expect(await write).toBe(false);
      expect(await removal).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the account flows keep the records in step", () => {
  it("writes one after creating an account, once its profile is saved", () => {
    const src = flat(createUserAccountSrc);
    expect(src).toContain(
      flat(
        "await writeMembership(createdUser.uid, values.role, accountInstitutionId(values));",
      ),
    );
    expect(src.indexOf("await batch.commit()")).toBeLessThan(
      src.indexOf("await writeMembership("),
    );
  });

  it("writes one for each imported student", () => {
    expect(flat(importStudentsCommitSrc)).toContain(
      flat(
        'await writeMembership(createdUser.uid, "student", institutionId_);',
      ),
    );
  });

  it("follows deactivation and reactivation", () => {
    expect(flat(statusToggleSrc)).toContain(
      flat("await membershipAfterStatus(uid, next, institutionId);"),
    );
  });

  it("removes it when a user is deleted, after the profile is gone", () => {
    const src = flat(deleteUserExecutorSrc);
    expect(src).toContain(flat("await removeMembership(p.uid);"));
    expect(src.indexOf("await last.commit()")).toBeLessThan(
      src.indexOf("await removeMembership("),
    );
  });
});
