import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  INST,
  OTHER_INST,
  anonymous,
  as,
  asWithEmail,
  assertFails,
  assertSucceeds,
  minutesFromNow,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { buildPublicRequest } from "../src/lib/passwordRequests";
import { buildAuditEntry } from "../src/lib/auditEntry";
import type { AuditEventType } from "../src/types/audit";

// The signed-out writes of the Forgot password feature (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// section 8.1): asking for a change, asking again, and the change-link page marking an approved request 'changed'; then
// the administrators' side (PR C1): reading, approving, rejecting, resending, deleting expired requests, the switch on
// the directory entry and the four audit events; and the account holder's own read and stamp at sign-in (D18).

const EMAIL = "ann@school.edu";
const DAY_MIN = 24 * 60;
const path = (email = EMAIL, inst = INST) =>
  `institutions/${inst}/password_requests/${email}`;
const ref = (email = EMAIL, inst = INST) => doc(anonymous(), path(email, inst));

async function setSwitch(open: boolean | undefined, inst = INST) {
  await seed(async (db) => {
    await setDoc(doc(db, "registration_directory", inst), {
      name: "School",
      acceptingRegistrations: false,
      ...(open === undefined ? {} : { forgotPasswordOpen: open }),
    });
  });
}

/** A stored request in the given state, made the given number of minutes ago. */
async function seedRequest(
  status: string,
  minutesAgo: number,
  extra: Record<string, unknown> = {},
) {
  await seed(async (db) => {
    await setDoc(doc(db, path()), {
      institutionId: INST,
      email: EMAIL,
      note: "",
      status,
      requestedAt: minutesFromNow(-minutesAgo),
      ...extra,
    });
  });
}

beforeAll(startEnv);
afterAll(stopEnv);
// The accounts an approval can name, plus the super admin. The address is stored mixed-case on purpose: the rules
// compare it lower-cased with the request's id.
const TARGETS: Record<string, Record<string, unknown>> = {
  superAdmin: { role: "super_admin", institutionId: "*" },
  ann: { role: "student", institutionId: INST, email: "Ann@School.edu" },
  annInactive: {
    role: "student",
    institutionId: INST,
    email: EMAIL,
    status: "inactive",
  },
  annElsewhere: { role: "student", institutionId: OTHER_INST, email: EMAIL },
  annAdmin: { role: "institution_admin", institutionId: INST, email: EMAIL },
  bob: { role: "student", institutionId: INST, email: "bob@school.edu" },
};

beforeEach(async () => {
  await resetAndSeedUsers();
  await seed(async (db) => {
    for (const [uid, data] of Object.entries(TARGETS))
      await setDoc(doc(db, "users", uid), { status: "active", ...data });
  });
  await setSwitch(true);
});

describe("asking for a change, signed out", () => {
  it("is allowed with the exact shape while the switch is on", async () => {
    await assertSucceeds(
      setDoc(ref(), buildPublicRequest(INST, EMAIL, "Class 4B")),
    );
  });

  it("is refused while the switch is off or was never set", async () => {
    await setSwitch(false);
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    await setSwitch(undefined);
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
  });

  it("is refused for another institution's path or a mismatched id", async () => {
    await assertFails(
      setDoc(ref(EMAIL, OTHER_INST), buildPublicRequest(INST, EMAIL, "")),
    );
    await assertFails(
      setDoc(ref("bob@school.edu"), buildPublicRequest(INST, EMAIL, "")),
    );
  });

  it("is refused with an extra key, a forged time, a mixed-case address or a long note", async () => {
    await assertFails(
      setDoc(ref(), {
        ...buildPublicRequest(INST, EMAIL, ""),
        targetUid: "admin",
      }),
    );
    await assertFails(
      setDoc(ref(), {
        ...buildPublicRequest(INST, EMAIL, ""),
        requestedAt: minutesFromNow(-1),
      }),
    );
    await assertFails(
      setDoc(ref(), {
        ...buildPublicRequest(INST, EMAIL, ""),
        status: "approved",
      }),
    );
    await assertFails(
      setDoc(
        ref("Ann@school.edu"),
        buildPublicRequest(INST, "Ann@school.edu", ""),
      ),
    );
    await assertFails(
      setDoc(ref(), {
        ...buildPublicRequest(INST, EMAIL, ""),
        note: "x".repeat(201),
      }),
    );
  });

  // Firestore itself refuses ids like "__a@b.co__" before the rules run, so only the pattern is tested here.
  it("is refused for an address the pattern rejects", async () => {
    for (const email of ["not-an-email", "a b@c.de", "a@b"]) {
      await assertFails(
        setDoc(ref(email), buildPublicRequest(INST, email, "")),
      );
    }
  });
});

