import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  INST,
  OTHER_INST,
  anonymous,
  as,
  assertFails,
  assertSucceeds,
  minutesFromNow,
  resetAndSeedUsers,
  seed,
  startEnv,
  stopEnv,
} from "./helpers";
import { buildPublicRequest } from "../src/lib/passwordRequests";

// The signed-out writes of the Forgot password feature (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md,
// section 8.1): asking for a change, asking again, and the change-link page marking an approved request 'changed'.
// Administrator reads and decisions arrive in PR C; until then nobody can read a request from a client.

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
beforeEach(async () => {
  await resetAndSeedUsers();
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
    await seedRequest("rejected", 30);
    await assertFails(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    for (const status of ["rejected", "changed", "notified"]) {
      await seedRequest(status, 61);
      await assertSucceeds(setDoc(ref(), buildPublicRequest(INST, EMAIL, "")));
    }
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

describe("everything else, until the Password requests page arrives", () => {
  it("refuses reads and deletes to everyone, signed in or not", async () => {
    await seedRequest("requested", 60);
    await assertFails(getDoc(ref()));
    await assertFails(getDoc(doc(as("admin"), path())));
    await assertFails(deleteDoc(ref()));
    await assertFails(deleteDoc(doc(as("admin"), path())));
  });
});
