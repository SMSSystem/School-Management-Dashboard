import { describe, expect, it } from "vitest";
import rebuildSource from "../groupSets/rebuildViews.ts?raw";
import copySource from "../groupSets/copySet.ts?raw";
import editorSource from "../../scenes/(dashboard)/list/student-groups/[setId]/index.tsx?raw";
import rowSource from "../../scenes/(dashboard)/list/student-groups/[setId]/StudentMoveRow.tsx?raw";
import { flat } from "./sourceText";

// Pre-PR review of W1b (2026-12-15): Rebuild and Copy work from the set as stored now, not a cached copy, and a move
// keeps the keyboard focus on the student moved.

describe("group set fresh reads and focus", () => {
  it("Rebuild reads the set and stops on a newer save before writing anything", () => {
    const src = flat(rebuildSource);
    const read = src.indexOf(
      flat("const fresh = await readSet(institutionId, set.id);"),
    );
    expect(read).toBeGreaterThan(-1);
    expect(src).toContain(flat("fresh.updatedAt.isEqual(set.updatedAt)"));
    expect(read).toBeLessThan(src.indexOf(flat("await dropFormerMembers(")));
    expect(read).toBeLessThan(src.indexOf(flat("return writeViewBatches(")));
  });

  it("Copy plans the copy from the source as stored now", () => {
    const src = flat(copySource);
    expect(src).toContain(
      flat("const source = await readSet(p.institutionId, p.source.id);"),
    );
    expect(src).toContain(flat("if (!source) throw new Error(SOURCE_GONE);"));
    expect(src).toContain(flat("const plan = copyPlan(source, p.roster);"));
  });

  it("a move puts the focus back on the moved student's select", () => {
    expect(flat(rowSource)).toContain(flat("data-move-uid={student.uid}"));
    const src = flat(editorSource);
    expect(src).toContain(flat("movedUid.current = student.uid;"));
    expect(src).toContain(flat('`select[data-move-uid="${CSS.escape(uid)}"]`'));
    expect(src).toContain(flat("movedUid.current = null;"));
  });
});