describe("asking again", () => {
  it("is refused while a request is open and fresh", async () => {
    for (const status of ["requested", "approved"]) {
      await seedRequest(status, 2 * DAY_MIN);
      await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    }
  });

  it("is refused within an hour of a closed request, and allowed after it", async () => {
    await seedRequest("rejected", 2 * DAY_MIN, {
      decidedAt: minutesFromNow(-30),
    });
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    await seedRequest("changed", 2 * DAY_MIN, {
      changedAt: minutesFromNow(-30),
    });
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    await seedRequest("rejected", 2 * DAY_MIN, {
      decidedAt: minutesFromNow(-61),
    });
    await assertSucceeds(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    for (const status of ["changed", "notified"]) {
      await seedRequest(status, 2 * DAY_MIN, {
        changedAt: minutesFromNow(-61),
      });
      await assertSucceeds(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    }
  });

  it("counts the hour from when the request closed, not from when it was made", async () => {
    await seedRequest("rejected", 2 * DAY_MIN);
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    await seedRequest("changed", 2 * DAY_MIN, {
      changedAt: minutesFromNow(-5),
    });
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
  });

  it("is allowed once any request is more than 7 days old", async () => {
    await seedRequest("approved", 7 * DAY_MIN + 5);
    await assertSucceeds(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
  });
});

describe("the change-link page marking a request changed", () => {
  const changed = () => ({ status: "changed", changedAt: serverTimestamp() });

  it("is allowed from approved with only those two keys", async () => {
    await seedRequest("approved", 60, { targetUid: "studentA" });
    await assertSucceeds(updateDoc(ref(), changed()));
  });

  it("is refused from any other state, with extra keys, or once expired", async () => {
    for (const status of ["requested", "rejected", "notified"]) {
      await seedRequest(status, 60);
      await assertFails(updateDoc(ref(), changed()));
    }
    await seedRequest("approved", 60);
    await assertFails(updateDoc(ref(), { ...changed(), targetUid: "admin" }));
    await assertFails(
      updateDoc(ref(), { status: "changed", changedAt: minutesFromNow(-1) }),
    );
    await seedRequest("approved", 7 * DAY_MIN + 5);
    await assertFails(updateDoc(ref(), changed()));
  });
});

// ── Administrators (PR C1) ──

const adminRef = (uid: string, email = EMAIL, inst = INST) =>
  doc(as(uid), path(email, inst));

const approval = (uid: string, over: Record<string, unknown> = {}) => ({
  status: "approved",
  targetUid: "ann",
  targetName: "Ann Brown",
  targetRole: "student",
  decidedBy: uid,
  decidedAt: serverTimestamp(),
  verifiedMethod: "phone",
  linkSentAt: serverTimestamp(),
  ...over,
});

const rejection = (uid: string, over: Record<string, unknown> = {}) => ({
  status: "rejected",
  decidedBy: uid,
  decidedAt: serverTimestamp(),
  rejectedReason: "Could not confirm who asked",
  ...over,
});

describe("reading requests", () => {
  it("is allowed for the institution's administrator, its spectator and the super admin", async () => {
    await seedRequest("requested", 60);
    for (const uid of ["admin", "spectator", "superAdmin"])
      await assertSucceeds(getDoc(adminRef(uid)));
  });

  it("is refused for teachers, students, another institution's administrator and signed-out visitors", async () => {
    await seedRequest("requested", 60);
    for (const uid of ["teacherA", "studentA", "parentA", "outsiderAdmin"])
      await assertFails(getDoc(adminRef(uid)));
    await assertFails(getDoc(ref()));
  });

  it("across institutions, by collection group, is for the super admin only", async () => {
    await seedRequest("requested", 60);
    const waiting = (uid: string) =>
      getDocs(
        query(
          collectionGroup(as(uid), "password_requests"),
          where("status", "==", "requested"),
        ),
      );
    await assertSucceeds(waiting("superAdmin"));
    for (const uid of ["admin", "spectator", "teacherA"])
      await assertFails(waiting(uid));
  });
});

describe("approving a request", () => {
  it("is allowed for a matching, active account in the same institution", async () => {
    await seedRequest("requested", 60);
    await assertSucceeds(updateDoc(adminRef("admin"), approval("admin")));
  });

  it("is refused for an inactive, foreign, mismatched or missing account", async () => {
    for (const targetUid of ["annInactive", "annElsewhere", "bob", "nobody"]) {
      await seedRequest("requested", 60);
      await assertFails(
        updateDoc(adminRef("admin"), approval("admin", { targetUid })),
      );
    }
  });

  it("names an institution_admin account only when the super admin approves (D9)", async () => {
    await seedRequest("requested", 60);
    await assertFails(
      updateDoc(
        adminRef("admin"),
        approval("admin", {
          targetUid: "annAdmin",
          targetRole: "institution_admin",
        }),
      ),
    );
    await assertSucceeds(
      updateDoc(
        adminRef("superAdmin"),
        approval("superAdmin", {
          targetUid: "annAdmin",
          targetRole: "institution_admin",
        }),
      ),
    );
  });

  it("is refused once expired, from any state but requested, or for the wrong people", async () => {
    await seedRequest("requested", 7 * DAY_MIN + 5);
    await assertFails(updateDoc(adminRef("admin"), approval("admin")));
    for (const status of ["approved", "rejected", "changed"]) {
      await seedRequest(status, 60);
      await assertFails(updateDoc(adminRef("admin"), approval("admin")));
    }
    await seedRequest("requested", 60);
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(updateDoc(adminRef(uid), approval(uid)));
    await assertFails(updateDoc(ref(), approval("admin")));
  });

  it("is refused with an extra key, a forged time, another decider or an unknown method", async () => {
    await seedRequest("requested", 60);
    for (const over of [
      { note: "changed" },
      { decidedAt: minutesFromNow(-1) },
      { linkSentAt: minutesFromNow(-1) },
      { decidedBy: "teacherA" },
      { verifiedMethod: "email" },
      { targetName: "x".repeat(121) },
    ])
      await assertFails(updateDoc(adminRef("admin"), approval("admin", over)));
    const noStamp: Record<string, unknown> = approval("admin");
    delete noStamp.linkSentAt;
    await assertFails(updateDoc(adminRef("admin"), noStamp));
  });
});

describe("rejecting a request", () => {
  it("is allowed with a reason of up to 120 characters", async () => {
    await seedRequest("requested", 60);
    await assertSucceeds(
      updateDoc(
        adminRef("admin"),
        rejection("admin", { rejectedReason: "x".repeat(120) }),
      ),
    );
  });

  it("is refused without a reason, with a long one, with extra keys or for a spectator", async () => {
    await seedRequest("requested", 60);
    for (const over of [
      { rejectedReason: "" },
      { rejectedReason: "x".repeat(121) },
      { targetUid: "ann" },
    ])
      await assertFails(updateDoc(adminRef("admin"), rejection("admin", over)));
    const noReason: Record<string, unknown> = rejection("admin");
    delete noReason.rejectedReason;
    await assertFails(updateDoc(adminRef("admin"), noReason));
    await assertFails(updateDoc(adminRef("spectator"), rejection("spectator")));
  });
});

describe("resending the link", () => {
  const resend = () => ({ linkSentAt: serverTimestamp() });

  it("is allowed on an approved request more than 5 minutes after the last send", async () => {
    await seedRequest("approved", 60, { linkSentAt: minutesFromNow(-6) });
    await assertSucceeds(updateDoc(adminRef("admin"), resend()));
  });

  it("is refused within 5 minutes, with other keys, from another state or for a spectator", async () => {
    await seedRequest("approved", 60, { linkSentAt: minutesFromNow(-2) });
    await assertFails(updateDoc(adminRef("admin"), resend()));
    await seedRequest("approved", 60, { linkSentAt: minutesFromNow(-6) });
    await assertFails(
      updateDoc(adminRef("admin"), { ...resend(), targetUid: "bob" }),
    );
    await assertFails(
      updateDoc(adminRef("admin"), { linkSentAt: minutesFromNow(-1) }),
    );
    await assertFails(updateDoc(adminRef("spectator"), resend()));
    await seedRequest("requested", 60, { linkSentAt: minutesFromNow(-6) });
    await assertFails(updateDoc(adminRef("admin"), resend()));
  });
});

describe("stamping the heads-up", () => {
  const stamp = () => ({ headsUpSentAt: serverTimestamp() });

  it("is allowed once on an approved request", async () => {
    await seedRequest("approved", 60, { linkSentAt: minutesFromNow(-50) });
    await assertSucceeds(updateDoc(adminRef("admin"), stamp()));
    await seedRequest("approved", 60, { linkSentAt: minutesFromNow(-50) });
    await assertSucceeds(updateDoc(adminRef("superAdmin"), stamp()));
  });

  it("is refused twice, with other keys, a forged time, from another state, once expired or for others", async () => {
    await seedRequest("approved", 60, { headsUpSentAt: minutesFromNow(-5) });
    await assertFails(updateDoc(adminRef("admin"), stamp()));
    await seedRequest("approved", 60);
    await assertFails(
      updateDoc(adminRef("admin"), { ...stamp(), status: "changed" }),
    );
    await assertFails(
      updateDoc(adminRef("admin"), { headsUpSentAt: minutesFromNow(-1) }),
    );
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(updateDoc(adminRef(uid), stamp()));
    await seedRequest("requested", 60);
    await assertFails(updateDoc(adminRef("admin"), stamp()));
    await seedRequest("approved", 7 * DAY_MIN + 5);
    await assertFails(updateDoc(adminRef("admin"), stamp()));
  });
});

describe("recording the changed notice", () => {
  const notify = (uid = "admin") => ({
    status: "notified",
    notifiedAt: serverTimestamp(),
    notifiedBy: uid,
  });

  it("is allowed from changed, by the sender", async () => {
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertSucceeds(updateDoc(adminRef("admin"), notify()));
  });

  it("is refused from another state, for another sender, with extra keys, once expired or for others", async () => {
    await seedRequest("approved", 60);
    await assertFails(updateDoc(adminRef("admin"), notify()));
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertFails(updateDoc(adminRef("admin"), notify("superAdmin")));
    await assertFails(
      updateDoc(adminRef("admin"), { ...notify(), note: "hi" }),
    );
    await assertFails(
      updateDoc(adminRef("admin"), {
        ...notify(),
        notifiedAt: minutesFromNow(-1),
      }),
    );
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(updateDoc(adminRef(uid), notify(uid)));
    await assertFails(updateDoc(ref(), notify()));
    await seedRequest("changed", 7 * DAY_MIN + 5, {
      changedAt: minutesFromNow(-10),
    });
    await assertFails(updateDoc(adminRef("admin"), notify()));
  });
});

describe("the account holder at sign-in (D18)", () => {
  // ann's users document stores "Ann@School.edu"; the rules use the sign-in address from the token instead.
  const owner = (email = "Ann@School.edu", uid = "ann") =>
    doc(asWithEmail(uid, email), path());
  const logged = () => ({ activityLoggedAt: serverTimestamp() });
  const entry = (eventType = "password_change") => ({
    eventType,
    detail: "Changed through a password change link",
    timestamp: new Date().toISOString(),
    recordedAt: serverTimestamp(),
    uid: "ann",
    institutionId: INST,
  });

  it("may read their own request, whatever the case of the sign-in address, but not list", async () => {
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertSucceeds(getDoc(owner()));
    await assertSucceeds(getDoc(owner(EMAIL)));
    await assertFails(
      getDocs(
        collection(
          asWithEmail("ann", EMAIL),
          `institutions/${INST}/password_requests`,
        ),
      ),
    );
  });

  it("may read a missing request (the sign-in check costs one read even when there is none)", async () => {
    await assertSucceeds(getDoc(owner()));
  });

  it("is refused for another address, another institution, no address or signed out", async () => {
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertFails(getDoc(owner("bob@school.edu", "bob")));
    await assertFails(getDoc(owner(EMAIL, "annElsewhere")));
    await assertFails(getDoc(doc(as("ann"), path())));
    await assertFails(getDoc(ref()));
  });

  it("may stamp activityLoggedAt once, from changed or notified", async () => {
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertSucceeds(updateDoc(owner(), logged()));
    await seedRequest("notified", 60, { changedAt: minutesFromNow(-10) });
    await assertSucceeds(updateDoc(owner(), logged()));
  });

  it("is refused from another state, a second time, with other keys, a forged time or for someone else", async () => {
    for (const status of ["requested", "approved", "rejected"]) {
      await seedRequest(status, 60);
      await assertFails(updateDoc(owner(), logged()));
    }
    await seedRequest("changed", 60, {
      changedAt: minutesFromNow(-10),
      activityLoggedAt: minutesFromNow(-5),
    });
    await assertFails(updateDoc(owner(), logged()));
    await seedRequest("changed", 60, { changedAt: minutesFromNow(-10) });
    await assertFails(updateDoc(owner(), { ...logged(), note: "hi" }));
    await assertFails(
      updateDoc(owner(), { activityLoggedAt: minutesFromNow(-1) }),
    );
    await assertFails(updateDoc(owner("bob@school.edu", "bob"), logged()));
    await assertFails(updateDoc(ref(), logged()));
  });

  it("may write the Changed password activity entry for themselves only", async () => {
    await assertSucceeds(
      addDoc(collection(as("ann"), "users/ann/activity_log"), entry()),
    );
    await assertFails(
      addDoc(collection(as("bob"), "users/ann/activity_log"), entry()),
    );
    await assertFails(
      addDoc(
        collection(as("ann"), "users/ann/activity_log"),
        entry("sign_out"),
      ),
    );
  });
});

describe("deleting requests", () => {
  it("is allowed for an administrator once a request has expired", async () => {
    await seedRequest("requested", 7 * DAY_MIN + 5);
    await assertSucceeds(deleteDoc(adminRef("admin")));
  });

  it("is refused while a request is fresh, and always for others", async () => {
    await seedRequest("requested", 60);
    await assertFails(deleteDoc(adminRef("admin")));
    await seedRequest("requested", 7 * DAY_MIN + 5);
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(deleteDoc(adminRef(uid)));
    await assertFails(deleteDoc(ref()));
  });
});

describe("opening the switch on the directory entry (D15)", () => {
  const dir = (uid: string) => doc(as(uid), "registration_directory", INST);
  const settings = (data: Record<string, unknown>) =>
    seed((db) =>
      setDoc(doc(db, `institutions/${INST}/email_settings/config`), data),
    );

  beforeEach(() => setSwitch(false));

  it("is refused until the change template is set and email is enabled", async () => {
    const open = () =>
      setDoc(dir("admin"), { forgotPasswordOpen: true }, { merge: true });
    await assertFails(open());
    await settings({ enabled: true, templateId: "t1" });
    await assertFails(open());
    await settings({ enabled: false, changeTemplateId: "c1" });
    await assertFails(open());
    await settings({ enabled: true, changeTemplateId: "" });
    await assertFails(open());
    await settings({ enabled: true, changeTemplateId: "c1" });
    await assertSucceeds(open());
  });

  it("always allows closing it, and keeps other writes working while it is open", async () => {
    await assertSucceeds(
      setDoc(dir("admin"), { forgotPasswordOpen: false }, { merge: true }),
    );
    await setSwitch(true);
    await assertSucceeds(
      setDoc(dir("admin"), { acceptingRegistrations: true }, { merge: true }),
    );
    await assertSucceeds(
      setDoc(dir("admin"), { forgotPasswordOpen: false }, { merge: true }),
    );
  });

  it("is refused for anyone but the institution's administrator or the super admin", async () => {
    await settings({ enabled: true, changeTemplateId: "c1" });
    for (const uid of ["spectator", "teacherA", "outsiderAdmin"])
      await assertFails(
        setDoc(dir(uid), { forgotPasswordOpen: true }, { merge: true }),
      );
    await assertSucceeds(
      setDoc(dir("superAdmin"), { forgotPasswordOpen: true }, { merge: true }),
    );
  });
});

describe("the six audit events", () => {
  const EVENTS: AuditEventType[] = [
    "password_change_link_sent",
    "password_change_request_rejected",
    "forgot_password_opened",
    "forgot_password_closed",
    "password_change_heads_up_sent",
    "password_changed_notice_sent",
  ];
  const log = (uid: string, eventType: AuditEventType) =>
    addDoc(
      collection(as(uid), `institutions/${INST}/audit_log`),
      buildAuditEntry({
        institutionId: INST,
        eventType,
        detail: "Approved a password change for Ann Brown (phone)",
        targetUid: "ann",
        targetName: "Ann Brown",
        performedBy: uid,
        performedByName: uid,
      }),
    );

  it("are accepted from an administrator and the super admin", async () => {
    for (const event of EVENTS) {
      await assertSucceeds(log("admin", event));
      await assertSucceeds(log("superAdmin", event));
    }
  });

  it("are refused for teachers, the spectator and another institution's administrator", async () => {
    for (const uid of ["teacherA", "spectator", "outsiderAdmin"])
      for (const event of EVENTS) await assertFails(log(uid, event));
  });
});
