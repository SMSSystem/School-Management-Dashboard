import { beforeEach, describe, expect, it, vi } from "vitest";

const getDoc = vi.hoisted(() => vi.fn());
const batchUpdate = vi.hoisted(() => vi.fn());
const batchSet = vi.hoisted(() => vi.fn());
const batchCommit = vi.hoisted(() => vi.fn(async () => {}));
// The small copy itself is tested in directoryLogo.test.ts; here it is a marked stand-in.
const directoryLogo = vi.hoisted(() =>
  vi.fn(async (url: string | null) =>
    url
      ? { logoUrl: `small:${url}`, logoSource: `fp:${url}` }
      : { logoUrl: null, logoSource: null },
  ),
);

vi.mock("../firebase", () => ({ db: {} }));
vi.mock("../directoryLogo", () => ({ directoryLogo }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join("/") }),
  getDoc,
  updateDoc: vi.fn(),
  serverTimestamp: () => "NOW",
  writeBatch: () => ({
    update: batchUpdate,
    set: batchSet,
    commit: batchCommit,
  }),
}));

import { addDirectoryBrandUpdate, changedBrand } from "../directoryBrandSync";
import { saveInstitutionProfile } from "../institutionProfileSave";
import { initialWizardData, type WizardData } from "../institutionProfileLogic";
import brandFormSrc from "../../components/forms/BrandForm.tsx?raw";
import { flat } from "./sourceText";

// A school's logo and name reach the login page only through its public registration_directory entry
// (docs/login/LOGIN_ARCHITECTURE.md). Saving either one in the dashboard copies it into an entry that exists,
// in the same batch, and reads the entry only when something it copies changed. The logo goes in as the small
// copy with the fingerprint of the full logo.

const entry = (exists: boolean) => ({ exists: () => exists });
const batch = () =>
  ({ update: batchUpdate, set: batchSet, commit: batchCommit }) as never;
const directoryUpdates = () =>
  batchUpdate.mock.calls.filter(
    ([ref]) => ref.path === "registration_directory/inst",
  );

beforeEach(() => {
  getDoc.mockReset();
  batchUpdate.mockReset();
  batchSet.mockReset();
  batchCommit.mockClear();
  directoryLogo.mockClear();
});

describe("changedBrand", () => {
  it("gives only what changed", () => {
    expect(
      changedBrand(
        { name: "A", logoUrl: "data:1" },
        { name: "A", logoUrl: "data:1" },
      ),
    ).toEqual({});
    expect(
      changedBrand(
        { name: "A", logoUrl: "data:1" },
        { name: "B", logoUrl: "data:1" },
      ),
    ).toEqual({ name: "B" });
    expect(
      changedBrand(
        { name: "A", logoUrl: "data:1" },
        { name: "A", logoUrl: "data:2" },
      ),
    ).toEqual({ logoUrl: "data:2" });
  });

  it("counts a removed logo as a change to null, and no logo before and after as no change", () => {
    expect(
      changedBrand(
        { name: "A", logoUrl: "data:1" },
        { name: "A", logoUrl: null },
      ),
    ).toEqual({ logoUrl: null });
    expect(changedBrand({ name: "A" }, { name: "A", logoUrl: null })).toEqual(
      {},
    );
  });
});

