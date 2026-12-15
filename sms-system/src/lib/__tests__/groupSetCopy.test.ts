import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {} }));

import { copyPlan, laterTerms, nextTermId } from "../groupSets/copySet";
import { copiedAuditDetail } from "../groupSets/saveGroupSet";
import saveSource from "../groupSets/saveGroupSet.ts?raw";
import { flat } from "./sourceText";

// Copy to next term (GROUP_WORK_SPEC.md 7.1, PR W1b): the later terms, who the copy keeps, and its audit text.

const terms = [
  { id: "y1_1", startDate: "2026-09-01" },
  { id: "y1_3", startDate: "2027-04-20" },
  { id: "y1_2", startDate: "2027-01-05" },
  { id: "y2_1", startDate: "2027-09-01" },
];

describe("copy to next term", () => {
  it("offers the terms that start later, earliest first", () => {
    expect(laterTerms(terms, "y1_2").map((t) => t.id)).toEqual([
      "y1_3",
      "y2_1",
    ]);
    expect(nextTermId(terms, "y1_1")).toBe("y1_2");
    expect(nextTermId(terms, "y2_1")).toBe("");
    expect(nextTermId(terms, "missing")).toBe("");
  });

  it("falls back to the list order for terms without a start date (a custom calendar's blocks)", () => {
    const blocks = [{ id: "b1" }, { id: "b2" }, { id: "b3" }];
    expect(laterTerms(blocks, "b1").map((t) => t.id)).toEqual(["b2", "b3"]);
  });

  it("keeps the groups and the students on the new roster, and lists the rest as dropped", () => {
    const plan = copyPlan(
      {
        name: "Pairs",
        groups: [
          { id: "g2", name: "Blue", order: 4 },
          { id: "g1", name: "Red", order: 1 },
        ],
        memberGroup: { a: "g1", b: "g1", c: "g2", gone: "g2" },
      },
      [
        { uid: "a", name: "Ann" },
        { uid: "b", name: "Ben" },
        { uid: "c", name: "Cy" },
        { uid: "new", name: "Nia" },
      ],
    );
    expect(plan.body.groups).toEqual([
      { id: "g1", name: "Red", order: 0 },
      { id: "g2", name: "Blue", order: 1 },
    ]);
    expect(plan.body.memberGroup).toEqual({ a: "g1", b: "g1", c: "g2" });
    expect(plan.kept).toBe(3);
    expect(plan.dropped).toEqual(["gone"]);
  });

  it("names the source set in the audit entry, and stores where the copy came from", () => {
    expect(copiedAuditDetail("Pairs T2", "Pairs", 4, 0)).toBe(
      'Group set "Pairs T2" copied from "Pairs": 4 groups, no students dropped',
    );
    expect(copiedAuditDetail("P", "Q", 1, 1)).toContain("1 student dropped");
    expect(copiedAuditDetail("P", "Q", 1, 3)).toContain("3 students dropped");
    expect(flat(saveSource)).toContain(
      flat("...(copy ? { copiedFromSetId: copy.fromId } : {}),"),
    );
  });
});
