import { beforeEach, describe, expect, it, vi } from "vitest";

// markTourSeen (lib/markTourSeen.ts) runs without await when any tour ends (App.tsx), so a failed write must not
// become an unhandled error; a missed write only means the tour isn't marked done.

const fs = vi.hoisted(() => ({
  updateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  doc: vi.fn((_db: unknown, collection: string, id: string) => ({
    path: `${collection}/${id}`,
  })),
  updateDoc: fs.updateDoc,
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import { markTourSeen } from "../markTourSeen";

describe("markTourSeen", () => {
  // Braces: a function returned from beforeEach runs as cleanup, which would call the mock.
  beforeEach(() => {
    fs.updateDoc.mockReset();
  });

  it("records the tour by name on the person's own user document", async () => {
    fs.updateDoc.mockResolvedValue(undefined);
    await markTourSeen("u1", "lessonPlans");
    expect(fs.updateDoc).toHaveBeenCalledWith(
      { path: "users/u1" },
      { "toursCompleted.lessonPlans": true },
    );
  });

  it("settles without an error when the write fails", async () => {
    fs.updateDoc.mockRejectedValue(new Error("permission-denied"));
    await expect(markTourSeen("u1", "schedule")).resolves.toBeUndefined();
  });
});
