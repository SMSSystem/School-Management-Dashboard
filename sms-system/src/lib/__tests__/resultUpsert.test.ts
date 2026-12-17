import { describe, expect, it, vi } from "vitest";
import type { Firestore, WriteBatch } from "firebase/firestore";

const refs: string[] = [];
vi.mock("firebase/firestore", () => ({
  doc: (base: { path?: string } | Firestore, ...segments: string[]) => {
    const path = segments.length
      ? segments.join("/")
      : `${(base as { path: string }).path}/new`;
    refs.push(path);
    return { path };
  },
  collection: (_db: Firestore, path: string) => ({ path }),
  serverTimestamp: () => "now",
}));

const { upsertResult } = await import("../resultUpsert");

function fakeBatch() {
  const calls: { op: string; path: string; data: Record<string, unknown> }[] =
    [];
  const batch = {
    update: (ref: { path: string }, data: Record<string, unknown>) =>
      calls.push({ op: "update", path: ref.path, data }),
    set: (ref: { path: string }, data: Record<string, unknown>) =>
      calls.push({ op: "set", path: ref.path, data }),
  } as unknown as WriteBatch;
  return { batch, calls };
}

describe("upsertResult (spec section 14)", () => {
  const db = {} as Firestore;
  it("updates the result found", () => {
    const { batch, calls } = fakeBatch();
    upsertResult(batch, db, "inst1", "r1", { score: 8 });
    expect(calls).toEqual([
      {
        op: "update",
        path: "institutions/inst1/results/r1",
        data: { score: 8 },
      },
    ]);
  });
  it("makes a new result with its creation time when none was found", () => {
    const { batch, calls } = fakeBatch();
    upsertResult(batch, db, "inst1", null, { score: 8 });
    expect(calls).toEqual([
      {
        op: "set",
        path: "institutions/inst1/results/new",
        data: { score: 8, createdAt: "now" },
      },
    ]);
  });
  it("refuses the super admin's * or an empty school id", () => {
    const { batch } = fakeBatch();
    expect(() => upsertResult(batch, db, "*", null, {})).toThrow(
      /invalid institutionId/,
    );
    expect(() => upsertResult(batch, db, "", "r1", {})).toThrow(
      /invalid institutionId/,
    );
  });
});
