import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import { MAX_AUDIT_DETAIL } from "../auditEntry";
import { flat } from "./sourceText";
import saveSource from "../groupSets/saveGroupSet.ts?raw";
import hookSource from "../../hooks/useStudentGroups.ts?raw";
import editorSource from "../../scenes/(dashboard)/list/student-groups/[setId]/useGroupSetEditor.ts?raw";
import {
  GroupSetConflictError,
  VIEW_BATCH_SIZE,
  groupSetAuditDetail,
  viewBatches,
} from "../groupSets/saveGroupSet";

// Saving a group set (GROUP_WORK_SPEC.md section 7.3, PR W1a): the views go in batches small enough for the rules'
// lookup limit, the conflict message names who saved first, and the audit text stays inside the rules' cap.

const gv = { name: "G", memberIds: [], memberNames: [], parentIds: [] };
const mv = { groupId: "g", groupName: "G", memberCount: 2 };

describe("saving a group set", () => {
  it("splits view writes and deletes into batches of at most 8", () => {
    const batches = viewBatches({
      groupViews: {
        write: Array.from({ length: 15 }, (_, i) => [`g${i}`, gv]),
        remove: ["old"],
      },
      memberViews: {
        write: Array.from({ length: 30 }, (_, i) => [`s${i}`, mv]),
        remove: ["left"],
      },
    });
    expect(VIEW_BATCH_SIZE).toBe(8);
    expect(batches.map((b) => b.length)).toEqual([8, 8, 8, 8, 8, 7]);
    const all = batches.flat();
    expect(all).toHaveLength(47);
    expect(all.filter((op) => op.view === null).map((op) => op.id)).toEqual([
      "old",
      "left",
    ]);
  });

  it("has nothing to write when nothing changed", () => {
    expect(
      viewBatches({
        groupViews: { write: [], remove: [] },
        memberViews: { write: [], remove: [] },
      }),
    ).toEqual([]);
  });

  it("names who saved first in the conflict message", () => {
    expect(new GroupSetConflictError("Ms Brown").message).toBe(
      "Ms Brown changed this set. Reload to see their changes.",
    );
    expect(new GroupSetConflictError("").message).toBe(
      "Someone changed this set. Reload to see their changes.",
    );
  });

  it("describes each change in plain words, inside the rules' 300-character cap", () => {
    expect(groupSetAuditDetail("created", "Pairs", 0, 0)).toBe(
      'Group set "Pairs" created',
    );
    expect(groupSetAuditDetail("saved", "Pairs", 1, 3)).toBe(
      'Group set "Pairs" saved: 3 groups, 1 student moved',
    );
    expect(groupSetAuditDetail("saved", "Pairs", 4, 3)).toMatch(
      /4 students moved$/,
    );
    expect(groupSetAuditDetail("deleted", "Pairs", 0, 3)).toBe(
      'Group set "Pairs" deleted (3 groups)',
    );
    expect(
      groupSetAuditDetail("saved", "x".repeat(80), 100, 60).length,
    ).toBeLessThanOrEqual(MAX_AUDIT_DETAIL);
  });
});

// Pre-PR review fixes (2026-12-15): unsaved moves survive a refetch, a save reads the set back for the next save's
// conflict check, and a delete reads the set again so views added since the list loaded go too.
describe("keeping unsaved moves and deleting cleanly", () => {
  const save = flat(saveSource);
  const editor = flat(editorSource);
  const hook = flat(hookSource);

  it("saves against the editor's own baseline, which a load replaces only when nothing is unsaved", () => {
    expect(editor).toContain(flat("if (set && !dirty) {"));
    expect(editor).toContain(flat("loaded: baseline,"));
    expect(editor).toContain(
      flat("queryClient.setQueryData(setKey, result.saved);"),
    );
    expect(hook).toContain(flat("refetchOnReconnect: false,"));
    // Discard goes back to the newest stored copy, not an older baseline.
    expect(editor).toContain(flat("const latest = set ?? baseline;"));
  });

  it("reads the saved set back, and asks for a reload when that read fails", () => {
    expect(save).toContain(
      flat(
        "const saved = await readSet(institutionId, loaded.id).catch(() => null);",
      ),
    );
    expect(editor).toContain(flat("else setMustReload(true);"));
  });

  it("reads the set again before deleting its views", () => {
    expect(
      save.indexOf(
        flat("const fresh = await readSet(institutionId, p.set.id)"),
      ),
    ).toBeLessThan(
      save.indexOf(flat("const failed = await writeViewBatches(")),
    );
    expect(save).toContain(flat("...Object.keys(set.memberGroup)"));
  });
});
