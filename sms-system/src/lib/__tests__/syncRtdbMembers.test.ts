import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_READS,
  memberPlan,
  parseSyncArgs,
  planUpdates,
  readGuard,
  wantedRecord,
} from "../../../scripts/syncRtdbMembersLogic.mjs";
import scriptRaw from "../../../scripts/sync-rtdb-members.mjs?raw";
import { flat } from "./sourceText";
import { memberRecordFor } from "../membershipLogic";

// The owner's reconcile script for the Realtime Database membership records (members/{uid}), which gate large files.

describe("wantedRecord", () => {
  it('gives every active account its school, admins the admin flag and platform admins "*"', () => {
    expect(
      wantedRecord({
        role: "student",
        institutionId: "inst1",
        status: "active",
      }),
    ).toEqual({ institutionId: "inst1" });
    expect(wantedRecord({ role: "parent", institutionId: "inst1" })).toEqual({
      institutionId: "inst1",
    });
    expect(
      wantedRecord({ role: "institution_admin", institutionId: "inst1" }),
    ).toEqual({ institutionId: "inst1", admin: true });
    expect(wantedRecord({ role: "super_admin", institutionId: "*" })).toEqual({
      institutionId: "*",
      admin: true,
    });
  });

  it("matches what the app writes", () => {
    for (const role of [
      "institution_admin",
      "super_admin",
      "senior_teacher",
      "regular_teacher",
      "student",
      "parent",
      "spectator",
    ]) {
      expect(
        wantedRecord({
          role,
          institutionId: role === "super_admin" ? "*" : "inst1",
        }),
        role,
      ).toEqual(memberRecordFor(role, "inst1"));
    }
  });

  it("gives none to an inactive account, one with no role, or a bad school id", () => {
    expect(
      wantedRecord({
        role: "student",
        institutionId: "inst1",
        status: "inactive",
      }),
    ).toBeNull();
    expect(wantedRecord({ institutionId: "inst1" })).toBeNull();
    expect(wantedRecord({ role: "student", institutionId: "a/b" })).toBeNull();
    expect(wantedRecord(null)).toBeNull();
  });
});

describe("memberPlan", () => {
  const users = new Map([
    ["ok", { role: "student", institutionId: "inst1" }],
    ["missing", { role: "parent", institutionId: "inst1" }],
    ["wrongFlag", { role: "institution_admin", institutionId: "inst1" }],
    [
      "inactive",
      { role: "student", institutionId: "inst1", status: "inactive" },
    ],
  ]);
  const members = {
    ok: { institutionId: "inst1" },
    wrongFlag: { institutionId: "inst1" },
    inactive: { institutionId: "inst1" },
    gone: { institutionId: "inst1" },
  };

  it("writes the missing and wrong records and removes the inactive and deleted ones", () => {
    const plan = memberPlan({ users, members, complete: true });
    expect(plan.write).toEqual({
      missing: { institutionId: "inst1" },
      wrongFlag: { institutionId: "inst1", admin: true },
    });
    expect(plan.remove).toEqual(["gone", "inactive"]);
    expect(plan.unchanged).toBe(1);
  });

  it("removes a record with no users document only when every document in scope was read", () => {
    expect(memberPlan({ users, members, complete: false }).remove).toEqual([
      "inactive",
    ]);
  });

  it("splits the changes into bounded multi-path updates", () => {
    const plan = memberPlan({ users, members, complete: true });
    const updates = planUpdates(plan, 2);
    expect(updates).toHaveLength(2);
    expect(Object.assign({}, ...updates)).toEqual({
      "members/missing": { institutionId: "inst1" },
      "members/wrongFlag": { institutionId: "inst1", admin: true },
      "members/gone": null,
      "members/inactive": null,
    });
  });
});

describe("flags and the read guard", () => {
  it("is a dry run unless --apply, with a 5,000-read cap", () => {
    const parsed = parseSyncArgs(["--key=k.json", "--project=p"]);
    expect(parsed).toEqual({
      opts: {
        keyPath: "k.json",
        project: "p",
        apply: false,
        institutionId: null,
        maxReads: DEFAULT_MAX_READS,
        databaseUrl: null,
      },
    });
    expect(DEFAULT_MAX_READS).toBe(5000);
  });

  it("refuses missing or bad flags", () => {
    expect(parseSyncArgs(["--key=k.json"])).toHaveProperty("error");
    expect(
      parseSyncArgs(["--key=k.json", "--project=p", "--institution-id=a/b"]),
    ).toHaveProperty("error");
    expect(
      parseSyncArgs(["--key=k.json", "--project=p", "--max-reads=0"]),
    ).toHaveProperty("error");
    expect(parseSyncArgs(["--nope"])).toHaveProperty("error");
    expect(parseSyncArgs(["--help"])).toEqual({ help: true });
  });

  it("stops before reading more users documents than allowed", () => {
    expect(readGuard(5000, 5000)).toBeNull();
    expect(readGuard(5001, 5000)).toContain("--institution-id");
  });

  it("counts before it reads, reads only three fields, and prints no ids", () => {
    const src = flat(scriptRaw);
    expect(src.indexOf(flat(".count().get()"))).toBeLessThan(
      src.indexOf(flat(".select('role', 'institutionId', 'status')")),
    );
    expect(src).toContain(flat("readGuard(count, opts.maxReads)"));
    expect(scriptRaw).not.toMatch(/console\.log\([^)]*uid/);
  });
});