describe("addDirectoryBrandUpdate", () => {
  it("reads nothing and writes nothing when nothing changed", async () => {
    await addDirectoryBrandUpdate(batch(), "inst", {}, "u1");
    expect(getDoc).not.toHaveBeenCalled();
    expect(batchUpdate).not.toHaveBeenCalled();
  });

  it("updates an entry that exists with the changed fields, the logo as its small copy", async () => {
    getDoc.mockResolvedValue(entry(true));
    await addDirectoryBrandUpdate(
      batch(),
      "inst",
      { logoUrl: "data:new" },
      "u1",
    );
    expect(getDoc).toHaveBeenCalledTimes(1);
    expect(directoryUpdates()).toEqual([
      [
        { path: "registration_directory/inst" },
        {
          logoUrl: "small:data:new",
          logoSource: "fp:data:new",
          updatedAt: "NOW",
          updatedBy: "u1",
        },
      ],
    ]);
  });

  it("copies a removed logo as null", async () => {
    getDoc.mockResolvedValue(entry(true));
    await addDirectoryBrandUpdate(batch(), "inst", { logoUrl: null }, null);
    expect(directoryUpdates()[0][1]).toEqual({
      logoUrl: null,
      logoSource: null,
      updatedAt: "NOW",
      updatedBy: null,
    });
  });

  it("leaves creating an entry to the registration switch", async () => {
    getDoc.mockResolvedValue(entry(false));
    await addDirectoryBrandUpdate(
      batch(),
      "inst",
      { name: "New", logoUrl: "data:new" },
      "u1",
    );
    expect(batchUpdate).not.toHaveBeenCalled();
    expect(directoryLogo).not.toHaveBeenCalled();
  });

  it("leaves the logo fields alone when only the name changed", async () => {
    getDoc.mockResolvedValue(entry(true));
    await addDirectoryBrandUpdate(batch(), "inst", { name: "New" }, "u1");
    expect(directoryUpdates()[0][1]).toEqual({
      name: "New",
      updatedAt: "NOW",
      updatedBy: "u1",
    });
    expect(directoryLogo).not.toHaveBeenCalled();
  });
});

describe("saveInstitutionProfile", () => {
  const data: WizardData = {
    ...initialWizardData(null),
    name: "School",
    logoDataUrl: "data:old",
  };
  const save = (over: Partial<WizardData>) =>
    saveInstitutionProfile({
      institutionId: "inst",
      uid: "u1",
      currentName: "School",
      currentLogoUrl: "data:old",
      data: { ...data, ...over },
    });

  it("copies a new logo into the entry in the same batch as the profile", async () => {
    getDoc.mockResolvedValue(entry(true));
    await save({ logoDataUrl: "data:new" });
    expect(directoryUpdates()).toEqual([
      [
        { path: "registration_directory/inst" },
        {
          logoUrl: "small:data:new",
          logoSource: "fp:data:new",
          updatedAt: "NOW",
          updatedBy: "u1",
        },
      ],
    ]);
    expect(
      batchUpdate.mock.calls.some(([ref]) => ref.path === "institutions/inst"),
    ).toBe(true);
    expect(batchCommit).toHaveBeenCalledTimes(1);
  });

  it("copies a removed logo, and a changed name with it", async () => {
    getDoc.mockResolvedValue(entry(true));
    await save({ name: "Renamed", logoDataUrl: null });
    expect(directoryUpdates()[0][1]).toEqual({
      name: "Renamed",
      logoUrl: null,
      logoSource: null,
      updatedAt: "NOW",
      updatedBy: "u1",
    });
  });

  it("does not read the entry when neither the name nor the logo changed", async () => {
    await save({ motto: "New motto" });
    expect(getDoc).not.toHaveBeenCalled();
    expect(directoryUpdates()).toEqual([]);
    expect(batchCommit).toHaveBeenCalledTimes(1);
  });
});

describe("BrandForm", () => {
  const src = flat(brandFormSrc);

  it("saves the institution and the directory copy in one batch", () => {
    expect(src).toContain(
      flat(
        "batch.set(doc(db, 'institutions', institutionId), updates, { merge: true });",
      ),
    );
    expect(src).toContain(
      flat(
        "await addDirectoryBrandUpdate(batch, institutionId, directoryChanges, auth.currentUser?.uid);",
      ),
    );
    expect(src).not.toContain("setDoc(");
  });

  it("copies the name only when it changed, and the logo only when a new one was chosen", () => {
    expect(src).toContain(
      flat(
        "await brandSave(formData, contactOnly, Boolean(dirtyFields.name), logoFile)",
      ),
    );
    expect(src).toContain(
      flat(
        "const directoryChanges: DirectoryBrandChanges = nameChanged ? { name: formData.name } : {};",
      ),
    );
    expect(src).toContain(flat("directoryChanges.logoUrl = logoUrl;"));
  });
});
