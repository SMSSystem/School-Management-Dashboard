// Session changes PR SC-B2 (SESSION_CHANGES_SPEC.md SC21, SC25, SC26): the Terms list in custom mode, and the delete
// dialog sending a custom block's term to deleteBlockTerm.
import { beforeEach, describe, expect, it, vi } from "vitest";
import termsListSource from "../../scenes/(dashboard)/list/terms/index.tsx?raw";
import formModalSource from "../../components/FormModal.tsx?raw";
import { flat } from "./sourceText";

const calls: string[] = [];
vi.mock("@/lib/blockDelete", () => ({
  deleteBlockTerm: vi.fn(async (p: { termId: string; yearId: string }) => {
    calls.push(`block ${p.termId} ${p.yearId}`);
  }),
}));
vi.mock("@/lib/groupSets/removeScope", () => ({
  removeGroupSetsOf: vi.fn(async (p: { field: string; id: string }) => {
    calls.push(`groupSets ${p.field} ${p.id}`);
  }),
}));
vi.mock("@/lib/sessionChangesData", () => ({
  sessionDocsWhere: vi.fn(async (_i: string, field: string, value: string) => {
    calls.push(`sessions ${field} ${value}`);
    return { changes: [], ends: [], refs: [{ path: "sessionChanges/sc_1" }] };
  }),
  deleteSessionDocs: vi.fn(async (refs: { path: string }[]) => {
    for (const r of refs) calls.push(`after the record: delete ${r.path}`);
  }),
}));
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  deleteDoc: vi.fn(async (ref: { path: string }) => {
    calls.push(`deleteDoc ${ref.path}`);
  }),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
  getDocs: vi.fn(async () => ({
    docs: [{ ref: { path: "subjectEnrollments/s1_c1" } }],
  })),
  writeBatch: vi.fn(() => ({
    delete: (ref: { path: string }) => calls.push(`batch delete ${ref.path}`),
    commit: async () => {
      calls.push("commit");
    },
  })),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("@/lib/paths", () => ({
  institutionCollection: vi.fn(),
  institutionDoc: vi.fn((_i: string, name: string, id: string) => ({
    path: `${name}/${id}`,
  })),
}));
vi.mock("@/lib/blobStore", () => ({ deleteBlobs: vi.fn() }));
vi.mock("@/lib/lessonNoteFile", () => ({ noteFileDocs: vi.fn() }));
vi.mock("@/lib/assignmentDelete", () => ({ deleteAssignmentCascade: vi.fn() }));
vi.mock("@/lib/queryClient", () => ({
  queryClient: { invalidateQueries: vi.fn() },
}));
vi.mock("@/lib/invalidateUserCounts", () => ({
  invalidateUserCounts: vi.fn(),
}));
vi.mock("@/lib/classDeletion", () => ({ removeClassFromStudents: vi.fn() }));
vi.mock("@/lib/examDelete", () => ({ deleteExamCascade: vi.fn() }));
vi.mock("@/lib/rubricFileStore", () => ({ deleteRubricAndFile: vi.fn() }));
vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));

import { deleteRecord } from "@/lib/deleteRecord";
import { blockDeleteState, blockYearIdFor } from "@/hooks/useBlockDelete";

const actor = { uid: "u1", name: "Admin" };

beforeEach(() => {
  calls.length = 0;
});

describe("deleteRecord for a term", () => {
  it("deletes a custom block's whole block, then the term's group sets", async () => {
    await deleteRecord("term", "i1", "t1", actor, { blockYearId: "y1" });
    expect(calls).toEqual(["block t1 y1", "groupSets termId t1"]);
  });

  it("deletes a plain term, then its session changes (SC-C1)", async () => {
    await deleteRecord("term", "i1", "t1", actor);
    expect(calls).toEqual([
      "groupSets termId t1",
      "sessions termId t1",
      "batch delete terms/t1",
      "commit",
      "after the record: delete sessionChanges/sc_1",
    ]);
  });

  it("deletes a subject with its enrollments in one batch, then its session changes (SC-C1)", async () => {
    await deleteRecord("subject", "i1", "s1", actor);
    expect(calls).toEqual([
      "groupSets subjectId s1",
      "sessions subjectId s1",
      "batch delete subjectEnrollments/s1_c1",
      "batch delete subjects/s1",
      "commit",
      "after the record: delete sessionChanges/sc_1",
    ]);
  });

  it("deletes a class, then its session changes (SC-C1)", async () => {
    await deleteRecord("class", "i1", "c1", actor);
    expect(calls).toEqual([
      "groupSets classId c1",
      "sessions classId c1",
      "batch delete classes/c1",
      "commit",
      "after the record: delete sessionChanges/sc_1",
    ]);
  });
});

