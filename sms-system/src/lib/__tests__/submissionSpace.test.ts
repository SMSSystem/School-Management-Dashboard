import { describe, expect, it } from "vitest";
import {
  FREE_SPACE_BATCH,
  formatSpace,
  groupDue,
  meterState,
} from "../submissionUpload/spaceUsage";
import spaceRaw from "../submissionUpload/spaceUsage.ts?raw";
import hookRaw from "../../hooks/useSubmissionSpace.ts?raw";
import meterRaw from "../../components/submissionSpace/SpaceMeter.tsx?raw";
import adminHomeRaw from "../../scenes/(dashboard)/admin/index.tsx?raw";
import superHomeRaw from "../../scenes/(dashboard)/super-admin/index.tsx?raw";
import tableRaw from "../../components/superadmin/InstitutionsTable.tsx?raw";
import rulesRaw from "../../../firestore.rules?raw";
import indexesRaw from "../../../firestore.indexes.json?raw";
import { flat } from "./sourceText";

// The space meters, Free space now and the pause switch (SUBMISSION_FILES_SPEC.md S6, S11, S16, S31, S35, sections
// 3, 4.7 and 8, PR E2).

const NOW = Date.UTC(2026, 11, 14, 12);
const at = (ms: number) => ({ toMillis: () => ms });

type FakeDoc = Parameters<typeof groupDue>[0][number];
const fakeDoc = (
  assignmentId: string | null,
  studentId: string,
  data: Record<string, unknown>,
): FakeDoc =>
  ({
    id: studentId,
    ref: { parent: { parent: assignmentId ? { id: assignmentId } : null } },
    data: () => data,
  }) as unknown as FakeDoc;

const due = (uploadId: string, bytes = 1_000) => ({
  uploadId,
  fileSizes: [bytes],
  totalBytes: bytes,
  filesRemoved: false,
  filesDeleteAt: at(NOW - 1),
});

describe("meterState", () => {
  it("is ok below 80%, a warning from 80%, and over past the budget", () => {
    expect(meterState(0, 100)).toEqual({ percent: 0, level: "ok", overBy: 0 });
    expect(meterState(79, 100).level).toBe("ok");
    expect(meterState(80, 100).level).toBe("warn");
    expect(meterState(100, 100)).toEqual({
      percent: 100,
      level: "warn",
      overBy: 0,
    });
    expect(meterState(125, 100)).toEqual({
      percent: 125,
      level: "over",
      overBy: 25,
    });
  });

  it("treats a bad or negative count as 0", () => {
    expect(meterState(Number.NaN, 100).percent).toBe(0);
    expect(meterState(-5, 100).percent).toBe(0);
  });
});

describe("formatSpace", () => {
  it("uses decimal units, as the budgets are set", () => {
    expect(formatSpace(341)).toBe("341 B");
    expect(formatSpace(12_300)).toBe("12.3 KB");
    expect(formatSpace(4_810_000)).toBe("4.81 MB");
    expect(formatSpace(75_000_000)).toBe("75 MB");
    expect(formatSpace(300_000_000)).toBe("300 MB");
    expect(formatSpace(62_500_000)).toBe("62.5 MB");
  });
});

describe("groupDue", () => {
  it("groups due submissions by their assignment and skips those not due", () => {
    const r = groupDue(
      [
        fakeDoc("a1", "s1", due("u1")),
        fakeDoc("a1", "s2", due("u2")),
        fakeDoc("a2", "s3", due("u3")),
        fakeDoc("a2", "s4", { ...due("u4"), filesDeleteAt: at(NOW + 1) }),
        fakeDoc("a2", "s5", { ...due("u5"), filesRemoved: true }),
        fakeDoc(null, "s6", due("u6")),
      ],
      NOW,
    );
    expect(r.count).toBe(3);
    expect(r.more).toBe(false);
    expect(r.due.a1.map((d) => d.uploadId)).toEqual(["u1", "u2"]);
    expect(r.due.a2.map((d) => d.studentId)).toEqual(["s3"]);
  });

  it("lists due submissions with no upload apart, so they can be marked and stop taking a slot", () => {
    const noUpload = fakeDoc("a1", "s7", { ...due("u7"), uploadId: undefined });
    const notYet = fakeDoc("a1", "s8", {
      ...due("u8"),
      uploadId: undefined,
      filesDeleteAt: at(NOW + 1),
    });
    const r = groupDue([noUpload, notYet], NOW);
    expect(r.count).toBe(0);
    expect(r.noFiles).toEqual([noUpload.ref]);
  });

  it("takes at most one batch, and says when more remain", () => {
    const docs = Array.from({ length: FREE_SPACE_BATCH + 1 }, (_, i) =>
      fakeDoc("a1", `s${i}`, due(`u${i}`)),
    );
    const r = groupDue(docs, NOW);
    expect(r.count).toBe(FREE_SPACE_BATCH);
    expect(r.more).toBe(true);
    expect(FREE_SPACE_BATCH).toBe(50);
  });
});

describe("wiring", () => {
  it("Free space now asks for one school's due submissions, students' and groups', one more than a batch of each", () => {
    const src = flat(spaceRaw);
    expect(src).toContain(flat("collectionGroup(db, collectionId)"));
    expect(src).toContain(flat('dueIn("submissions")'));
    expect(src).toContain(flat('dueIn("groupSubmissions").catch((err) => {'));
    expect(src).toContain(
      flat(
        'console.warn("Group submissions query failed; finding none", err); return { docs: [] };',
      ),
    );
    expect(src).toContain(flat('where("institutionId", "==", institutionId)'));
    expect(src).toContain(flat('where("filesRemoved", "==", false)'));
    expect(src).toContain(
      flat('where("filesDeleteAt", "<=", Timestamp.fromMillis(nowMs))'),
    );
    expect(src).toContain(flat("limit(FREE_SPACE_BATCH + 1)"));
  });

  it("the index and the admins-only collection-group rule are there", () => {
    const index = JSON.parse(indexesRaw).indexes.find(
      (i: { collectionGroup: string; queryScope: string }) =>
        i.collectionGroup === "submissions" &&
        i.queryScope === "COLLECTION_GROUP",
    );
    expect(index.fields.map((f: { fieldPath: string }) => f.fieldPath)).toEqual(
      ["institutionId", "filesRemoved", "filesDeleteAt"],
    );
    expect(flat(rulesRaw)).toContain(
      flat(
        "match /{path=**}/submissions/{studentId} { allow read: if isAdminOrAbove() && inMyInstitution(resource.data.institutionId); }",
      ),
    );
  });

  it("the meter never tells screen readers a value past its maximum", () => {
    expect(flat(meterRaw)).toContain(
      flat("aria-valuenow={Math.min(bytes, budget)}"),
    );
  });

  it("the switch writes only largePaused with the server's time", () => {
    expect(flat(hookRaw)).toContain(
      flat(
        "setDoc(doc(db, APP_CONFIG_PATH), { largePaused, updatedAt: serverTimestamp(), })",
      ),
    );
  });

  it("the meters sit on the admin and super_admin Homes, and the table shows each school", () => {
    expect(adminHomeRaw).toContain("<SubmissionSpaceCard />");
    expect(flat(adminHomeRaw)).toContain(
      flat(
        'passwordRequestsOpen ? "lg:col-span-6 xl:col-span-3" : "lg:col-span-4"',
      ),
    );
    expect(superHomeRaw).toContain("<SubmissionSpaceAdminCard />");
    expect(tableRaw).toContain("<SchoolSpaceCell institutionId={inst.id} />");
  });
});
