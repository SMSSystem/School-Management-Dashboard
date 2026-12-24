// Session changes PR SC-C1 (SESSION_CHANGES_SPEC.md 5.3 and 7): the clean-up deletes go in batches of six, after the
// record's own batch, so no batch's rules read more than 20 documents.
import { beforeEach, describe, expect, it, vi } from "vitest";

let batches: string[][] = [];

vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  writeBatch: vi.fn(() => {
    const paths: string[] = [];
    return {
      delete: (ref: { path: string }) => paths.push(ref.path),
      commit: async () => {
        batches.push(paths);
      },
    };
  }),
}));

import { deleteSessionDocs } from "@/lib/sessionChangesData";

beforeEach(() => {
  batches = [];
});

describe("deleteSessionDocs", () => {
  it("deletes in batches of six", async () => {
    const refs = Array.from({ length: 14 }, (_, i) => ({
      path: `sessionChanges/sc_${i}`,
    }));
    await deleteSessionDocs(refs as never);
    expect(batches.map((b) => b.length)).toEqual([6, 6, 2]);
    expect(batches.flat()).toEqual(refs.map((r) => r.path));
  });

  it("commits nothing when there is nothing to delete", async () => {
    await deleteSessionDocs([]);
    expect(batches).toEqual([]);
  });
});