describe("the delete dialog", () => {
  it("sends a block's term to the block delete with its year, and waits for the in-use check", () => {
    const src = flat(formModalSource);
    expect(src).toContain(
      flat("const blockDelete = useBlockDelete(table, String(id), data);"),
    );
    expect(src).toContain(flat("{ blockYearId: blockDelete.yearId });"));
    expect(src).toContain(
      flat("disabled={deleting || examBlocked || blockDelete.blocked}"),
    );
    expect(src).toContain(flat("err instanceof BlockInUseError"));
  });
});

describe("blockYearIdFor", () => {
  const term = { academicYearId: "y1" };

  it("names the year for an institution admin's term in a custom school", () => {
    expect(blockYearIdFor("term", term, "custom", "institution_admin")).toBe(
      "y1",
    );
  });

  it("keeps the plain delete for a super admin, a standard school, another table or a term with no year", () => {
    expect(
      blockYearIdFor("term", term, "custom", "super_admin"),
    ).toBeUndefined();
    expect(
      blockYearIdFor("term", term, "academic_year", "institution_admin"),
    ).toBeUndefined();
    expect(
      blockYearIdFor("class", term, "custom", "institution_admin"),
    ).toBeUndefined();
    expect(
      blockYearIdFor("term", {}, "custom", "institution_admin"),
    ).toBeUndefined();
  });
});

describe("blockDeleteState", () => {
  const ready = (refusal: string | null, shared = false) =>
    ({ state: "ready", refusal, shared }) as const;

  it("keeps Delete off from the first render until the check is back", () => {
    expect(blockDeleteState("y1", { state: "idle" })).toEqual({
      yearId: "y1",
      blocked: true,
    });
    expect(blockDeleteState("y1", { state: "loading" }).blocked).toBe(true);
  });

  it("keeps Delete off while the block is in use, and on when it is unused", () => {
    expect(blockDeleteState("y1", ready("in use")).blocked).toBe(true);
    expect(blockDeleteState("y1", ready(null))).toEqual({
      yearId: "y1",
      blocked: false,
    });
  });

  it("falls back to the plain term delete when the year holds other terms", () => {
    expect(blockDeleteState("y1", ready("in use", true))).toEqual({
      yearId: undefined,
      blocked: false,
    });
  });

  it("leaves Delete usable when the check fails (the delete checks again), and does nothing for a plain term", () => {
    expect(blockDeleteState("y1", { state: "failed" }).blocked).toBe(false);
    expect(blockDeleteState(undefined, { state: "idle" })).toEqual({
      yearId: undefined,
      blocked: false,
    });
  });
});

describe("the Terms list in custom mode", () => {
  const src = flat(termsListSource);

  it("hides Create, and points institution admins to the Academic Calendar", () => {
    expect(src).toContain(
      flat(
        'const mayCreate = !custom && (role === "institution_admin" || role === "super_admin");',
      ),
    );
    expect(src).toContain(
      flat('{mayCreate && <FormModal table="term" type="create" />}'),
    );
    expect(src).toContain(flat('to="/dashboard/academic-calendar"'));
    expect(src).toContain(flat('{custom && role === "institution_admin" &&'));
  });

  it("shows Edit and Delete to super admins only outside custom mode, and hands Delete the term", () => {
    expect(src).toContain(
      flat(
        'const mayChange = role === "institution_admin" || (!custom && role === "super_admin");',
      ),
    );
    expect(src).toContain(
      flat('<FormModal table="term" type="delete" id={item.id} data={item} />'),
    );
  });
});
